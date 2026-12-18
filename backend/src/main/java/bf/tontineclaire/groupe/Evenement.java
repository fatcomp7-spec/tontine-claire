package bf.tontineclaire.groupe;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.time.Instant;
import java.util.Map;

/** Un événement du journal, tel qu'échangé avec l'application. */
public record Evenement(
    @NotNull @Pattern(regexp = "^ev_[a-z0-9]{4,40}$") String id,
    @NotNull @Pattern(regexp = "groupe_cree|membre_ajoute|membre_modifie|membre_retire|tours_echanges|ordre_modifie|cotisation|cotisation_annulee|tour_verse|reglement_fixe|penalite_payee|pret_accorde|remboursement|caisse_mouvement|prix_fixe|collecte|collecte_annulee|paiement_producteur|avance_producteur|vente|objectif_fixe|campagne_ouverte|reunion|achat_parts|fonds_social|aide_sociale|amende|partage|controle_caisse") String type,
    @NotNull Instant date,
    @NotNull Map<String, Object> donnees,
    Long seq) {}
