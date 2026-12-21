/** Where a Settings or profile button goes: a child's phone has no Settings, so it opens their own menu. */
export function settingsHref(isChild: boolean): '/child-menu' | '/settings' {
  return isChild ? '/child-menu' : '/settings';
}
