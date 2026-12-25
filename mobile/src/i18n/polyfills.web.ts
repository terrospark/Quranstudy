// The web app needs none of the Intl polyfills in polyfills.ts: its own code already uses syntax
// that only browsers with Intl.PluralRules and Intl.Locale can run. Leaving them out keeps them
// out of the download every page waits for.
export function ensurePluralRules(_code: string): void {}
