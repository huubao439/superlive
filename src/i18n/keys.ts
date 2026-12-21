/// <reference types="node" />
/**
 * Finds every text the app translates: the first argument of t('…') and mark('…') in the source.
 * Used by the coverage test (Node only; not part of the app bundle).
 */
import * as fs from 'fs';
import * as path from 'path';
import * as ts from 'typescript';

const SKIP = /(__tests__|[\\/]testing[\\/]|[\\/]i18n[\\/])/;

export function findKeys(root: string): Map<string, string[]> {
  const keys = new Map<string, string[]>();
  const walk = (dir: string) => {
    for (const name of fs.readdirSync(dir)) {
      const p = path.join(dir, name);
      if (fs.statSync(p).isDirectory()) walk(p);
      else if (/\.tsx?$/.test(p) && !SKIP.test(p)) scan(p);
    }
  };
  const scan = (file: string) => {
    const src = fs.readFileSync(file, 'utf8');
    const kind = file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
    const sf = ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true, kind);
    const visit = (n: ts.Node) => {
      if (
        ts.isCallExpression(n) &&
        ts.isIdentifier(n.expression) &&
        (n.expression.text === 't' || n.expression.text === 'mark') &&
        n.arguments[0] &&
        (ts.isStringLiteral(n.arguments[0]) || ts.isNoSubstitutionTemplateLiteral(n.arguments[0]))
      ) {
        const key = n.arguments[0].text;
        const line = sf.getLineAndCharacterOfPosition(n.getStart()).line + 1;
        const where = `${path.relative(root, file).replace(/\\/g, '/')}:${line}`;
        keys.set(key, [...(keys.get(key) ?? []), where]);
      }
      ts.forEachChild(n, visit);
    };
    visit(sf);
  };
  walk(root);
  return keys;
}
