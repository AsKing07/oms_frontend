import { FormEvent, useEffect, useMemo, useState } from 'react';
import { ActionType, TriggerType } from './types';

type ApiMethod = 'GET' | 'POST' | 'PATCH';

type Workflow = {
  id: string;
  name: string;
  isActive: boolean;
  trigger: TriggerType;
  condition?: string | null;
  createdAt?: string;
};

type ActionDraft = {
  type: ActionType;
  order: number;
  configText: string;
};

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:3001';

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

async function apiRequest<T>(
  path: string,
  method: ApiMethod,
  token: string | null,
  body?: unknown,
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  const raw = await response.text();
  const parsed = raw ? (JSON.parse(raw) as unknown) : null;

  if (!response.ok) {
    throw new Error(
      `${response.status} ${response.statusText}\n${raw || 'No response body'}`,
    );
  }

  return parsed as T;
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

export function App() {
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
  const [logs, setLogs] = useState<unknown[]>([]);

  const [orderAmount, setOrderAmount] = useState('100');
  const [workflowName, setWorkflowName] = useState('Workflow demo');
  const [workflowCondition, setWorkflowCondition] = useState('');
  const [workflowActive, setWorkflowActive] = useState(true);

  const [selectedWorkflowId, setSelectedWorkflowId] = useState('');
  const [selectedTrigger, setSelectedTrigger] = useState<TriggerType>('MANUAL_TRIGGER');

  const [eventType, setEventType] = useState<TriggerType>('MANUAL_TRIGGER');
  const [eventPayloadText, setEventPayloadText] = useState('{\n  "amount": 120,\n  "status": "paid"\n}');

  const [actionsDraft, setActionsDraft] = useState<ActionDraft[]>([
    { type: 'CREATE_LOG', order: 1, configText: '{}' },
  ]);

  const [status, setStatus] = useState<string>('');
  const [error, setError] = useState<string>('');
  const [lastResponse, setLastResponse] = useState<unknown>(null);

  const isAuthenticated = useMemo(() => Boolean(token), [token]);

  useEffect(() => {
    if (!token) {
      setMe(null);
      setOrders([]);
      setWorkflows([]);
      setActiveWorkflows([]);
      setExecutions([]);
      setWorkflowExecutions([]);
      setLogs([]);
      return;
    }

    void refreshAll();
  }, [token]);

  async function callAndTrack<T>(label: string, call: Promise<T>) {
    setError('');
    setStatus(`⏳ ${label}...`);
    try {
      const data = await call;
      setLastResponse(data);
      setStatus(`✅ ${label}`);
      return data;
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setError(msg);
      setStatus(`❌ ${label}`);
      throw e;
    }
  }

  async function refreshAll() {
    if (!token) {
      return;
    }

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
  }

  async function onRegister(event: FormEvent) {
    event.preventDefault();
    await callAndTrack(
      'Register',
      apiRequest('/auth/register', 'POST', null, {
        email: authEmail,
        password: authPassword,
      }),
    );
  }

  async function onLogin() {
    const data = await callAndTrack<{ accessToken: string }>(
      'Login',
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
    setStatus('✅ Logged out');
    setLastResponse(null);
    setError('');
  }

  async function onCreateOrder(event: FormEvent) {
    event.preventDefault();
    const amount = Number(orderAmount);

    if (Number.isNaN(amount)) {
      setError('Amount invalide');
      return;
    }

    await callAndTrack('Create order', apiRequest('/orders', 'POST', token, { amount }));
    await refreshAll();
  }

  async function onCreateWorkflow(event: FormEvent) {
    event.preventDefault();

    await callAndTrack(
      'Create workflow',
      apiRequest('/workflows', 'POST', token, {
        name: workflowName,
        isActive: workflowActive,
        condition: workflowCondition || undefined,
      }),
    );

    await refreshAll();
  }

  async function onAssignTrigger() {
    if (!selectedWorkflowId) {
      setError('Sélectionne un workflow');
      return;
    }

    await callAndTrack(
      'Assign trigger',
      apiRequest(`/workflows/${selectedWorkflowId}/trigger`, 'PATCH', token, {
        trigger: selectedTrigger,
      }),
    );

    await refreshAll();
  }

  function addActionDraft() {
    setActionsDraft((prev) => [
      ...prev,
      { type: 'CREATE_LOG', order: prev.length + 1, configText: '{}' },
    ]);
  }

  function updateActionDraft(index: number, patch: Partial<ActionDraft>) {
    setActionsDraft((prev) => prev.map((item, idx) => (idx === index ? { ...item, ...patch } : item)));
  }

  function removeActionDraft(index: number) {
    setActionsDraft((prev) => prev.filter((_, idx) => idx !== index));
  }

  async function onSaveActions() {
    if (!selectedWorkflowId) {
      setError('Sélectionne un workflow');
      return;
    }

    const payload = actionsDraft.map((item) => ({
      type: item.type,
      order: item.order,
      config: safeJsonParse(item.configText),
    }));

    await callAndTrack(
      'Save workflow actions',
      apiRequest(`/workflows/${selectedWorkflowId}/actions`, 'POST', token, payload),
    );

    await refreshAll();
  }

  async function onSendEvent(event: FormEvent) {
    event.preventDefault();

    const payload = safeJsonParse(eventPayloadText);

    await callAndTrack(
      'Send business event',
      apiRequest('/events', 'POST', token, {
        eventType,
        payload,
      }),
    );

    await refreshAll();
  }

  async function onLoadWorkflowExecutions() {
    if (!selectedWorkflowId) {
      setError('Sélectionne un workflow');
      return;
    }

    const data = await callAndTrack<unknown[]>(
      'Load workflow executions',
      apiRequest(`/workflows/${selectedWorkflowId}/executionsHistory`, 'GET', token),
    );

    setWorkflowExecutions(data);
  }

  return (
    <div className="container">
      <h1>OMS Demo Frontend</h1>
      <p className="small">API Base URL: {API_BASE_URL}</p>

      <div className="row" style={{ marginBottom: 12 }}>
        <span className="badge">Auth: {isAuthenticated ? 'connected' : 'anonymous'}</span>
        <button className="secondary" onClick={() => void refreshAll()} disabled={!isAuthenticated}>
          Refresh all
        </button>
        <button className="secondary" onClick={onLogout} disabled={!isAuthenticated}>
          Logout
        </button>
      </div>

      {status && <p className="success">{status}</p>}
      {error && <p className="error">{error}</p>}

      <div className="grid">
        <section className="card stack">
          <h2>1) Auth</h2>
          <form className="stack" onSubmit={onRegister}>
            <input
              placeholder="email"
              value={authEmail}
              onChange={(e) => setAuthEmail(e.target.value)}
              required
            />
            <input
              placeholder="password"
              type="password"
              value={authPassword}
              onChange={(e) => setAuthPassword(e.target.value)}
              required
            />
            <div className="row">
              <button type="submit">Register</button>
              <button className="secondary" type="button" onClick={() => void onLogin()}>
                Login
              </button>
            </div>
          </form>
          <pre className="pre">{pretty(me)}</pre>
        </section>

        <section className="card stack">
          <h2>2) Orders</h2>
          <form className="row" onSubmit={onCreateOrder}>
            <input
              placeholder="amount"
              value={orderAmount}
              onChange={(e) => setOrderAmount(e.target.value)}
            />
            <button type="submit" disabled={!isAuthenticated}>Create order</button>
          </form>
          <pre className="pre">{pretty(orders)}</pre>
        </section>

        <section className="card stack">
          <h2>3) Workflows</h2>
          <form className="stack" onSubmit={onCreateWorkflow}>
            <input
              placeholder="workflow name"
              value={workflowName}
              onChange={(e) => setWorkflowName(e.target.value)}
              required
            />
            <input
              placeholder='condition (ex: amount > 100 or status === "paid")'
              value={workflowCondition}
              onChange={(e) => setWorkflowCondition(e.target.value)}
            />
            <label className="row">
              <input
                type="checkbox"
                checked={workflowActive}
                onChange={(e) => setWorkflowActive(e.target.checked)}
              />
              Active
            </label>
            <button type="submit" disabled={!isAuthenticated}>Create workflow</button>
          </form>
          <pre className="pre">{pretty(workflows)}</pre>
          <p className="small">Active workflows:</p>
          <pre className="pre">{pretty(activeWorkflows)}</pre>
        </section>

        <section className="card stack">
          <h2>4) Trigger + Actions (US06/US07)</h2>
          <div className="row">
            <select
              value={selectedWorkflowId}
              onChange={(e) => setSelectedWorkflowId(e.target.value)}
              className="full"
            >
              <option value="">Select workflow</option>
              {workflows.map((wf) => (
                <option key={wf.id} value={wf.id}>
                  {wf.name} ({wf.id})
                </option>
              ))}
            </select>
          </div>

          <div className="row">
            <select
              value={selectedTrigger}
              onChange={(e) => setSelectedTrigger(e.target.value as TriggerType)}
            >
              {(triggers.length ? triggers : TRIGGER_OPTIONS).map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
            <button onClick={() => void onAssignTrigger()} disabled={!isAuthenticated}>Assign trigger</button>
          </div>

          <div className="stack">
            {actionsDraft.map((action, idx) => (
              <div key={`${action.type}-${idx}`} className="card stack">
                <div className="row">
                  <select
                    value={action.type}
                    onChange={(e) => updateActionDraft(idx, { type: e.target.value as ActionType })}
                  >
                    {ACTION_OPTIONS.map((a) => (
                      <option key={a} value={a}>{a}</option>
                    ))}
                  </select>
                  <input
                    type="number"
                    value={action.order}
                    onChange={(e) => updateActionDraft(idx, { order: Number(e.target.value) })}
                    placeholder="order"
                  />
                  <button className="secondary" type="button" onClick={() => removeActionDraft(idx)}>
                    Remove
                  </button>
                </div>
                <textarea
                  value={action.configText}
                  onChange={(e) => updateActionDraft(idx, { configText: e.target.value })}
                  placeholder='{"newStatus":"processing"}'
                />
              </div>
            ))}
            <div className="row">
              <button className="secondary" type="button" onClick={addActionDraft}>Add action row</button>
              <button type="button" onClick={() => void onSaveActions()} disabled={!isAuthenticated}>Save actions</button>
            </div>
          </div>
        </section>

        <section className="card stack">
          <h2>5) Send Event (US08/US09)</h2>
          <form className="stack" onSubmit={onSendEvent}>
            <select value={eventType} onChange={(e) => setEventType(e.target.value as TriggerType)}>
              {TRIGGER_OPTIONS.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
            <textarea
              value={eventPayloadText}
              onChange={(e) => setEventPayloadText(e.target.value)}
              placeholder='{"orderId":"...","amount":120,"status":"paid"}'
            />
            <button type="submit" disabled={!isAuthenticated}>Send event</button>
          </form>
        </section>

        <section className="card stack">
          <h2>6) Executions + Logs (US12)</h2>
          <div className="row">
            <button className="secondary" onClick={() => void onLoadWorkflowExecutions()} disabled={!isAuthenticated}>
              Load selected workflow executions
            </button>
          </div>
          <p className="small">Global executions history</p>
          <pre className="pre">{pretty(executions)}</pre>
          <p className="small">Selected workflow executions history</p>
          <pre className="pre">{pretty(workflowExecutions)}</pre>
          <p className="small">App logs</p>
          <pre className="pre">{pretty(logs)}</pre>
        </section>
      </div>

      <section className="card" style={{ marginTop: 16 }}>
        <h2>Last API response</h2>
        <pre className="pre">{pretty(lastResponse)}</pre>
      </section>
    </div>
  );
}
