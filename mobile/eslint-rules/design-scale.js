// Rejects a font size, spacing or corner radius that is not on the app's scale (src/theme/scale.ts).
// Only number literals are checked: a token (`space.md`) or a sum (`radius.control - space.xs`) passes.
// src/theme/__tests__/scale.test.ts keeps these lists equal to the tokens.
const FONT_SIZES = [12, 13, 15, 17, 20, 22, 28, 34];
const SPACING = [0, 2, 4, 8, 12, 16, 20, 24, 32, 48, 64];
const RADII = [0, 2, 4, 8, 14, 24, 999];

const SPACING_KEY = /^(padding|margin)(Top|Bottom|Left|Right|Start|End|Horizontal|Vertical|Inline|Block)?$|^(gap|rowGap|columnGap)$/;
const RADIUS_KEY = /^border((Top|Bottom)(Left|Right|Start|End))?Radius$/;

/** The number a property is set to, or null when it is not a plain (possibly negative) literal. */
function literal(node) {
  if (node.type === 'Literal' && typeof node.value === 'number') return node.value;
  if (node.type === 'UnaryExpression' && node.operator === '-' && node.argument.type === 'Literal' && typeof node.argument.value === 'number') {
    return -node.argument.value;
  }
  return null;
}

module.exports = {
  FONT_SIZES,
  SPACING,
  RADII,
  meta: {
    type: 'suggestion',
    docs: { description: 'Font sizes, spacing and corner radii come from src/theme/scale.ts' },
    schema: [],
    messages: {
      off: '{{key}}: {{value}} is not on the {{kind}} scale ({{allowed}}). Use a token from src/theme/scale.ts.',
    },
  },
  create(context) {
    return {
      Property(node) {
        if (node.computed) return;
        const key = node.key.type === 'Identifier' ? node.key.name : node.key.value;
        if (typeof key !== 'string') return;
        const value = literal(node.value);
        if (value === null) return;
        const [kind, allowed] =
          key === 'fontSize' ? ['type', FONT_SIZES] : SPACING_KEY.test(key) ? ['spacing', SPACING] : RADIUS_KEY.test(key) ? ['radius', RADII] : [];
        if (!allowed || allowed.includes(Math.abs(value))) return;
        context.report({ node: node.value, messageId: 'off', data: { key, value: String(value), kind, allowed: allowed.join(', ') } });
      },
    };
  },
};
