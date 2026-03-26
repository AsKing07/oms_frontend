import { useState } from 'react';
import { Workflow } from '../app-models';

type DataExplorerProps = {
  orders: unknown[];
  workflows: Workflow[];
  workflowActions: unknown[];
  activeWorkflows: Workflow[];
  executions: unknown[];
  workflowExecutions: unknown[];
  logs: unknown[];
  showRawData: boolean;
  logsFilter: string;
  onLogsFilterChange: (filter: string) => void;
};

function asRecord(value: unknown): Record<string, unknown> | null {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return null;
}

function fieldAsText(item: unknown, fieldNames: string[], fallback = '-'): string {
  const record = asRecord(item);
  if (!record) {
    return fallback;
  }

  for (const fieldName of fieldNames) {
    const current = record[fieldName];
    if (current !== undefined && current !== null) {
      if (typeof current === 'string') {
        return current;
      }
      if (typeof current === 'number' || typeof current === 'boolean') {
        return String(current);
      }
      return JSON.stringify(current);
    }
  }

  return fallback;
}

function pretty(value: unknown): string {
  return JSON.stringify(value, null, 2) ?? 'null';
}

function DataTable({
  title,
  items,
  columns,
}: {
  title: string;
  items: unknown[];
  columns: Array<{ label: string; fields: string[] }>;
}) {
  const [rowsToShow, setRowsToShow] = useState(12);
  const hasMore = items.length > rowsToShow;

  return (
    <section className="card stack">
      <h2>{title}</h2>
      {items.length === 0 ? (
        <p className="small">Aucune donnée.</p>
      ) : (
        <>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  {columns.map((column) => (
                    <th key={column.label}>{column.label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {items.slice(0, rowsToShow).map((item, index) => (
                  <tr key={`${title}-${index}`}>
                    {columns.map((column) => (
                      <td key={column.label}>{fieldAsText(item, column.fields)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {hasMore && (
            <button
              className="secondary full"
              style={{ marginTop: 8 }}
              onClick={() => setRowsToShow((prev) => prev + 12)}
            >
              Voir plus ({rowsToShow}/{items.length})
            </button>
          )}
        </>
      )}
    </section>
  );
}

export function DataExplorer(props: DataExplorerProps) {
  const [logsRowsToShow, setLogsRowsToShow] = useState(12);
  const mergedExecutions = [...props.workflowExecutions, ...props.executions];

  const filteredLogs = props.logs.filter((log) => {
    if (!props.logsFilter.trim()) {
      return true;
    }

    const record = asRecord(log);
    if (!record) {
      return false;
    }

    const searchLower = props.logsFilter.toLowerCase();
    const level = String(record.level || '').toLowerCase();
    const message = String(record.message || record.text || '').toLowerCase();
    const timestamp = String(record.createdAt || record.timestamp || '').toLowerCase();

    return level.includes(searchLower) || message.includes(searchLower) || timestamp.includes(searchLower);
  });

  const logsHasMore = filteredLogs.length > logsRowsToShow;

  return (
    <div className="grid">
      <DataTable
        title="Orders"
        items={props.orders}
        columns={[
          { label: 'ID', fields: ['id', '_id'] },
          { label: 'Amount', fields: ['amount', 'totalAmount'] },
          { label: 'Status', fields: ['status'] },
          { label: 'Created', fields: ['createdAt'] },
        ]}
      />

      <DataTable
        title="Workflows"
        items={props.workflows}
        columns={[
          { label: 'ID', fields: ['id', '_id'] },
          { label: 'Name', fields: ['name'] },
          { label: 'Trigger', fields: ['trigger'] },
          { label: 'Active', fields: ['isActive'] },
          { label: 'Condition', fields: ['condition'] },
        ]}
      />

      <DataTable
        title="Active Workflows"
        items={props.activeWorkflows}
        columns={[
          { label: 'ID', fields: ['id', '_id'] },
          { label: 'Name', fields: ['name'] },
          { label: 'Trigger', fields: ['trigger'] },
          { label: 'Created', fields: ['createdAt'] },
        ]}
      />

      <DataTable
        title="Workflow Actions (selected workflow)"
        items={props.workflowActions}
        columns={[
          { label: 'ID', fields: ['id', '_id'] },
          { label: 'Type', fields: ['type', 'actionType'] },
          { label: 'Order', fields: ['order'] },
          { label: 'Workflow ID', fields: ['workflowId'] },
          { label: 'Config', fields: ['config'] },
        ]}
      />

      <DataTable
        title="Executions"
        items={mergedExecutions}
        columns={[
          { label: 'Workflow', fields: ['workflowId', 'id', '_id'] },
          { label: 'Event', fields: ['eventType', 'trigger'] },
          { label: 'Status', fields: ['status'] },
          { label: 'Started', fields: ['startedAt', 'createdAt'] },
          { label: 'Finished', fields: ['finishedAt'] },
        ]}
      />

      <section className="card stack">
        <h2>Application Logs</h2>
        <input
          type="text"
          placeholder="Filtre par level, message, ou date..."
          value={props.logsFilter}
          onChange={(event) => props.onLogsFilterChange(event.target.value)}
          className="full"
          style={{ marginBottom: 12 }}
        />
        <p className="small">
          Affichage {Math.min(logsRowsToShow, filteredLogs.length)} sur {filteredLogs.length} logs filtrés (total: {props.logs.length})
        </p>
        {filteredLogs.length === 0 ? (
          <p className="small">Aucun log correspondant.</p>
        ) : (
          <>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Level</th>
                    <th>Message</th>
                    <th>Date</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredLogs.slice(0, logsRowsToShow).map((log, index) => (
                    <tr key={`log-${index}`}>
                      <td>{fieldAsText(log, ['level'])}</td>
                      <td>{fieldAsText(log, ['message', 'text'])}</td>
                      <td>{fieldAsText(log, ['createdAt', 'timestamp'])}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {logsHasMore && (
              <button
                className="secondary full"
                style={{ marginTop: 8 }}
                onClick={() => setLogsRowsToShow((prev) => prev + 12)}
              >
                Voir plus ({Math.min(logsRowsToShow, filteredLogs.length)}/{filteredLogs.length})
              </button>
            )}
          </>
        )}
      </section>

      {props.showRawData && (
        <section className="card stack">
          <h2>Raw Payloads</h2>
          <pre className="pre">{pretty({
            orders: props.orders,
            workflows: props.workflows,
            workflowActions: props.workflowActions,
            activeWorkflows: props.activeWorkflows,
            executions: props.executions,
            workflowExecutions: props.workflowExecutions,
            logs: props.logs,
          })}</pre>
        </section>
      )}
    </div>
  );
}
