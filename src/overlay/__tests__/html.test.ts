import { DEFAULT_SETUP } from '../defaults';
import { HTML_TEMPLATES } from '../html/templates';
import {
  fillTemplate,
  matchVars,
  overlayDocument,
  stripScripts,
  usedVariables,
  VARIABLES,
} from '../html/variables';

const vars = matchVars({
  setup: {
    ...DEFAULT_SETUP,
    home: { ...DEFAULT_SETUP.home, name: 'A & B <FC>' },
  },
  homeScore: 2,
  awayScore: 1,
  period: '2H',
  clock: { main: '67:12', extra: null },
  addedMin: 3,
});

describe('HTML overlay placeholders', () => {
  it('fills live match data and escapes it', () => {
    expect(fillTemplate('<b>{{homeName}}</b> {{homeScore}}-{{ awayScore }} {{clock}}', vars)).toBe(
      '<b>A &amp; B &lt;FC&gt;</b> 2-1 67:12',
    );
    expect(fillTemplate('{{periodLabel}} {{addedTime}} {{extraTime}}|', vars)).toBe(
      '2nd half +3 |',
    );
  });

  it('leaves unknown placeholders alone', () => {
    expect(fillTemplate('{{nope}} {{homeCode}}', vars)).toBe('{{nope}} OTSV');
  });

  it('lists the placeholders a template uses', () => {
    expect(usedVariables('{{clock}} {{homeScore}} {{clock}} {{x}}').sort()).toEqual([
      'clock',
      'homeScore',
    ]);
  });

  it('every template only uses known placeholders and renders without leftovers', () => {
    const known = new Set<string>(VARIABLES.map((v) => v.name));
    for (const t of HTML_TEMPLATES) {
      for (const m of t.html.matchAll(/\{\{\s*([a-zA-Z]+)\s*\}\}/g))
        expect(known.has(m[1]!)).toBe(true);
      expect(fillTemplate(t.html, vars)).not.toMatch(/\{\{/);
    }
  });
});

describe('overlay document', () => {
  it('wraps a fragment in a transparent page of the exact size', () => {
    const doc = overlayDocument('<div>hi</div>', 600, 100);
    expect(doc).toContain('width:600px;height:100px');
    expect(doc).toContain('background:transparent');
    expect(doc).toContain('<body><div>hi</div></body>');
  });

  it('keeps a full document and adds the base style to its head', () => {
    const doc = overlayDocument('<html><head><title>x</title></head><body>y</body></html>', 10, 20);
    expect(doc.indexOf('width:10px')).toBeLessThan(doc.indexOf('<title>'));
  });

  it('never runs scripts', () => {
    expect(stripScripts('a<script>alert(1)</script>b<SCRIPT src="x">')).toBe('ab');
    expect(overlayDocument('<script>x()</script><p>ok</p>', 1, 1)).not.toContain('script');
  });
});
