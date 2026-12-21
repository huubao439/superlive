import * as path from 'path';

import { findKeys } from '../keys';
import { vi } from '../vi';

const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe('Vietnamese translation', () => {
  const keys = findKeys(path.join(__dirname, '..', '..'));

  it('has a translation for every text in the app', () => {
    const missing = [...keys.keys()]
      .filter((k) => !(k in vi))
      .map((k) => `${k}  (${keys.get(k)?.[0]})`);
    expect(missing).toEqual([]);
  });

  it('has no translations the app no longer uses', () => {
    expect(Object.keys(vi).filter((k) => !keys.has(k))).toEqual([]);
  });

  it('keeps every {placeholder} of the English text', () => {
    const wrong = Object.entries(vi)
      .filter(([en, tr]) => placeholders(en).join() !== placeholders(tr).join())
      .map(([en]) => en);
    expect(wrong).toEqual([]);
  });
});
