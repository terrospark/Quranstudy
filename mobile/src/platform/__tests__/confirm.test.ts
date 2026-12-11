import { confirmAction as confirmWeb } from '../confirm.web';

const base = { title: 'Remove plan?', body: 'Your nights are kept.', cancel: 'Cancel', confirm: 'Remove' };

describe('confirmAction on the web', () => {
  it('asks with the title and body, and runs the action on OK', () => {
    const onConfirm = jest.fn();
    const onCancel = jest.fn();
    const ask = jest.fn(() => true);
    confirmWeb({ ...base, onConfirm, onCancel }, ask);
    expect(ask).toHaveBeenCalledWith('Remove plan?\n\nYour nights are kept.');
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onCancel).not.toHaveBeenCalled();
  });

  it('runs onCancel, not the action, on Cancel', () => {
    const onConfirm = jest.fn();
    const onCancel = jest.fn();
    confirmWeb({ ...base, onConfirm, onCancel }, () => false);
    expect(onConfirm).not.toHaveBeenCalled();
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('asks with the title alone when there is no body', () => {
    const ask = jest.fn(() => false);
    confirmWeb({ ...base, body: undefined, onConfirm: jest.fn() }, ask);
    expect(ask).toHaveBeenCalledWith('Remove plan?');
  });
});
