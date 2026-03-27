import { FormEvent, useEffect, useMemo, useState } from 'react';
import { ActionType, TriggerType } from './types';
import {
  ActionDraft,
  ApiActivityEntry,
  ApiMethod,
  AppTab,
  UiMessage,
  Workflow,
  WorkflowActionItem,
} from './app-models';
import { ScenarioChecklist } from './components/ScenarioChecklist';
import { DataExplorer } from './components/DataExplorer';
import { ApiActivityPanel } from './components/ApiActivityPanel';

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:3001').replace(/\/$/, '');
const REQUEST_TIMEOUT_MS = 15000;

const TRIGGER_OPTIONS: TriggerType[] = [
  'USER_REGISTERED',
  'ORDER_CREATED',
  'MANUAL_TRIGGER',
  'ORDER_PAID',
  'ORDER_NUM',
];

const ACTION_OPTIONS: ActionType[] = [
  'NOTIFY_ADMIN',
  'NOTIFY_USER',
  'CREATE_LOG',
  'CREATE_TASK_DB',
  'UPDATE_STATUS',
  'CALL_WEBHOOK',
];

class ApiError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ApiError';
  }
}

function parseJsonSafely(raw: string): unknown {
  if (!raw) {
    return null;
  }

  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return raw;
  }
}

function buildErrorMessage(path: string, error: unknown): string {
  if (error instanceof ApiError) {
    return error.message;
  }

  if (error instanceof DOMException && error.name === 'AbortError') {
    return `Délai dépassé (${REQUEST_TIMEOUT_MS / 1000}s) sur ${path}.`;
  }

  if (error instanceof TypeError) {
    return `Impossible d’atteindre l’API (${API_BASE_URL}${path}). Vérifie CORS, URL backend et disponibilité Render.`;
  }

  return error instanceof Error ? error.message : String(error);
}

async function apiRequest<T>(
  path: string,
  method: ApiMethod,
  token: string | null,
  body?: unknown,
): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  const headers: Record<string, string> = {
    Accept: 'application/json, text/plain, */*',
  };

  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  try {
    const response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });

    const raw = await response.text();
    const parsed = parseJsonSafely(raw);

    if (!response.ok) {
      const details = typeof parsed === 'string' ? parsed : JSON.stringify(parsed, null, 2);
      throw new ApiError(`${response.status} ${response.statusText}${details ? `\n${details}` : ''}`);
    }

    return parsed as T;
  } catch (error) {
    throw new ApiError(buildErrorMessage(path, error));
  } finally {
    clearTimeout(timeout);
  }
}

function safeJsonParse(input: string): unknown {
  if (!input.trim()) {
    return undefined;
  }

  return JSON.parse(input);
}

function pretty(value: unknown): string {
  return JSON.stringify(value, null, 2) ?? 'null';
}

type RefreshOptions = {
  silent?: boolean;
};

