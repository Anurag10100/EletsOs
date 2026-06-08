export const EVENT_ACTIVATED_CHANNEL = 'eletsos:events:activated';

export interface EventActivatedMessage {
  type: 'EventActivated';
  eventId: string;
  eventDraftId: string;
  userId: string;
  at: string;
}
