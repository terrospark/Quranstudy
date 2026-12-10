// After `expo export -p web`: fail the build if dist/ carries a LAN address or a server-only secret
// name (the web bundle is public). Run by `npm run build:web`.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const FORBIDDEN = [/192\.168\./, /service_role/, /QF_CLIENT/, /SMTP_/];
const bad = [];
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else if (/\.(js|html|json|map)$/.test(name)) {
      const text = readFileSync(p, 'utf8');
      for (const re of FORBIDDEN) if (re.test(text)) bad.push(`${p}: ${re}`);
    }
  }
};
walk('dist');
if (bad.length) {
  console.error(`dist/ must not contain these:\n${bad.join('\n')}`);
  process.exit(1);
}
console.log('dist/ checked: no LAN addresses or server secret names.');
