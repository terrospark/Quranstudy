import { IntlMessageFormat } from 'intl-messageformat';
import { formatMessage } from '../format';
import { languages, loaders, type MessageKey } from '../generated/catalog';

/** Text with no message syntax skips the parser. The parser must agree with every one of them. */
const translated = languages.map((l) => l.code).filter((code) => Object.keys(loaders[code]()).length > 0);

it.each(translated)('%s: text that skips the parser reads the same', (code) => {
  const wrong: string[] = [];
  let plain = 0;
  for (const [key, source] of Object.entries(loaders[code]())) {
    if (/[{}<>']/.test(source)) continue;
    plain += 1;
    const parsed = new IntlMessageFormat(source, 'en').format({ count: 2 });
    if (parsed !== source || (source && formatMessage(code, key as MessageKey, { count: 2 }) !== source)) wrong.push(key);
  }
  expect(wrong).toEqual([]);
  expect(plain).toBeGreaterThan(0);
});
