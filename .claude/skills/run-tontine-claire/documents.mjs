// Smoke driver for lot B (statistics and documents): group stats + chart + ranking, CSV export, payout certificate,
// yearly statement, cycle report, new cycle with the same members, summary of all groups on the home page.
// Usage: node documents.mjs [baseUrl] [outDir]   (defaults: http://localhost:4200, ./shots) -> screenshots d01…d07
import { chromium } from 'playwright';
import { mkdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { creerCompte } from './compte.mjs';

// Trailing slashes removed: « …:8080/ » would give « //#/… » URLs, which Spring rejects with a 400.
const base = (process.argv[2] ?? 'http://localhost:4200').replace(/\/+$/, '');
const out = resolve(process.argv[3] ?? 'shots');
mkdirSync(out, { recursive: true });
const tel = '5' + String(Date.now()).slice(-7);
const nomTontine = 'Tontine docs ' + tel;
const ilYa = (j) => new Date(Date.now() - j * 864e5).toISOString().slice(0, 10);

const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true })).newPage();
const erreurs = [];
page.on('console', (m) => m.type() === 'error' && erreurs.push(m.text()));
page.on('pageerror', (e) => erreurs.push(e.message));
page.on('dialog', (d) => d.accept());
const shot = async (nom) => { const f = `${out}/${nom}.png`; await page.screenshot({ path: f, fullPage: true }); console.log('screenshot', f); };
const verifier = (ok, msg) => { if (!ok) throw new Error(msg); };
const cotiser = async (gid, tour, nom) => {
  await page.goto(`${base}/#/g/${gid}/cotiser`);
  await page.selectOption('#tour', { index: tour - 1 });
  await page.getByLabel(nom).check();
  await page.getByRole('button', { name: /Enregistrer/ }).click();
  await page.getByRole('heading', { name: /Cotisation enregistrée/ }).waitFor();
};

try {
  await page.goto(base);
  await creerCompte(page, { nom: 'Trésorier Docs', tel, pin: '2468' });
  // Weekly tontine started 20 days ago: the 3 tours are all past.
  await page.getByRole('link', { name: /Nouvelle tontine/ }).click();
  await page.fill('#nom', nomTontine);
  await page.fill('#montant', '2000');
  await page.getByLabel('Chaque semaine').check();
  await page.fill('#debut', ilYa(20));
  await page.getByRole('button', { name: 'Créer la tontine' }).click();
  await page.waitForURL(/\/g\/[^/]+\/membres$/);
  const gid = page.url().split('/g/')[1].split('/')[0];
  for (const [nom, t] of [['Awa', '70112233'], ['Issa', '76445566'], ['Mariam', '']]) {
    await page.fill('#nom', nom); await page.fill('#tel', t);
    await page.getByRole('button', { name: /Ajouter/ }).click();
    await page.getByRole('link', { name: new RegExp(nom) }).waitFor();
  }
  for (const nom of ['Awa', 'Issa', 'Mariam']) await cotiser(gid, 1, nom);
  await cotiser(gid, 2, 'Awa');
  await page.goto(`${base}/#/g/${gid}/tours`);
  await page.getByRole('button', { name: /Marquer comme versé à Awa/ }).click();
  await page.getByRole('button', { name: /Confirmer le versement/ }).click();
  await page.getByRole('link', { name: /Attestation de versement/ }).click();
  await page.getByRole('heading', { name: 'Attestation de versement' }).waitFor();
  await page.getByText('6 000 F', { exact: true }).waitFor();
  await shot('d01-attestation');

  await page.goto(`${base}/#/g/${gid}`);
  await page.getByRole('link', { name: /Statistiques/ }).click();
  await page.getByRole('heading', { name: 'Statistiques' }).waitFor();
  await page.getByText('8 000 F').first().waitFor(); // total collected
  verifier(await page.locator('.graphique rect').count() === 6, 'chart should have 3 bars + 3 backgrounds');
  await shot('d02-stats');
  const [csv] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /Exporter pour Excel/ }).click()]);
  const contenu = readFileSync(await csv.path(), 'utf8');
  verifier(contenu.includes('Cotisation;Awa;1;2000') && contenu.includes('Tour versé;Awa;1;6000'), 'CSV content:\n' + contenu);

  await page.goto(`${base}/#/g/${gid}/membres`);
  await page.getByRole('link', { name: /Awa/ }).click();
  await page.getByRole('link', { name: /Relevé de l'année/ }).click();
  await page.getByRole('heading', { name: /Relevé \d{4} · Awa/ }).waitFor();
  await shot('d03-releve-annuel');

  await page.goto(`${base}/#/g/${gid}`);
  await page.getByRole('link', { name: /Bilan du cycle/ }).click();
  await page.getByText(/Cycle en cours/).waitFor();
  await shot('d04-bilan');
  await page.getByRole('button', { name: /Le lancer quand même/ }).click();
  await page.getByRole('button', { name: /Lancer le cycle suivant/ }).click();
  await page.getByRole('heading', { name: `${nomTontine} (cycle 2)` }).waitFor();
  await shot('d05-cycle-2');
  await page.goto(`${base}/#/g/${page.url().split('/g/')[1].split('/')[0]}/membres`);
  await page.getByRole('heading', { name: 'Membres (3)' }).waitFor();

  await page.goto(base);
  await page.getByLabel('Résumé de tous mes groupes').waitFor();
  await shot('d06-accueil-resume');

  if (erreurs.length) console.log('console errors:\n  ' + erreurs.join('\n  '));
  console.log('OK');
} catch (e) {
  await shot('zz-echec').catch(() => {});
  console.error('FAIL', e.message);
  if (erreurs.length) console.error('console errors:\n  ' + erreurs.join('\n  '));
  process.exitCode = 1;
} finally {
  await browser.close();
}
