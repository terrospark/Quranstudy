/**
 * Prints, as JSON, every word a Level 1 lesson shows large, so bake.py can draw it. Not run by hand:
 * bake.py calls it. The list itself lives in the app (`taughtTexts` in taughtTexts.ts), where a test
 * holds the baked file to it.
 */
import { register } from 'node:module';
import { pathToFileURL, fileURLToPath } from 'node:url';

process.removeAllListeners('warning');
register('../voice/hooks.mjs', import.meta.url);
const at = fileURLToPath(new URL('../../mobile/src/features/grammar/taughtTexts.ts', import.meta.url));
const { taughtTexts } = await import(pathToFileURL(at).href);
process.stdout.write(JSON.stringify(taughtTexts()));
