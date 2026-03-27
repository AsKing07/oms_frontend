import { ApiActivityEntry, UiMessage } from '../app-models';

type ApiActivityPanelProps = {
  activity: ApiActivityEntry[];
  lastResponse: unknown;
  message: UiMessage | null;
  token: string | null;
  apiBaseUrl: string;
};

function pretty(value: unknown): string {
  return JSON.stringify(value, null, 2) ?? 'null';
}

export function ApiActivityPanel(props: ApiActivityPanelProps) {
  return (
    <div className="grid api-grid">
      <section className="card stack">
        <h2>Activité API</h2>
        <div className="timeline">
          {props.activity.map((entry) => (
            <article key={entry.id} className={`timeline-item ${entry.status}`}>
              <div className="timeline-head">
                <strong>{entry.label}</strong>
                <span className="small">{entry.timestamp}</span>
              </div>
              <p className="small">Durée: {entry.durationMs} ms</p>
              {entry.details && <p className="small timeline-details">{entry.details}</p>}
            </article>
          ))}
          {props.activity.length === 0 && <p className="small">Aucune activité API pour le moment.</p>}
        </div>
      </section>

      <section className="card stack">
        <h2>Dernière réponse API</h2>
        <pre className="pre">{pretty(props.lastResponse)}</pre>
      </section>

      <section className="card stack">
        <h2>Contexte de session</h2>
        <p className="small">Base URL: {props.apiBaseUrl}</p>
        <p className="small">Token présent: {props.token ? 'oui' : 'non'}</p>
        <p className="small">Dernière notification:</p>
        <pre className="pre">{pretty(props.message)}</pre>
      </section>
    </div>
  );
}
