import { t } from '../../i18n/store';

/**
 * Wording for the Listen screen and its voice commands. The words live in shared/strings
 * (listenScreen.*); read at render time. The command phrases in `voiceGroups` stay in English on
 * purpose: they are what the English-only parser in listenVoice.ts understands.
 */
export const listenText = {
  get back() { return t('listenScreen.back'); },
  get change() { return t('changePortion'); },
  get ready() { return t('listenScreen.ready'); },
  get readyAyahByAyah() { return t('listenScreen.readyAyahByAyah'); },
  get barsHint() { return t('listenScreen.barsHint'); },
  goToAyah: (key: string) => t('listenScreen.goToAyah', { key }),
  where: (key: string, page: number) => t('listenScreen.where', { key, page }),
  span: (label: string, first: string, last: string) => t('listenScreen.span', { label, first, last }),
  get speak() { return t('listenScreen.speak'); },
  get voiceTitle() { return t('voiceTitle'); },
  get voiceListening() { return t('reciteListening'); },
  get voiceHeard() { return t('listenScreen.voiceHeard'); },
  get voicePrompt() { return t('listenScreen.voicePrompt'); },
  get voiceDoing() { return t('listenScreen.voiceDoing'); },
  get voiceMissed() { return t('listenScreen.voiceMissed'); },
  get voiceMissedBody() { return t('listenScreen.voiceMissedBody'); },
  get voiceTryAgain() { return t('retry'); },
  get voiceCloseButton() { return t('readerClose'); },
  get voiceDenied() { return t('listenScreen.voiceDenied'); },
  get voiceDeniedBody() { return t('listenScreen.voiceDeniedBody'); },
  get voiceOpenSettings() { return t('reciteOpenSettings'); },
  get voiceNotNow() { return t('firstRunNotNow'); },
  get voiceGroups() {
    return [
      { name: t('listenScreen.voiceGroupPlaying'), items: ['Play', 'Pause', 'Next ayah', 'Go back one ayah'] },
      { name: t('listenScreen.voiceGroupMemorising'), items: ['Repeat each ayah three times', 'Slower', 'Normal speed'] },
    ];
  },
  saidPlaying: (key: string) => t('listenScreen.saidPlaying', { key }),
  get saidPaused() { return t('listenScreen.saidPaused'); },
  saidAyah: (key: string) => t('tafsirAyah', { key }),
  saidRepeat: (n: number) => t('listenScreen.saidRepeat', { n }),
  saidSpeed: (rate: number) => t('listenScreen.saidSpeed', { rate }),
  get saidNormalSpeed() { return t('listenScreen.saidNormalSpeed'); },
};
