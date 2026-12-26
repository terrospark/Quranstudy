/** Where a Settings or profile button goes: a younger child's phone has no Settings, so it opens their own menu. */
export function settingsHref(settingsClosed: boolean): '/child-menu' | '/settings' {
  return settingsClosed ? '/child-menu' : '/settings';
}
