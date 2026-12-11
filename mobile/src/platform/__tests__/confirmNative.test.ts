import { Alert } from 'react-native';
import { confirmAction as confirmNative } from '../confirm';

const base = { title: 'Remove plan?', body: 'Your nights are kept.', cancel: 'Cancel', confirm: 'Remove' };

describe('confirmAction on phones', () => {
  it('shows the system alert with Cancel and a destructive action', () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    const onConfirm = jest.fn();
    confirmNative({ ...base, destructive: true, onConfirm });
    const [title, body, buttons] = alert.mock.calls[0];
    expect([title, body]).toEqual(['Remove plan?', 'Your nights are kept.']);
    expect(buttons!.map((b) => [b.text, b.style])).toEqual([
      ['Cancel', 'cancel'],
      ['Remove', 'destructive'],
    ]);
    buttons![1].onPress?.();
    expect(onConfirm).toHaveBeenCalledTimes(1);
    alert.mockRestore();
  });
});
