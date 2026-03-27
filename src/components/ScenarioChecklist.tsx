type ScenarioChecklistProps = {
  isAuthenticated: boolean;
  workflowsCount: number;
  activeWorkflowsCount: number;
  ordersCount: number;
  executionsCount: number;
  logsCount: number;
  availableTriggers: string[];
  availableActions: string[];
};

type Step = {
  label: string;
  done: boolean;
  hint: string;
};

function StepItem({ step }: { step: Step }) {
  return (
    <article className={`check-item ${step.done ? 'done' : 'todo'}`}>
      <div>
        <strong>{step.label}</strong>
        <p className="small">{step.hint}</p>
      </div>
      <span className={`pill ${step.done ? 'on' : 'off'}`}>{step.done ? 'ok' : 'todo'}</span>
    </article>
  );
}

export function ScenarioChecklist(props: ScenarioChecklistProps) {
  const steps: Step[] = [
    {
      label: 'Authentification réussie',
      done: props.isAuthenticated,
      hint: 'Crée un compte puis connecte-toi pour accéder aux routes privées.',
    },
    {
      label: 'Configuration des workflows',
      done: props.workflowsCount > 0,
      hint: 'Crée au moins un workflow avec trigger + actions.',
    },
    {
      label: 'Workflows actifs',
      done: props.activeWorkflowsCount > 0,
      hint: 'Le moteur exécute uniquement les workflows actifs.',
    },
    {
      label: 'Événements métiers reçus',
      done: props.executionsCount > 0,
      hint: 'Envoie des événements MANUAL_TRIGGER / ORDER_CREATED / ORDER_PAID.',
    },
    {
      label: 'Observabilité backend',
      done: props.logsCount > 0,
      hint: 'Les logs applicatifs confirment les exécutions d’actions.',
    },
  ];

  return (
    <section className="card stack">
      <h2>Couverture des scénarios</h2>
      <p className="small">Parcours complet basé sur les scénarios backend (auth, workflows, événements, logs).</p>

      <div className="check-grid">
        {steps.map((step) => (
          <StepItem key={step.label} step={step} />
        ))}
      </div>

      <div className="row">
        <div className="stack chip-group">
          <p className="small">Triggers supportés</p>
          <div className="chip-wrap">
            {props.availableTriggers.map((trigger) => (
              <span key={trigger} className="chip">{trigger}</span>
            ))}
          </div>
        </div>

        <div className="stack chip-group">
          <p className="small">Actions supportées</p>
          <div className="chip-wrap">
            {props.availableActions.map((action) => (
              <span key={action} className="chip">{action}</span>
            ))}
          </div>
        </div>
      </div>

      <p className="small">Commandes créées: {props.ordersCount}</p>
    </section>
  );
}
