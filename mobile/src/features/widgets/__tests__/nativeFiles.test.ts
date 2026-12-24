import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { blend } from '../../../theme/contrast';
import { palette } from '../../../theme/palettes';

const mobile = join(__dirname, '../../../..');
const res = join(mobile, 'modules/jariya-widgets/android/src/main/res');
const read = (path: string) => readFileSync(path, 'utf8');
const xmlFiles = (folder: string) => readdirSync(join(res, folder)).map((f) => join(res, folder, f));

test('the native strings are generated from shared/strings', () => {
  expect(() => execFileSync('node', [join(mobile, 'scripts/widget-strings.mjs'), '--check'], { stdio: 'pipe' })).not.toThrow();
});

test.each([['values', false], ['values-night', true]] as const)('%s holds the Lapis colours', (folder, dark) => {
  const j = palette('lapis', dark);
  const card = blend(j.card, j.bg);
  const colours = Object.fromEntries(
    [...read(join(res, folder, 'colors.xml')).matchAll(/name="(\w+)">(#\w+)</g)].map((m) => [m[1], m[2]]),
  );
  expect(colours).toEqual({
    jariya_widget_card: card,
    jariya_widget_label: blend(j.muted, card),
    jariya_widget_title: blend(j.ink, card),
  });
});

test('every resource the widgets name exists', () => {
  const manifest = join(res, '../AndroidManifest.xml');
  const files = [manifest, ...xmlFiles('layout'), ...xmlFiles('xml'), ...xmlFiles('drawable')];
  const strings = read(join(res, 'values/strings.xml')) + read(join(res, 'values/colors.xml'));
  for (const file of files) {
    for (const [, kind, name] of read(file).matchAll(/"@(string|color|layout|xml|drawable)\/(\w+)"/g)) {
      const found = kind === 'string' || kind === 'color'
        ? strings.includes(`<${kind} name="${name}"`)
        : existsSync(join(res, kind, `${name}.xml`));
      expect(`${kind}/${name} ${found}`).toBe(`${kind}/${name} true`);
    }
  }
});

test('the ids the Kotlin draws into are in the layout', () => {
  const kotlin = read(join(mobile, 'modules/jariya-widgets/android/src/main/java/com/jariya/widgets/FaceWidget.kt'));
  const body = read(join(res, 'layout/jariya_widget_body.xml'));
  const ids = new Set([...kotlin.matchAll(/(?<!android\.)R\.id\.(\w+)/g)].map((m) => m[1]));
  expect(ids.size).toBeGreaterThan(10);
  for (const id of ids) expect(body).toContain(`"@+id/${id}"`);
});

test('the app, the extension and the module share one App Group', () => {
  const group = 'group.org.alameenfoundation.jariya';
  for (const file of [
    'app.json', 'targets/JariyaHomeWidgets/expo-target.config.js',
    'targets/JariyaHomeWidgets/WidgetData.swift', 'modules/jariya-widgets/ios/JariyaWidgetsModule.swift',
  ]) expect(read(join(mobile, file))).toContain(group);
});
