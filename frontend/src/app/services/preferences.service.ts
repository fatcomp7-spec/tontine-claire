import { Injectable, signal } from '@angular/core';

export type Theme = 'auto' | 'clair' | 'sombre';

/** Code de verrouillage : on ne garde que son empreinte salée, jamais le code. */
interface Verrou { sel: string; empreinte: string }

const lire = <T>(cle: string, defaut: T): T => {
  try { return (JSON.parse(localStorage.getItem(cle) ?? 'null') as T) ?? defaut; } catch { return defaut; }
};

async function empreinte(code: string, sel: string): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${sel}:${code}`));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Réglages propres à ce téléphone : affichage, verrouillage, voix. Rien n'est envoyé au serveur. */
@Injectable({ providedIn: 'root' })
export class PreferencesService {
  readonly theme = signal<Theme>(lire('tc:theme', 'auto'));
  readonly grosTexte = signal<boolean>(lire('tc:gros-texte', false));
  readonly voix = signal<boolean>(lire('tc:voix', true));
  readonly verrouActif = signal<boolean>(!!lire<Verrou | null>('tc:verrou', null));
  /** Déverrouillé pour la durée de l'onglet ouvert. */
  readonly verrouille = signal<boolean>(this.verrouActif() && sessionStorage.getItem('tc:deverrouille') !== 'oui');
  private sombreSysteme = matchMedia('(prefers-color-scheme: dark)');

  constructor() {
    this.appliquer();
    this.sombreSysteme.addEventListener('change', () => this.appliquer());
  }

  choisirTheme(t: Theme) { this.theme.set(t); localStorage.setItem('tc:theme', JSON.stringify(t)); this.appliquer(); }
  choisirGrosTexte(v: boolean) { this.grosTexte.set(v); localStorage.setItem('tc:gros-texte', JSON.stringify(v)); this.appliquer(); }
  choisirVoix(v: boolean) { this.voix.set(v); localStorage.setItem('tc:voix', JSON.stringify(v)); }

  private appliquer() {
    const sombre = this.theme() === 'sombre' || (this.theme() === 'auto' && this.sombreSysteme.matches);
    const html = document.documentElement;
    html.classList.toggle('theme-sombre', sombre);
    html.classList.toggle('gros-texte', this.grosTexte());
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', sombre ? '#121119' : '#262083');
  }

  async definirVerrou(code: string) {
    const sel = crypto.getRandomValues(new Uint32Array(2)).join('-');
    localStorage.setItem('tc:verrou', JSON.stringify({ sel, empreinte: await empreinte(code, sel) } satisfies Verrou));
    sessionStorage.setItem('tc:deverrouille', 'oui');
    this.verrouActif.set(true);
  }

  async retirerVerrou(code: string): Promise<boolean> {
    if (!(await this.codeJuste(code))) return false;
    localStorage.removeItem('tc:verrou');
    this.verrouActif.set(false);
    return true;
  }

  async deverrouiller(code: string): Promise<boolean> {
    const ok = await this.codeJuste(code);
    if (ok) { sessionStorage.setItem('tc:deverrouille', 'oui'); this.verrouille.set(false); }
    return ok;
  }

  private async codeJuste(code: string) {
    const v = lire<Verrou | null>('tc:verrou', null);
    return !!v && (await empreinte(code, v.sel)) === v.empreinte;
  }

  /** Lecture à voix haute (synthèse vocale du téléphone, en français). */
  peutParler() { return 'speechSynthesis' in window; }
  parler(texte: string) {
    if (!this.voix() || !this.peutParler()) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(texte);
    u.lang = 'fr-FR';
    u.rate = 0.9;
    const fr = speechSynthesis.getVoices().find((v) => v.lang.startsWith('fr'));
    if (fr) u.voice = fr;
    speechSynthesis.speak(u);
  }
}

/** « 15 000 F » se lit mal : on écrit « 15000 francs CFA » pour la synthèse vocale. */
export function montantParle(n: number): string { return `${Math.round(n)} francs CFA`; }