export function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('workspace');

  const [token, setToken] = useState<string | null>(localStorage.getItem('oms_demo_token'));
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');

  const [me, setMe] = useState<unknown>(null);
  const [orders, setOrders] = useState<unknown[]>([]);
  const [workflows, setWorkflows] = useState<Workflow[]>([]);
  const [activeWorkflows, setActiveWorkflows] = useState<Workflow[]>([]);
  const [triggers, setTriggers] = useState<string[]>([]);
  const [executions, setExecutions] = useState<unknown[]>([]);
  const [workflowExecutions, setWorkflowExecutions] = useState<unknown[]>([]);
  const [workflowActions, setWorkflowActions] = useState<WorkflowActionItem[]>([]);
  const [logs, setLogs] = useState<unknown[]>([]);

  const [orderAmount, setOrderAmount] = useState('100');
  const [workflowName, setWorkflowName] = useState('Workflow demo');
  const [workflowCondition, setWorkflowCondition] = useState('');
  const [workflowActive, setWorkflowActive] = useState(true);

  const [selectedWorkflowId, setSelectedWorkflowId] = useState('');
  const [selectedTrigger, setSelectedTrigger] = useState<TriggerType>('MANUAL_TRIGGER');

  const [eventType, setEventType] = useState<TriggerType>('MANUAL_TRIGGER');
  const [eventPayloadText, setEventPayloadText] = useState('');

  const [actionsDraft, setActionsDraft] = useState<ActionDraft[]>([
    { type: 'CREATE_LOG', order: 1, configText: '{}' },
  ]);

  const [message, setMessage] = useState<UiMessage | null>(null);
  const [lastResponse, setLastResponse] = useState<unknown>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isPending, setIsPending] = useState(false);
  const [showRawData, setShowRawData] = useState(false);
  const [logsFilter, setLogsFilter] = useState('');
  const [apiActivity, setApiActivity] = useState<ApiActivityEntry[]>([]);

  const isAuthenticated = useMemo(() => Boolean(token), [token]);
  const totalExecutions = executions.length + workflowExecutions.length;

  function pushApiActivity(entry: Omit<ApiActivityEntry, 'id'>) {
    setApiActivity((previous) => [
      {
        id: Date.now() + Math.floor(Math.random() * 1000),
        ...entry,
      },
      ...previous,
    ].slice(0, 40));
  }

  useEffect(() => {
    if (!token) {
      setMe(null);
      setOrders([]);
      setWorkflows([]);
      setActiveWorkflows([]);
      setExecutions([]);
      setWorkflowExecutions([]);
      setWorkflowActions([]);
      setLogs([]);
      return;
    }

    void refreshAll({ silent: true });
  }, [token]);

  useEffect(() => {
    if (!token || !selectedWorkflowId) {
      setWorkflowActions([]);
      return;
    }

    void onLoadWorkflowActions(true);
  }, [selectedWorkflowId, token]);

  async function callAndTrack<T>(label: string, execute: () => Promise<T>) {
    const startedAt = performance.now();
    setMessage({ tone: 'info', text: `⏳ ${label}...` });
    setIsPending(true);

    try {
      const data = await execute();
      setLastResponse(data);
      setMessage({ tone: 'success', text: `✅ ${label}` });
      pushApiActivity({
        label,
        status: 'success',
        timestamp: new Date().toLocaleTimeString(),
        durationMs: Math.round(performance.now() - startedAt),
      });
      return data;
    } catch (error) {
      const details = error instanceof Error ? error.message : String(error);
      setMessage({ tone: 'error', text: `❌ ${label}\n${details}` });
      pushApiActivity({
        label,
        status: 'error',
        timestamp: new Date().toLocaleTimeString(),
        durationMs: Math.round(performance.now() - startedAt),
        details,
      });
      throw error;
    } finally {
      setIsPending(false);
    }
  }

  async function refreshAll(options?: RefreshOptions) {
    if (!token) {
      return;
    }

    const silent = options?.silent ?? false;
    const startedAt = performance.now();
    setIsRefreshing(true);

    if (!silent) {
      setMessage({ tone: 'info', text: '⏳ Synchronisation des données...' });
    }

    try {
      const [meData, ordersData, workflowsData, activeData, triggerData, executionData, logsData] = await Promise.all([
        apiRequest('/auth/me', 'GET', token),
        apiRequest<unknown[]>('/orders', 'GET', token),
        apiRequest<Workflow[]>('/workflows', 'GET', token),
        apiRequest<Workflow[]>('/workflows/active', 'GET', token),
        apiRequest<string[]>('/workflows/triggers', 'GET', token),
        apiRequest<unknown[]>('/workflows/executionsHistory', 'GET', token),
        apiRequest<unknown[]>('/logs', 'GET', token),
      ]);

      setMe(meData);
      setOrders(ordersData);
      setWorkflows(workflowsData);
      setActiveWorkflows(activeData);
      setTriggers(triggerData);
      setExecutions(executionData);
      setLogs(logsData);

      if (!selectedWorkflowId && workflowsData.length > 0) {
        setSelectedWorkflowId(workflowsData[0].id);
        setSelectedTrigger(workflowsData[0].trigger);
      }

      if (!silent) {
        setMessage({ tone: 'success', text: '✅ Données synchronisées' });
      }

      pushApiActivity({
        label: 'Refresh all data',
        status: 'success',
        timestamp: new Date().toLocaleTimeString(),
        durationMs: Math.round(performance.now() - startedAt),
      });
    } catch (error) {
      const details = error instanceof Error ? error.message : String(error);
      setMessage({ tone: 'error', text: `Impossible de charger les données.\n${details}` });
      pushApiActivity({
        label: 'Refresh all data',
        status: 'error',
        timestamp: new Date().toLocaleTimeString(),
        durationMs: Math.round(performance.now() - startedAt),
        details,
      });
    } finally {
      setIsRefreshing(false);
    }
  }

  async function onRegister(event: FormEvent) {
    event.preventDefault();
    await callAndTrack('Inscription', () =>
      apiRequest('/auth/register', 'POST', null, {
        email: authEmail,
        password: authPassword,
      }),
    );
  }

  async function onLogin() {
    const data = await callAndTrack<{ accessToken: string }>('Connexion', () =>
      apiRequest('/auth/login', 'POST', null, {
        email: authEmail,
        password: authPassword,
      }),
    );

    localStorage.setItem('oms_demo_token', data.accessToken);
    setToken(data.accessToken);
  }

  function onLogout() {
    localStorage.removeItem('oms_demo_token');
    setToken(null);
    setMessage({ tone: 'info', text: '✅ Session fermée.' });
    setLastResponse(null);
    pushApiActivity({
      label: 'Déconnexion',
      status: 'info',
      timestamp: new Date().toLocaleTimeString(),
      durationMs: 0,
    });
  }

  async function onCreateOrder(event: FormEvent) {
    event.preventDefault();
    const amount = Number(orderAmount);

    if (Number.isNaN(amount)) {
      setMessage({ tone: 'error', text: 'Montant invalide' });
      return;
    }

    await callAndTrack('Créer une commande', () => apiRequest('/orders', 'POST', token, { amount }));
    await refreshAll({ silent: true });
  }

  async function onCreateWorkflow(event: FormEvent) {
    event.preventDefault();

    await callAndTrack('Créer un workflow', () =>
      apiRequest('/workflows', 'POST', token, {
        name: workflowName,
        isActive: workflowActive,
        condition: workflowCondition || undefined,
      }),
    );

    await refreshAll({ silent: true });
  }

  async function onAssignTrigger() {
    if (!selectedWorkflowId) {
      setMessage({ tone: 'error', text: 'Sélectionne un workflow' });
      return;
    }

    await callAndTrack('Assigner un déclencheur', () =>
      apiRequest(`/workflows/${selectedWorkflowId}/trigger`, 'PATCH', token, {
        trigger: selectedTrigger,
      }),
    );

    await refreshAll({ silent: true });
    void onLoadWorkflowActions(true);
  }

  function addActionDraft() {
    setActionsDraft((previous) => [
      ...previous,
      { type: 'CREATE_LOG', order: previous.length + 1, configText: '{}' },
    ]);
  }

  function updateActionDraft(index: number, patch: Partial<ActionDraft>) {
    setActionsDraft((previous) => previous.map((item, currentIndex) => (currentIndex === index ? { ...item, ...patch } : item)));
  }

  function removeActionDraft(index: number) {
    setActionsDraft((previous) => previous.filter((_, currentIndex) => currentIndex !== index));
  }

  async function onSaveActions() {
    if (!selectedWorkflowId) {
      setMessage({ tone: 'error', text: 'Sélectionne un workflow' });
      return;
    }

    try {
      const payload = actionsDraft.map((item) => ({
        type: item.type,
        order: item.order,
        config: safeJsonParse(item.configText),
      }));

      await callAndTrack('Enregistrer les actions du workflow', () =>
        apiRequest(`/workflows/${selectedWorkflowId}/actions`, 'POST', token, payload),
      );

      await refreshAll({ silent: true });
      void onLoadWorkflowActions(true);
    } catch (error) {
      if (error instanceof SyntaxError) {
        setMessage({ tone: 'error', text: 'JSON invalide dans les actions.' });
      }
    }
  }

  async function onSendEvent(event: FormEvent) {
    event.preventDefault();

    try {
      const payload = safeJsonParse(eventPayloadText);

      await callAndTrack('Envoyer un événement métier', () =>
        apiRequest('/events', 'POST', token, {
          eventType,
          payload,
        }),
      );

      await refreshAll({ silent: true });
    } catch (error) {
      if (error instanceof SyntaxError) {
        setMessage({ tone: 'error', text: 'JSON invalide pour le payload event.' });
      }
    }
  }

  async function onLoadWorkflowExecutions() {
    if (!selectedWorkflowId) {
      setMessage({ tone: 'error', text: 'Sélectionne un workflow' });
      return;
    }

    const data = await callAndTrack<unknown[]>('Charger les exécutions du workflow', () =>
      apiRequest(`/workflows/${selectedWorkflowId}/executionsHistory`, 'GET', token),
    );

    setWorkflowExecutions(data);
  }

  async function onLoadWorkflowActions(silent = false) {
    if (!selectedWorkflowId) {
      if (!silent) {
        setMessage({ tone: 'error', text: 'Sélectionne un workflow' });
      }
      return;
    }

    if (silent) {
      try {
        const data = await apiRequest<WorkflowActionItem[]>(`/workflows/${selectedWorkflowId}/actions`, 'GET', token);
        setWorkflowActions(data);
      } catch (error) {
        const details = error instanceof Error ? error.message : String(error);
        pushApiActivity({
          label: 'Chargement auto des actions du workflow',
          status: 'error',
          timestamp: new Date().toLocaleTimeString(),
          durationMs: 0,
          details,
        });
      }
      return;
    }

    const data = await callAndTrack<WorkflowActionItem[]>('Charger les actions du workflow', () =>
      apiRequest(`/workflows/${selectedWorkflowId}/actions`, 'GET', token),
    );

    setWorkflowActions(data);
  }

  return (
    <div className="container">
      <header className="hero">
        <div>
          <h1>Console d’expérience OMS</h1>
          <p className="small">API base URL: {API_BASE_URL}</p>
        </div>
        <div className="row">
          <span className={`badge ${isAuthenticated ? 'badge-success' : 'badge-warning'}`}>
            {isAuthenticated ? 'Connecté' : 'Anonyme'}
          </span>
          <button className="secondary" onClick={() => void refreshAll()} disabled={!isAuthenticated || isRefreshing}>
            {isRefreshing ? 'Actualisation...' : 'Tout actualiser'}
          </button>
          <button className="secondary" onClick={onLogout} disabled={!isAuthenticated}>
            Déconnexion
          </button>
          <button className="ghost" onClick={() => setShowRawData((previous) => !previous)}>
            {showRawData ? 'Masquer les données brutes' : 'Afficher les données brutes'}
          </button>
        </div>
      </header>

      <section className="tabs">
        <button className={`tab-btn ${activeTab === 'workspace' ? 'active' : ''}`} onClick={() => setActiveTab('workspace')}>
          Espace de travail
        </button>
        <button className={`tab-btn ${activeTab === 'data' ? 'active' : ''}`} onClick={() => setActiveTab('data')}>
          Explorateur de données
        </button>
        <button className={`tab-btn ${activeTab === 'api' ? 'active' : ''}`} onClick={() => setActiveTab('api')}>
          Suivi API
        </button>
      </section>

      <section className="stats-grid">
        <article className="stat-card">
          <p className="small">Commandes</p>
          <strong>{orders.length}</strong>
        </article>
        <article className="stat-card">
          <p className="small">Workflows</p>
          <strong>{workflows.length}</strong>
        </article>
        <article className="stat-card">
          <p className="small">Workflows actifs</p>
          <strong>{activeWorkflows.length}</strong>
        </article>
        <article className="stat-card">
          <p className="small">Exécutions chargées</p>
          <strong>{totalExecutions}</strong>
        </article>
      </section>

      {message && <p className={`notice ${message.tone}`}>{message.text}</p>}

      {activeTab === 'workspace' && (
        <>
          <ScenarioChecklist
            isAuthenticated={isAuthenticated}
            workflowsCount={workflows.length}
            activeWorkflowsCount={activeWorkflows.length}
            ordersCount={orders.length}
            executionsCount={totalExecutions}
            logsCount={logs.length}
            availableTriggers={triggers.length ? triggers : TRIGGER_OPTIONS}
            availableActions={ACTION_OPTIONS}
          />

          <div className="grid" style={{ marginTop: 16 }}>
            <section className="card stack">
              <h2>Authentication</h2>
              <p className="small">Inscription + login pour générer le token JWT et accéder aux routes privées.</p>
              <form className="stack" onSubmit={onRegister}>
                <input
                  placeholder="e-mail"
                  value={authEmail}
                  onChange={(event) => setAuthEmail(event.target.value)}
                  required
                />
                <input
                  placeholder="mot de passe"
                  type="password"
                  value={authPassword}
                  onChange={(event) => setAuthPassword(event.target.value)}
                  required
                />
                <div className="row">
                  <button type="submit" disabled={isPending}>Inscription</button>
                  <button className="secondary" type="button" onClick={() => void onLogin()} disabled={isPending}>
                    Connexion
                  </button>
                </div>
              </form>
              {showRawData && <pre className="pre">{pretty(me)}</pre>}
            </section>

            <section className="card stack">
              <h2>Création de commande</h2>
              <p className="small">Crée une commande et déclenche automatiquement l’event ORDER_CREATED.</p>
              <form className="row" onSubmit={onCreateOrder}>
                <input
                  placeholder="montant"
                  value={orderAmount}
                  onChange={(event) => setOrderAmount(event.target.value)}
                />
                <button type="submit" disabled={!isAuthenticated || isPending}>Créer une commande</button>
              </form>
            </section>

            <section className="card stack">
              <h2>Création de workflow</h2>
              <form className="stack" onSubmit={onCreateWorkflow}>
                <input
                  placeholder="nom du workflow"
                  value={workflowName}
                  onChange={(event) => setWorkflowName(event.target.value)}
                  required
                />
                <input
                  placeholder='condition (ex: amount > 100 ou status === "paid")'
                  value={workflowCondition}
                  onChange={(event) => setWorkflowCondition(event.target.value)}
                />
                <label className="row">
                  <input
                    type="checkbox"
                    checked={workflowActive}
                    onChange={(event) => setWorkflowActive(event.target.checked)}
                  />
                  Actif
                </label>
                <button type="submit" disabled={!isAuthenticated || isPending}>Créer le workflow</button>
              </form>
            </section>

            <section className="card stack">
              <h2>Déclencheur & actions</h2>
              <div className="row">
                <select
                  value={selectedWorkflowId}
                  onChange={(event) => setSelectedWorkflowId(event.target.value)}
                  className="full"
                >
                  <option value="">Sélectionner un workflow</option>
                  {workflows.map((workflow) => (
                    <option key={workflow.id} value={workflow.id}>
                      {workflow.name} ({workflow.id})
                    </option>
                  ))}
                </select>
              </div>

              <div className="row">
                <select
                  value={selectedTrigger}
                  onChange={(event) => setSelectedTrigger(event.target.value as TriggerType)}
                >
                  {(triggers.length ? triggers : TRIGGER_OPTIONS).map((trigger) => (
                    <option key={trigger} value={trigger}>{trigger}</option>
                  ))}
                </select>
                <button onClick={() => void onAssignTrigger()} disabled={!isAuthenticated || isPending}>Assigner le déclencheur</button>
              </div>

              <div className="stack">
                {actionsDraft.map((action, index) => (
                  <div key={`${action.type}-${index}`} className="card card-soft stack">
                    <div className="row">
                      <select
                        value={action.type}
                        onChange={(event) => updateActionDraft(index, { type: event.target.value as ActionType })}
                      >
                        {ACTION_OPTIONS.map((actionOption) => (
                          <option key={actionOption} value={actionOption}>{actionOption}</option>
                        ))}
                      </select>
                      <input
                        type="number"
                        value={action.order}
                        onChange={(event) => updateActionDraft(index, { order: Number(event.target.value) })}
                        placeholder="ordre"
                      />
                      <button className="secondary" type="button" onClick={() => removeActionDraft(index)}>
                        Retirer
                      </button>
                    </div>
                  </div>
                ))}
                <div className="row">
                  <button className="secondary" type="button" onClick={addActionDraft}>Ajouter une action</button>
                  <button type="button" onClick={() => void onSaveActions()} disabled={!isAuthenticated || isPending}>Enregistrer les actions</button>
                </div>
              </div>
            </section>

            <section className="card stack">
              <h2>Déclenchement d’événement</h2>
              <form className="stack" onSubmit={onSendEvent}>
                <select value={eventType} onChange={(event) => setEventType(event.target.value as TriggerType)}>
                  {TRIGGER_OPTIONS.map((trigger) => (
                    <option key={trigger} value={trigger}>{trigger}</option>
                  ))}
                </select>
                <textarea
                  value={eventPayloadText}
                  onChange={(event) => setEventPayloadText(event.target.value)}
                  placeholder={"{\n  \"userId\": \"67e2ff0e8b4fa9d2e40aa111\",\n  \"email\": \"user@example.com\",\n  \"orderId\": \"67e2ff0e8b4fa9d2e40bb222\",\n  \"amount\": 120.5,\n  \"status\": \"created\",\n  \"url\": \"https://example.com/webhook\"\n}"}
                />
                <p className="small">
                  userId (NOTIFY_USER, CREATE_TASK_DB), , orderId (CREATE_TASK_DB, UPDATE_STATUS), , status (UPDATE_STATUS), url (CALL_WEBHOOK).
                </p>
                <button type="submit" disabled={!isAuthenticated || isPending}>Envoyer l’événement</button>
              </form>
            </section>

            <section className="card stack">
              <h2>Focus exécution</h2>
              <p className="small">Charge l’historique d’un workflow précis pour inspecter ses actionExecutions.</p>
              <div className="row">
                <button className="secondary" onClick={() => void onLoadWorkflowExecutions()} disabled={!isAuthenticated || isPending}>
                  Charger les exécutions du workflow
                </button>
                <button className="secondary" onClick={() => void onLoadWorkflowActions()} disabled={!isAuthenticated || isPending}>
                  Charger les actions du workflow
                </button>
              </div>
              <p className="small">Workflow executions chargées: {workflowExecutions.length}</p>
              <p className="small">Workflow actions chargées: {workflowActions.length}</p>
              <p className="small">Logs disponibles: {logs.length}</p>
              {workflowActions.length > 0 && (
                <div className="table-wrap">
                  <table className="table">
                    <thead>
                      <tr>
                        <th>Type</th>
                        <th>Order</th>
                        <th>Config</th>
                      </tr>
                    </thead>
                    <tbody>
                      {workflowActions.map((action) => (
                        <tr key={action.id}>
                          <td>{action.type}</td>
                          <td>{action.order}</td>
                          <td>{typeof action.config === 'undefined' ? '-' : pretty(action.config)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        </>
      )}

      {activeTab === 'data' && (
        <DataExplorer
          orders={orders}
          workflows={workflows}
          workflowActions={workflowActions}
          activeWorkflows={activeWorkflows}
          executions={executions}
          workflowExecutions={workflowExecutions}
          logs={logs}
          showRawData={showRawData}
          logsFilter={logsFilter}
          onLogsFilterChange={setLogsFilter}
        />
      )}

      {activeTab === 'api' && (
        <ApiActivityPanel
          activity={apiActivity}
          lastResponse={lastResponse}
          message={message}
          token={token}
          apiBaseUrl={API_BASE_URL}
        />
      )}
    </div>
  );
}
