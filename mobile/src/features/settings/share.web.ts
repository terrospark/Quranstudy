import { copy } from '../../copy';

type ShareNavigator = Pick<Navigator, 'clipboard'> & { share?: Navigator['share'] };

const browserNavigator = (): ShareNavigator | undefined => (typeof navigator === 'undefined' ? undefined : navigator);
const browserNotify = (text: string) => {
  if (typeof window !== 'undefined') window.alert(text);
};

/**
 * Browser: the share sheet where the browser has one (phones, Safari). Elsewhere (most desktop
 * browsers) Share.share fails and nothing happened, so copy the sentence and say so; if copying
 * is blocked too, show the sentence so it can be copied by hand. Closing the share sheet is not an error.
 */
export async function shareJariya(nav = browserNavigator(), notify = browserNotify): Promise<void> {
  const text = copy.shareMessage;
  if (nav?.share) {
    try {
      await nav.share({ text });
      return;
    } catch (e) {
      if ((e as { name?: string } | null)?.name === 'AbortError') return;
    }
  }
  try {
    await nav!.clipboard.writeText(text);
    notify(`${copy.copiedAyah}\n\n${text}`);
  } catch {
    notify(text);
  }
}
