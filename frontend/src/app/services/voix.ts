/** Lecture à voix haute (synthèse vocale du téléphone), pour les membres qui lisent peu. */
export const voixDisponible = () => typeof window !== 'undefined' && 'speechSynthesis' in window;

export function parler(texte: string) {
  if (!voixDisponible()) return;
  const s = window.speechSynthesis;
  s.cancel();
  // « F » se lit mal : on dit « francs ». Les numéros longs sont lus chiffre par chiffre par le moteur.
  const u = new SpeechSynthesisUtterance(texte.replace(/(\d)\s?F\b/g, '$1 francs').replace(/n°/gi, 'numéro '));
  u.lang = 'fr-FR';
  u.rate = 0.9;
  s.speak(u);
}

export const arreterDeParler = () => voixDisponible() && window.speechSynthesis.cancel();
