import { copy } from '../../../copy';
import { shareJariya } from '../share.web';

const clipboard = (writeText: (t: string) => Promise<void>) => ({ writeText }) as unknown as Clipboard;

describe('shareJariya in the browser', () => {
  it('uses the browser share sheet when there is one', async () => {
    const share = jest.fn(async () => undefined);
    const writeText = jest.fn(async () => undefined);
    const notify = jest.fn();
    await shareJariya({ share, clipboard: clipboard(writeText) }, notify);
    expect(share).toHaveBeenCalledWith({ text: copy.shareMessage });
    expect(writeText).not.toHaveBeenCalled();
    expect(notify).not.toHaveBeenCalled();
  });

  it('does nothing more when the person closes the share sheet', async () => {
    const share = jest.fn(async () => {
      throw Object.assign(new Error('closed'), { name: 'AbortError' });
    });
    const writeText = jest.fn(async () => undefined);
    const notify = jest.fn();
    await shareJariya({ share, clipboard: clipboard(writeText) }, notify);
    expect(writeText).not.toHaveBeenCalled();
    expect(notify).not.toHaveBeenCalled();
  });

  it('copies the sentence and says so when the browser has no share sheet', async () => {
    const writeText = jest.fn(async () => undefined);
    const notify = jest.fn();
    await shareJariya({ clipboard: clipboard(writeText) }, notify);
    expect(writeText).toHaveBeenCalledWith(copy.shareMessage);
    expect(notify).toHaveBeenCalledWith(`${copy.copiedAyah}\n\n${copy.shareMessage}`);
  });

  it('copies when sharing fails for another reason', async () => {
    const share = jest.fn(async () => {
      throw Object.assign(new Error('nope'), { name: 'NotAllowedError' });
    });
    const writeText = jest.fn(async () => undefined);
    await shareJariya({ share, clipboard: clipboard(writeText) }, jest.fn());
    expect(writeText).toHaveBeenCalledWith(copy.shareMessage);
  });

  it('shows the sentence to copy by hand when copying is blocked', async () => {
    const notify = jest.fn();
    await shareJariya({ clipboard: clipboard(async () => Promise.reject(new Error('blocked'))) }, notify);
    expect(notify).toHaveBeenCalledWith(copy.shareMessage);
  });
});
