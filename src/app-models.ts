import { ActionType, TriggerType } from './types';

export type ApiMethod = 'GET' | 'POST' | 'PATCH';
export type AppTab = 'workspace' | 'data' | 'api';
export type ActivityStatus = 'success' | 'error' | 'info';

export type Workflow = {
  id: string;
  name: string;
  isActive: boolean;
  trigger: TriggerType;
  condition?: string | null;
  createdAt?: string;
};

export type ActionDraft = {
  type: ActionType;
  order: number;
  configText: string;
};

export type WorkflowActionItem = {
  id: string;
  workflowId: string;
  type: ActionType;
  order: number;
  config?: unknown;
};

export type UiMessage = {
  tone: ActivityStatus;
  text: string;
};

export type ApiActivityEntry = {
  id: number;
  label: string;
  status: ActivityStatus;
  timestamp: string;
  durationMs: number;
  details?: string;
};
