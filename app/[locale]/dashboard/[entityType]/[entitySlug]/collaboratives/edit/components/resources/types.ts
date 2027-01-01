export type ResourceKind = 'dataset' | 'usecase' | 'publication' | 'event';

/** What every "create and connect" drawer takes. */
export interface AddResourceSheetProps {
  open: boolean;
  onClose: () => void;
  /** Header arguments that say which user or organisation owns the new item. */
  ownerArgs: Record<string, string>;
  /** Connects the item to the Collaborative. Rejects when it was not connected. */
  onConnect: (id: string) => Promise<void>;
  /** Called once the item is connected, to refresh the card. */
  onAdded: () => void;
  onBusy?: (busy: boolean) => void;
  /** False when saving must submit for review instead of publishing. */
  canPublish: boolean;
}
