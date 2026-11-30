// `copy` getters read the current Interface Language. A read at module load runs once and keeps
// the language the app started in, so every read must sit inside a function or component.
import fs from 'fs';
import path from 'path';
import ts from 'typescript';

const root = path.join(__dirname, '../../..');
const skip = new Set(['node_modules', '__tests__', 'generated', 'test-utils']);

function sources(dir: string, out: string[] = []): string[] {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (!skip.has(e.name)) sources(p, out);
    } else if (/\.tsx?$/.test(e.name) && !/\.test\./.test(e.name) && p !== path.join(root, 'src/copy.ts')) out.push(p);
  }
  return out;
}

function eagerReads(file: string): string[] {
  const sf = ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true);
  const found: string[] = [];
  const visit = (n: ts.Node, deferred: boolean) => {
    const inside = deferred || ts.isFunctionLike(n) || ts.isClassDeclaration(n);
    if (!inside && ts.isPropertyAccessExpression(n) && n.expression.getText(sf) === 'copy') {
      const line = sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1;
      found.push(`${path.relative(root, file)}:${line} ${n.getText(sf)}`);
    }
    ts.forEachChild(n, (c) => visit(c, inside));
  };
  visit(sf, false);
  return found;
}

it('no module reads copy at load time', () => {
  const reads = ['app', 'src'].flatMap((d) => sources(path.join(root, d))).flatMap(eagerReads);
  expect(reads).toEqual([]);
});
