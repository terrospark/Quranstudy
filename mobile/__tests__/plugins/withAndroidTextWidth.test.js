/**
 * @jest-environment node
 */
const { addTextWidthStyle, STYLE } = require('../../plugins/withAndroidTextWidth');

const styles = () => ({
  resources: {
    $: { 'xmlns:tools': 'http://schemas.android.com/tools' },
    style: [
      { $: { name: 'AppTheme', parent: 'Theme.AppCompat.DayNight.NoActionBar' }, item: [{ $: { name: 'android:editTextBackground' }, _: '@drawable/edit' }] },
      { $: { name: 'Theme.App.SplashScreen', parent: 'AppTheme' }, item: [] },
    ],
  },
});
const named = (xml, name) => xml.resources.style.filter((style) => style.$.name === name);

describe('withAndroidTextWidth', () => {
  it('lays every Text out by the width React Native measured', () => {
    const out = addTextWidthStyle(styles());
    const app = named(out, 'AppTheme')[0];
    expect(app.item).toContainEqual({ $: { name: 'android:textViewStyle' }, _: `@style/${STYLE}` });
    expect(app.item).toHaveLength(2);
    const [text] = named(out, STYLE);
    expect(text.$.parent).toBe('Widget.AppCompat.TextView');
    expect(text.item).toContainEqual({ $: { name: 'android:useBoundsForWidth', 'tools:targetApi': '35' }, _: 'false' });
  });

  it('is idempotent', () => {
    const once = addTextWidthStyle(styles());
    const copy = JSON.parse(JSON.stringify(once));
    expect(addTextWidthStyle(once)).toEqual(copy);
  });

  it('fails loudly when AppTheme is missing or already styles its text', () => {
    expect(() => addTextWidthStyle({ resources: { style: [] } })).toThrow(/AppTheme/);
    const taken = styles();
    taken.resources.style[0].item.push({ $: { name: 'android:textViewStyle' }, _: '@style/Other' });
    expect(() => addTextWidthStyle(taken)).toThrow(/textViewStyle/);
  });
});
