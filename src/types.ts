export type TriggerType =
  | 'USER_REGISTERED'
  | 'ORDER_CREATED'
  | 'MANUAL_TRIGGER'
  | 'ORDER_PAID'
  | 'ORDER_NUM';

export type ActionType =
  | 'NOTIFY_ADMIN'
  | 'NOTIFY_USER'
  | 'CREATE_LOG'
  | 'CREATE_TASK_DB'
  | 'UPDATE_STATUS'
  | 'CALL_WEBHOOK';

export type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };
