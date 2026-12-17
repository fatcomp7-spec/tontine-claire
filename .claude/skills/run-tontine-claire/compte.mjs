// Account helpers shared by the drivers. The API runs with SMS_MODE=test (the default): no SMS is sent,
// the code is written to the API log as « [SMS test] à +226XXXXXXXX : ... votre code est 123456 ... ».
// The drivers read it from logs/backend.log, so start the API with its output redirected there (see SKILL.md).
import { readFileSync, existsSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ici = dirname(fileURLToPath(import.meta.url));
const journal = process.env.BACKEND_LOG ?? resolve(ici, 'logs/backend.log');

/** Last SMS code already logged for this number (8 local digits), or null. */
export function dernierCodeSms(tel) {
  if (!existsSync(journal)) return null;
  const motif = new RegExp(`\\[SMS test\\] .{1,4}\\+226${tel} : .*?code est (\\d{6})`, 'g');
  return [...readFileSync(journal, 'utf8').matchAll(motif)].map((m) => m[1]).at(-1) ?? null;
}

/** Waits up to 10 s for a code different from `ancien` to appear in the API log. */
export async function lireCodeSms(tel, ancien = null) {
  for (let i = 0; i < 50; i++) {
    const dernier = dernierCodeSms(tel);
    if (dernier && dernier !== ancien) return dernier;
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`no SMS code for ${tel} in ${journal} (is the API output redirected there?)`);
}

const derniersCodes = new Map();
const codeSuivant = async (tel) => {
  const c = await lireCodeSms(tel, derniersCodes.get(tel));
  derniersCodes.set(tel, c);
  return c;
};

/** Creates an account from the home page: name + phone + PIN, then the SMS code.
 *  Returns false (staying on the account page) if the number already has an account. */
export async function creerCompte(page, { nom, tel, pin }) {
  await page.getByRole('link', { name: /Se connecter \/ créer un compte/ }).click();
  await page.getByRole('heading', { name: 'Créer un compte' }).waitFor();
  await page.fill('#nom', nom);
  await page.fill('#tel', tel);
  await page.fill('#pin', pin);
  derniersCodes.set(tel, dernierCodeSms(tel));
  await page.getByRole('button', { name: 'Recevoir le code SMS' }).click();
  const etape = await Promise.race([
    page.locator('#otp').waitFor({ timeout: 20000 }).then(() => 'otp', () => null),
    page.getByText(/déjà un compte\. Connectez-vous/).waitFor({ timeout: 20000 }).then(() => 'existe', () => null),
  ]);
  if (!etape) throw new Error('account page: neither the SMS code field nor « déjà un compte » appeared');
  if (etape === 'existe') return false;
  await page.fill('#otp', await codeSuivant(tel));
  await page.getByRole('button', { name: 'Valider le code' }).click();
  await page.getByText('Connecté :').waitFor({ timeout: 20000 });
  return true;
}

/** Logs in from the account page (already open, « Se connecter » mode); enters the SMS code if the server asks for one. */
export async function connecter(page, { tel, pin }) {
  derniersCodes.set(tel, dernierCodeSms(tel));
  await page.fill('#tel', tel);
  await page.fill('#pin', pin);
  await page.getByRole('button', { name: 'Me connecter' }).click();
  const etape = await Promise.race([
    page.getByText('Connecté :').waitFor({ timeout: 20000 }).then(() => 'ok', () => null),
    page.locator('#otp').waitFor({ timeout: 20000 }).then(() => 'otp', () => null),
  ]);
  if (!etape) throw new Error('login: neither « Connecté » nor the SMS code field appeared');
  if (etape === 'otp') {
    await page.fill('#otp', await codeSuivant(tel));
    await page.getByRole('button', { name: 'Valider le code' }).click();
    await page.getByText('Connecté :').waitFor({ timeout: 20000 });
  }
  return etape;
}

/** Device token kept between runs (logs/ is git-ignored), so a reused account is not asked for an SMS each run. */
const fichierAppareil = (tel) => resolve(ici, `logs/appareil-${tel}.json`);
export async function reprendreAppareil(contexte, tel) {
  if (!existsSync(fichierAppareil(tel))) return;
  const jeton = readFileSync(fichierAppareil(tel), 'utf8');
  await contexte.addInitScript((j) => { if (!localStorage.getItem('tc:appareil')) localStorage.setItem('tc:appareil', j); }, jeton);
}
export async function garderAppareil(page, tel) {
  const jeton = await page.evaluate(() => localStorage.getItem('tc:appareil'));
  if (!jeton) return;
  mkdirSync(dirname(fichierAppareil(tel)), { recursive: true });
  writeFileSync(fichierAppareil(tel), jeton);
}
