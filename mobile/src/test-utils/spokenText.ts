type Node = null | string | { props?: Record<string, unknown>; children?: Node[] | null } | Node[];

/** Every text a rendered tree shows, and every label it gives a screen reader. */
export function wordsOn(tree: unknown): string[] {
  const out: string[] = [];
  const visit = (node: Node) => {
    if (node === null || node === undefined) return;
    if (typeof node === 'string') {
      out.push(node);
      return;
    }
    if (Array.isArray(node)) {
      node.forEach(visit);
      return;
    }
    const { accessibilityLabel, accessibilityHint, placeholder, accessibilityValue, modifiers } = node.props ?? {};
    const spokenValue = (accessibilityValue as { text?: unknown } | undefined)?.text;
    for (const v of [accessibilityLabel, accessibilityHint, placeholder, spokenValue]) if (typeof v === 'string') out.push(v);
    // SwiftUI views carry their label as a modifier.
    if (Array.isArray(modifiers)) {
      for (const m of modifiers as Record<string, unknown>[]) {
        if (m?.$type === 'accessibilityLabel') out.push(...Object.entries(m).filter(([k, v]) => k !== '$type' && typeof v === 'string').map(([, v]) => v as string));
      }
    }
    (node.children ?? []).forEach(visit);
  };
  visit(tree as Node);
  return out;
}

/** The words on a tree that still hold Latin letters once `data` (names, places) is taken out. */
export function latinWordsOn(tree: unknown, data: string[] = []): string[] {
  return wordsOn(tree).filter((s) => /[A-Za-z]/.test(data.reduce((left, d) => left.split(d).join(''), s)));
}
