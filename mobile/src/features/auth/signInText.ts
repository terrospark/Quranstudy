import { t } from '../../i18n/store';

/** Wording of the sign-in screen. The words live in shared/strings (signInScreen.*); read at render time. */
export const signInText = {
  get headline() { return t('signInScreen.headline'); },
  get subtitle() { return t('signInScreen.subtitle'); },
  get continueWithEmail() { return t('signInScreen.continueWithEmail'); },
  get otherWays() { return t('signInScreen.otherWays'); },
  get emailPlaceholder() { return t('signInScreen.emailPlaceholder'); },
  get passwordPlaceholder() { return t('signInScreen.passwordPlaceholder'); },
  passwordShow: (field: string) => t('signInScreen.passwordShow', { field }),
  passwordHide: (field: string) => t('signInScreen.passwordHide', { field }),
  get termsLead() { return t('signInScreen.termsLead'); },
  get termsPrivacy() { return t('signInScreen.termsPrivacy'); },
  get termsEnd() { return t('signInScreen.termsEnd'); },
  get termsChild() { return t('signInScreen.termsChild'); },
};
