import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

/** Guide pas à pas, en phrases courtes, pour les trésoriers qui découvrent l'application. */
@Component({
  selector: 'app-aide',
  imports: [RouterLink],
  template: `
    <a class="retour" routerLink="/">← Retour</a>
    <h1>Aide pas à pas</h1>
    <p>Touchez une question pour voir la réponse.</p>

    <details class="carte" open>
      <summary>1. Commencer une tontine</summary>
      <ol class="etapes">
        <li>Créez votre compte : votre nom, votre numéro, un code secret. Un code arrive par SMS : tapez-le.</li>
        <li>Touchez <strong>« Nouvelle tontine ou coopérative »</strong>. Donnez le nom, le montant et la date du premier tour.</li>
        <li>Ajoutez les membres. L'ordre d'ajout donne l'ordre des tours. Vous pouvez aussi <strong>tirer l'ordre au sort</strong> dans « Tours ».</li>
      </ol>
    </details>

    <details class="carte">
      <summary>2. Enregistrer une cotisation</summary>
      <ol class="etapes">
        <li>Ouvrez le groupe, touchez <strong>« Enregistrer une cotisation »</strong>.</li>
        <li>Choisissez la personne qui a payé : celles qui doivent encore payer sont en haut.</li>
        <li>Orange Money ou Moov Money : recopiez la référence du SMS reçu. Elle ne peut servir qu'une fois.</li>
        <li>Envoyez le reçu par SMS ou WhatsApp. Un membre peut payer plusieurs tours d'avance d'un coup.</li>
      </ol>
    </details>

    <details class="carte">
      <summary>3. Verser le tour au bénéficiaire</summary>
      <ol class="etapes">
        <li>Ouvrez <strong>« Tours »</strong>, touchez « Marquer comme versé ».</li>
        <li>Choisissez comment l'argent a été remis. L'attestation de versement peut être envoyée ou imprimée.</li>
      </ol>
    </details>

    <details class="carte">
      <summary>4. Corriger une erreur</summary>
      <p>Rien ne s'efface : c'est ce qui rend les comptes clairs pour tout le monde. Une cotisation se corrige par une
        <strong>annulation avec motif</strong> dans l'historique ; l'annulation reste visible. Le nom ou le numéro d'un membre se corrige depuis sa fiche.</p>
    </details>

    <details class="carte">
      <summary>5. Montrer les comptes aux membres</summary>
      <p>Sur la page du groupe, touchez <strong>« Partager le lien de consultation »</strong>. Chaque membre voit les comptes sur son
        téléphone, sans pouvoir rien modifier. Si le lien a trop circulé, créez-en un nouveau : l'ancien ne marche plus.</p>
    </details>

    <details class="carte">
      <summary>6. Sans réseau</summary>
      <p>Tout marche sans réseau. Les saisies restent sur le téléphone (⏳ en haut de l'écran) et partent toutes seules quand le réseau revient.</p>
    </details>

    <details class="carte">
      <summary>7. Coopérative agricole</summary>
      <ol class="etapes">
        <li>Ajoutez les producteurs avec leur village, puis fixez les prix au kg.</li>
        <li>À chaque pesée, le prix est proposé : envoyez le bon de pesée au producteur.</li>
        <li>Payez les producteurs depuis leur fiche. Les avances (engrais, semences) sont déduites de ce qui leur est dû.</li>
        <li>« Stock et ventes » : enregistrez les ventes à l'acheteur, la marge est calculée.</li>
      </ol>
    </details>

    <details class="carte">
      <summary>8. Téléphone perdu ou volé</summary>
      <p>Depuis un autre téléphone, connectez-vous (un code SMS vous sera envoyé), puis dans <a routerLink="/reglages">Réglages</a>
        touchez <strong>« Déconnecter tous les autres téléphones »</strong>. Vos groupes sont sauvegardés en ligne : rien n'est perdu.</p>
    </details>

    <details class="carte">
      <summary>9. Confort</summary>
      <p>Dans <a routerLink="/reglages">Réglages</a> : mode sombre, gros texte, lecture des montants à voix haute (🔊), code pour verrouiller l'application.</p>
    </details>
  `,
})
export class Aide {}
