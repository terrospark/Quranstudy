import { alertOnce } from './alertOnce';

export interface ConfirmOptions {
  title: string;
  body?: string;
  cancel: string;
  confirm: string;
  /** Shows the confirm button in red on iOS (delete, sign out, remove). */
  destructive?: boolean;
  onConfirm: () => void;
  onCancel?: () => void;
}

/** "Are you sure?" with Cancel and one action. Phones: the system alert. Browser: confirm.web.ts. */
export function confirmAction(o: ConfirmOptions): void {
  alertOnce(o.title, o.body, [
    { text: o.cancel, style: 'cancel', onPress: o.onCancel },
    { text: o.confirm, style: o.destructive ? 'destructive' : 'default', onPress: o.onConfirm },
  ]);
}
