// Runs the pure domain tests (frontend/src/app/domaine/*.spec.ts) without Vite/Vitest.
// Why: on this Windows PC, Application Control blocks Vite's native rolldown binding, so `ng test` cannot start.
// esbuild (also used by `ng build`, and allowed) bundles each spec with `vitest` replaced by the tiny shim below.
// Usage (from the skill dir): node domaine-tests.mjs        -> prints each test, exit 1 on any failure.
import { createRequire } from 'node:module';
import { readdirSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';

const ici = dirname(fileURLToPath(import.meta.url));
const front = resolve(ici, '../../../frontend');
const esbuild = createRequire(resolve(front, 'package.json'))('esbuild');
const dossier = resolve(front, 'src/app/domaine');
const sortie = resolve(ici, 'logs/domaine-tests');
mkdirSync(sortie, { recursive: true });

// Minimal vitest: describe / it / expect with the matchers the domain specs use.
const tests = [];
let prefixe = [];
globalThis.__vitest = {
  describe(nom, f) { prefixe.push(nom); f(); prefixe.pop(); },
  it(nom, f) { tests.push({ nom: [...prefixe, nom].join(' > '), f }); },
  expect(reel) {
    const verif = (ok, msg) => { if (!ok) throw new Error(msg); };
    const v = (x) => JSON.stringify(x);
    const contient = (a, b) => (typeof a === 'string' ? a.includes(b) : a.some((x) => isDeepStrictEqual(x, b)));
    const partiel = (a, b) => typeof b !== 'object' || b === null ? isDeepStrictEqual(a, b)
      : Object.keys(b).every((k) => a != null && partiel(a[k], b[k]));
    const m = (neg) => ({
      toBe: (x) => verif(Object.is(reel, x) !== neg, `expected ${v(reel)} ${neg ? 'not ' : ''}to be ${v(x)}`),
      toEqual: (x) => verif(isDeepStrictEqual(JSON.parse(v(reel) ?? 'null'), JSON.parse(v(x) ?? 'null')) !== neg, `expected ${v(reel)} ${neg ? 'not ' : ''}to equal ${v(x)}`),
      toContain: (x) => verif(contient(reel, x) !== neg, `expected ${v(reel)} ${neg ? 'not ' : ''}to contain ${v(x)}`),
      toMatch: (x) => verif(new RegExp(x).test(reel) !== neg, `expected ${v(reel)} to match ${x}`),
      toMatchObject: (x) => verif(partiel(reel, x) !== neg, `expected ${v(reel)} to match ${v(x)}`),
      toBeNull: () => verif((reel === null) !== neg, `expected ${v(reel)} to be null`),
      toBeLessThan: (x) => verif((reel < x) !== neg, `expected ${reel} < ${x}`),
      toBeGreaterThan: (x) => verif((reel > x) !== neg, `expected ${reel} > ${x}`),
      toBeTruthy: () => verif(!!reel !== neg, `expected ${v(reel)} to be truthy`),
    });
    return Object.assign(m(false), { not: m(true) });
  },
};
const shim = resolve(sortie, 'vitest-shim.mjs');
writeFileSync(shim, 'export const { describe, it, expect } = globalThis.__vitest;\n');

for (const f of readdirSync(dossier).filter((x) => x.endsWith('.spec.ts'))) {
  const out = resolve(sortie, f.replace(/\.ts$/, '.mjs'));
  await esbuild.build({ entryPoints: [resolve(dossier, f)], bundle: true, format: 'esm', platform: 'node', outfile: out,
    alias: { vitest: shim }, logLevel: 'error' });
  await import(pathToFileURL(out).href + '?' + Date.now());
}

let echecs = 0;
for (const t of tests) {
  try { await t.f(); console.log('ok  ', t.nom); }
  catch (e) { echecs++; console.log('FAIL', t.nom, '\n     ', e.message); }
}
console.log(`\n${tests.length - echecs}/${tests.length} tests passent`);
process.exit(echecs ? 1 : 0);
