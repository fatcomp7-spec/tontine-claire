package bf.tontineclaire.admin;

import bf.tontineclaire.auth.ProtectionConnexion;
import bf.tontineclaire.auth.Telephone;
import bf.tontineclaire.config.Parametres;
import bf.tontineclaire.groupe.JournalService;
import bf.tontineclaire.groupe.JournalService.Commission;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.*;
import java.util.function.Function;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.Authentication;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

/**
 * Espace d'administration de la plateforme.
 * Rôle « admin » (support) : consulter, débloquer, réinitialiser un code.
 * Rôle « super_admin » : tout, dont commissions, suspensions, rôles, paramètres.
 */
@RestController
@RequestMapping("/api/admin")
public class AdminController {
    private static final SecureRandom HASARD = new SecureRandom();

    private final JdbcClient db;
    private final Audit audit;
    private final JournalService journal;
    private final Parametres parametres;
    private final PasswordEncoder encodeur;
    private final ProtectionConnexion protection;
    private final tools.jackson.databind.ObjectMapper json;

    public AdminController(JdbcClient db, Audit audit, JournalService journal, Parametres parametres,
                           PasswordEncoder encodeur, ProtectionConnexion protection, tools.jackson.databind.ObjectMapper json) {
        this.db = db; this.audit = audit; this.journal = journal; this.parametres = parametres;
        this.encodeur = encodeur; this.protection = protection; this.json = json;
    }

    private static UUID moi(Authentication a) { return UUID.fromString(a.getName()); }
    private static void superAdmin(Authentication a) {
        if (a.getAuthorities().stream().noneMatch(g -> g.getAuthority().equals("ROLE_SUPER_ADMIN")))
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Réservé au super administrateur.");
    }
    private static Map<String, Object> m(Object... kv) {
        var r = new LinkedHashMap<String, Object>();
        for (int i = 0; i < kv.length; i += 2) r.put((String) kv[i], kv[i + 1]);
        return r;
    }
    /** Lignes SQL prêtes pour le JSON : colonnes jsonb décodées, dates en ISO, noms en camelCase. */
    private List<Map<String, Object>> liste(String sql, Object... params) {
        return db.sql(sql).params(params).query().listOfRows().stream().map(l -> {
            var r = new LinkedHashMap<String, Object>();
            l.forEach((k, v) -> {
                if (v instanceof org.postgresql.util.PGobject pg && pg.getValue() != null && pg.getType().startsWith("json"))
                    v = json.readValue(pg.getValue(), Object.class);
                else if (v instanceof java.sql.Timestamp ts) v = ts.toInstant();
                r.put(camel(k), v);
            });
            return (Map<String, Object>) r;
        }).toList();
    }
    private static String camel(String s) {
        var sb = new StringBuilder();
        boolean maj = false;
        for (char c : s.toCharArray()) { if (c == '_') maj = true; else { sb.append(maj ? Character.toUpperCase(c) : c); maj = false; } }
        return sb.toString();
    }
    private Map<String, Object> ligne(String sql, Object... params) {
        var l = liste(sql, params);
        if (l.isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Introuvable.");
        return l.get(0);
    }
    private void verifierGroupe(String id) {
        if (journal.tresorier(id).isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Tontine inconnue.");
    }

    // ───────────── Tableau de bord ─────────────

    /** Pesées non annulées, avec leur valeur arrondie au franc comme dans l'application. */
    private static final String PESEES_VALIDES = """
        (select c.groupe_id, round((c.donnees->>'poidsKg')::numeric * (c.donnees->>'prixKg')::numeric) as valeur
         from evenements c where c.type = 'collecte'
           and not exists (select 1 from evenements a where a.groupe_id = c.groupe_id and a.type = 'collecte_annulee'
                           and a.donnees->>'collecteId' = c.donnees->>'collecteId')) p""";

    /** F1-F6 : indicateurs globaux, montants, commissions, activité. Tontines et coopératives sont comptées à part. */
    @GetMapping("/tableau-de-bord")
    public Map<String, Object> tableauDeBord() {
        var r = new LinkedHashMap<String, Object>(ligne("""
            select (select count(*) from utilisateurs) as utilisateurs,
                   (select count(*) from utilisateurs where role = 'tresorier') as tresoriers,
                   (select count(*) from utilisateurs where statut = 'suspendu') as comptes_suspendus,
                   (select count(*) from utilisateurs where cree_le > now() - interval '30 days') as nouveaux_comptes_30j,
                   (select count(*) from tontines_vue where genre = 'tontine') as tontines,
                   (select count(*) from tontines_vue where genre = 'tontine' and derniere_activite > now() - interval '30 days') as tontines_actives,
                   (select count(*) from tontines_vue where genre = 'tontine' and statut = 'suspendu') as tontines_suspendues,
                   (select coalesce(sum(nb_membres), 0) from tontines_vue where genre = 'tontine') as membres,
                   (select count(*) from cotisations_valides) as cotisations,
                   (select coalesce(sum(montant), 0) from cotisations_valides) as total_cotise,
                   (select coalesce(sum(total_verse), 0) from tontines_vue) as total_verse,
                   (select coalesce(sum(total_commissions), 0) from tontines_vue) as total_commissions,
                   (select count(*) from evenements where type = 'cotisation_annulee') as annulations,
                   (select count(*) from tontines_vue where genre = 'cooperative') as cooperatives,
                   (select count(*) from tontines_vue where genre = 'cooperative' and derniere_activite > now() - interval '30 days') as cooperatives_actives,
                   (select count(*) from tontines_vue where genre = 'cooperative' and statut = 'suspendu') as cooperatives_suspendues,
                   (select coalesce(sum(nb_membres), 0) from tontines_vue where genre = 'cooperative') as producteurs,
                   (select coalesce(sum(kg_collectes), 0) from tontines_vue where genre = 'cooperative') as kg_collectes,
                   (select count(*) from pesees_valides) as pesees,
                   (select coalesce(sum(valeur), 0) from pesees_valides) as valeur_collectes,
                   (select coalesce(sum((donnees->>'montant')::numeric), 0) from evenements where type = 'paiement_producteur') as paye_producteurs"""
            .replace("pesees_valides", PESEES_VALIDES)));
        r.put("parMode", liste("select coalesce(mode, '?') as mode, count(*) as nb, sum(montant) as total from cotisations_valides group by mode order by total desc"));
        r.put("activite30j", liste("""
            select to_char(d, 'YYYY-MM-DD') as jour, count(v.id) as cotisations, coalesce(sum(v.montant), 0) as montant
            from generate_series(current_date - 29, current_date, interval '1 day') d
            left join cotisations_valides v on v.date_appareil::date = d::date
            group by d order by d"""));
        r.put("topTontines", liste("select id, nom, total_cotise, nb_membres from tontines_vue where genre = 'tontine' order by total_cotise desc limit 5"));
        r.put("topCooperatives", liste("select id, nom, kg_collectes, nb_membres from tontines_vue where genre = 'cooperative' order by kg_collectes desc limit 5"));
        return r;
    }

    // ───────────── Comptes ─────────────

    /** F7 : liste et recherche des comptes. */
    @GetMapping("/utilisateurs")
    public List<Map<String, Object>> utilisateurs(@RequestParam(defaultValue = "") String q, @RequestParam(defaultValue = "") String role,
                                                  @RequestParam(defaultValue = "") String statut) {
        return liste("""
            select u.id, u.nom, u.telephone, u.role, u.statut, u.cree_le, u.derniere_connexion, u.pin_temporaire,
                   (select count(*) from groupes g where g.tresorier = u.id) as nb_tontines
            from utilisateurs u
            where (? = '' or u.nom ilike '%' || ? || '%' or u.telephone like '%' || regexp_replace(?, '\\D', '', 'g') || '%')
              and (? = '' or u.role = ?) and (? = '' or u.statut = ?)
            order by u.cree_le desc limit 200""", q, q, q, role, role, statut, statut);
    }

    /** F8 : fiche d'un compte avec ses tontines. */
    @GetMapping("/utilisateurs/{id}")
    public Map<String, Object> utilisateur(@PathVariable UUID id) {
        var u = new LinkedHashMap<String, Object>(ligne(
            "select id, nom, telephone, role, statut, cree_le, derniere_connexion, pin_temporaire from utilisateurs where id = ?", id));
        u.put("bloque", protection.estBloque((String) u.get("telephone")));
        u.put("tontines", liste("select id, nom, statut, nb_membres, total_cotise, derniere_activite from tontines_vue where tresorier_id = ?", id));
        return u;
    }

    public record Motif(@Size(max = 200) String motif) {}

    /** F9 : suspendre un compte (effet immédiat, même sur un jeton déjà donné). */
    @PostMapping("/utilisateurs/{id}/suspendre")
    public Map<String, Object> suspendreCompte(Authentication a, @PathVariable UUID id, @RequestBody(required = false) Motif motif) {
        superAdmin(a);
        if (id.equals(moi(a))) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Vous ne pouvez pas suspendre votre propre compte.");
        db.sql("update utilisateurs set statut = 'suspendu' where id = ?").param(id).update();
        audit.noter(moi(a), "compte_suspendu", id.toString(), m("motif", motif == null ? "" : motif.motif()));
        return utilisateur(id);
    }

    /** F10 : réactiver un compte. */
    @PostMapping("/utilisateurs/{id}/reactiver")
    public Map<String, Object> reactiverCompte(Authentication a, @PathVariable UUID id) {
        superAdmin(a);
        db.sql("update utilisateurs set statut = 'actif' where id = ?").param(id).update();
        audit.noter(moi(a), "compte_reactive", id.toString(), Map.of());
        return utilisateur(id);
    }

    /** F11 : code oublié : donne un code temporaire à 6 chiffres, à changer à la prochaine connexion. */
    @PostMapping("/utilisateurs/{id}/reinitialiser-pin")
    public Map<String, Object> reinitialiserPin(Authentication a, @PathVariable UUID id) {
        String tel = (String) ligne("select telephone from utilisateurs where id = ?", id).get("telephone");
        String pin = String.format("%06d", HASARD.nextInt(1_000_000));
        // Les connexions en cours sont coupées : un code oublié peut aussi vouloir dire un compte piraté.
        db.sql("update utilisateurs set pin_hash = ?, pin_temporaire = true, jetons_valides_depuis = date_trunc('second', now()) where id = ?")
            .params(encodeur.encode(pin), id).update();
        // Les téléphones déjà vérifiés sont oubliés : la prochaine connexion redemandera un code SMS.
        db.sql("delete from appareils where utilisateur = ?").param(id).update();
        protection.succes(tel);
        audit.noter(moi(a), "pin_reinitialise", id.toString(), Map.of());
        return m("pinTemporaire", pin, "message", "Donnez ce code à la personne. Elle devra le changer à sa prochaine connexion.");
    }

    /** F12 : lever le blocage après trop d'essais. */
    @PostMapping("/utilisateurs/{id}/debloquer")
    public Map<String, Object> debloquer(Authentication a, @PathVariable UUID id) {
        protection.succes((String) ligne("select telephone from utilisateurs where id = ?", id).get("telephone"));
        audit.noter(moi(a), "compte_debloque", id.toString(), Map.of());
        return utilisateur(id);
    }

    public record NouveauRole(@NotBlank String role) {}

    /** F13 : nommer ou retirer un administrateur. */
    @PostMapping("/utilisateurs/{id}/role")
    public Map<String, Object> changerRole(Authentication a, @PathVariable UUID id, @Valid @RequestBody NouveauRole r) {
        superAdmin(a);
        if (!Set.of("tresorier", "admin", "super_admin").contains(r.role())) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Rôle inconnu.");
        if (id.equals(moi(a)) && !"super_admin".equals(r.role()))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Vous ne pouvez pas retirer votre propre rôle.");
        db.sql("update utilisateurs set role = ? where id = ?").params(r.role(), id).update();
        audit.noter(moi(a), "role_change", id.toString(), Map.of("role", r.role()));
        return utilisateur(id);
    }

    /** F14 : export CSV des comptes. */
    @GetMapping("/export/utilisateurs.csv")
    public ResponseEntity<String> exportUtilisateurs() {
        return csv("utilisateurs.csv", liste("""
            select u.nom, u.telephone, u.role, u.statut, u.cree_le, u.derniere_connexion,
                   (select count(*) from groupes g where g.tresorier = u.id) as nb_tontines
            from utilisateurs u order by u.cree_le"""));
    }

    // ───────────── Tontines ─────────────

    /** F15 : liste, recherche et filtres (statut, activité). */
    @GetMapping("/tontines")
    public List<Map<String, Object>> tontines(@RequestParam(defaultValue = "") String q, @RequestParam(defaultValue = "") String statut,
                                              @RequestParam(defaultValue = "") String activite) {
        return liste("""
            select id, nom, genre, kg_collectes, statut, montant, frequence, tresorier_nom, tresorier_telephone, nb_membres, total_cotise,
                   total_commissions, commission, derniere_activite, cree_le
            from tontines_vue
            where (? = '' or nom ilike '%' || ? || '%' or tresorier_nom ilike '%' || ? || '%' or tresorier_telephone like '%' || ? || '%')
              and (? = '' or statut = ?)
              and (? = '' or (? = 'active' and derniere_activite > now() - interval '30 days')
                          or (? = 'inactive' and (derniere_activite is null or derniere_activite <= now() - interval '30 days')))
            order by derniere_activite desc nulls last limit 300""", q, q, q, q, statut, statut, activite, activite, activite);
    }

    /** F16 : détail d'une tontine, avec tout son journal (l'écran recalcule soldes, tours et retards). */
    @GetMapping("/tontines/{id}")
    public Map<String, Object> tontine(@PathVariable String id) {
        var t = new LinkedHashMap<String, Object>(ligne("select * from tontines_vue where id = ?", id));
        t.put("journal", journal.lire(id, 0));
        return t;
    }

    /** F17 : suspendre une tontine (le trésorier ne peut plus rien enregistrer ; les membres voient toujours les comptes). */
    @PostMapping("/tontines/{id}/suspendre")
    public Map<String, Object> suspendreTontine(Authentication a, @PathVariable String id, @RequestBody(required = false) Motif motif) {
        superAdmin(a); verifierGroupe(id);
        String texte = motif == null || motif.motif() == null ? "" : motif.motif();
        db.sql("update groupes set statut = 'suspendu', motif_suspension = ? where id = ?").params(texte, id).update();
        audit.noter(moi(a), "tontine_suspendue", id, m("motif", texte));
        return tontine(id);
    }

    /** F18 : réactiver une tontine. */
    @PostMapping("/tontines/{id}/reactiver")
    public Map<String, Object> reactiverTontine(Authentication a, @PathVariable String id) {
        superAdmin(a); verifierGroupe(id);
        db.sql("update groupes set statut = 'actif', motif_suspension = null where id = ?").param(id).update();
        audit.noter(moi(a), "tontine_reactivee", id, Map.of());
        return tontine(id);
    }

    public record Transfert(@NotBlank String telephone) {}

    /** F19 : changer de trésorier (ex. le trésorier quitte le groupe). Visible des membres dans l'historique. */
    @PostMapping("/tontines/{id}/transferer")
    @Transactional
    public Map<String, Object> transferer(Authentication a, @PathVariable String id, @Valid @RequestBody Transfert t) {
        superAdmin(a); verifierGroupe(id);
        String tel = Telephone.normaliser(t.telephone());
        record Cible(UUID id, String nom) {}
        var cible = db.sql("select id, nom from utilisateurs where telephone = ? and statut = 'actif'").param(tel).query(Cible.class).optional()
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Aucun compte actif avec ce numéro. La personne doit d'abord créer son compte."));
        db.sql("update groupes set tresorier = ? where id = ?").params(cible.id(), id).update();
        journal.ajouterEvenementSysteme(id, moi(a), "tresorier_change", m("nom", cible.nom(), "par", "Administration"));
        audit.noter(moi(a), "tontine_transferee", id, m("vers", cible.id().toString()));
        return tontine(id);
    }

    /** F20 : remplacer le lien de consultation (s'il a fuité). */
    @PostMapping("/tontines/{id}/renouveler-lien")
    public Map<String, Object> renouvelerLien(Authentication a, @PathVariable String id) {
        superAdmin(a); verifierGroupe(id);
        journal.renouvelerJeton(id);
        audit.noter(moi(a), "lien_renouvele", id, Map.of());
        return m("message", "Nouveau lien créé. Le trésorier doit le partager à nouveau.");
    }

    /** F21 : export du journal complet d'une tontine (JSON), pour archive ou contrôle. */
    @GetMapping("/tontines/{id}/export.json")
    public ResponseEntity<Map<String, Object>> exportTontine(Authentication a, @PathVariable String id) {
        var t = tontine(id);
        audit.noter(moi(a), "tontine_exportee", id, Map.of());
        return ResponseEntity.ok().header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + id + ".json\"").body(t);
    }

    /** F22 : export CSV de toutes les tontines. */
    @GetMapping("/export/tontines.csv")
    public ResponseEntity<String> exportTontines() {
        return csv("tontines.csv", liste("""
            select id, nom, statut, montant, frequence, tresorier_nom, tresorier_telephone, nb_membres, nb_cotisations,
                   total_cotise, total_verse, total_commissions, nb_annulations, cree_le, derniere_activite from tontines_vue order by cree_le"""));
    }

    // ───────────── Commissions ─────────────

    /** F23 : lire la commission par défaut. */
    @GetMapping("/commissions/defaut")
    public Commission commissionDefaut() { return parametres.lire("commission_defaut", Commission.class); }

    /** F24 : fixer la commission par défaut des nouvelles tontines. */
    @PutMapping("/commissions/defaut")
    public Commission fixerCommissionDefaut(Authentication a, @RequestBody Commission c) {
        superAdmin(a);
        parametres.ecrire("commission_defaut", c);
        audit.noter(moi(a), "commission_defaut", null, m("mode", c.mode(), "valeur", c.valeur(), "base", c.base()));
        return c;
    }

    public record CommissionTontine(String mode, double valeur, String base, @Size(max = 200) String motif) {}

    /** F25-F26 : fixer ou supprimer la commission d'une tontine. Inscrit dans son historique, visible des membres. */
    @PutMapping("/tontines/{id}/commission")
    public Map<String, Object> fixerCommission(Authentication a, @PathVariable String id, @RequestBody CommissionTontine c) {
        superAdmin(a); verifierGroupe(id);
        var valide = new Commission(c.mode(), c.valeur(), c.base());
        journal.ajouterEvenementSysteme(id, moi(a), "commission_fixee", m("mode", valide.mode(), "valeur", valide.valeur(),
            "base", valide.base(), "par", "Plateforme", "motif", c.motif() == null ? "" : c.motif()));
        audit.noter(moi(a), "commission_tontine", id, m("mode", valide.mode(), "valeur", valide.valeur(), "base", valide.base()));
        return tontine(id);
    }

    /** F27 : appliquer la commission par défaut à toutes les tontines qui n'en ont pas encore. */
    @PostMapping("/commissions/appliquer-defaut")
    @Transactional
    public Map<String, Object> appliquerDefaut(Authentication a) {
        superAdmin(a);
        var c = commissionDefaut();
        if ("aucune".equals(c.mode())) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "La commission par défaut est « aucune ».");
        var ids = db.sql("select id from tontines_vue where commission is null and statut = 'actif'").query(String.class).list();
        for (String id : ids)
            journal.ajouterEvenementSysteme(id, moi(a), "commission_fixee", m("mode", c.mode(), "valeur", c.valeur(), "base", c.base(),
                "par", "Plateforme", "motif", "Commission par défaut"));
        audit.noter(moi(a), "commission_masse", null, m("nb", ids.size()));
        return m("tontines", ids.size());
    }

    /** F28 : rapport des commissions par tontine (sur les tours déjà versés). */
    @GetMapping("/commissions/rapport")
    public Map<String, Object> rapportCommissions() {
        return m("total", ligne("select coalesce(sum(total_commissions), 0) as total from tontines_vue").get("total"),
            "parTontine", liste("""
                select id, nom, tresorier_nom, commission, nb_tours_verses, total_verse, total_commissions
                from tontines_vue order by total_commissions desc, nom"""),
            "parMois", liste("""
                select to_char(date_trunc('month', date_appareil), 'YYYY-MM') as mois, count(*) as tours,
                       coalesce(sum((donnees->>'commission')::numeric), 0) as commissions
                from evenements where type = 'tour_verse' group by 1 order by 1 desc limit 12"""));
    }

    /** F29 : export CSV des commissions. */
    @GetMapping("/export/commissions.csv")
    public ResponseEntity<String> exportCommissions() {
        return csv("commissions.csv", liste("""
            select nom, tresorier_nom, tresorier_telephone, commission->>'mode' as mode, commission->>'valeur' as valeur,
                   commission->>'base' as base, nb_tours_verses, total_verse, total_commissions from tontines_vue order by nom"""));
    }

    // ───────────── Supervision ─────────────

    /** F30 : journal d'audit des actions d'administration. */
    @GetMapping("/audit")
    public List<Map<String, Object>> audit(@RequestParam(defaultValue = "") String action) {
        return liste("""
            select a.id, a.quand, a.action, a.cible, a.details, u.nom as admin_nom
            from audit_admin a join utilisateurs u on u.id = a.admin
            where (? = '' or a.action = ?) order by a.id desc limit 300""", action, action);
    }

    /** F31 : contrôles automatiques (risques de fraude ou d'erreur). */
    @GetMapping("/anomalies")
    public Map<String, Object> anomalies() {
        return m(
            "referencesEnDouble", liste("""
                select ref, count(*) as nb, string_agg(distinct t.nom, ', ') as tontines
                from cotisations_valides v join tontines_vue t on t.id = v.groupe_id
                where ref is not null group by ref having count(*) > 1 order by nb desc limit 50"""),
            "beaucoupAnnulations", liste("""
                select id, nom, tresorier_nom, nb_annulations, nb_cotisations from tontines_vue
                where nb_annulations >= 3 and nb_annulations * 5 > nb_cotisations order by nb_annulations desc"""),
            "inactives60j", liste("""
                select id, nom, tresorier_nom, tresorier_telephone, derniere_activite from tontines_vue
                where statut = 'actif' and (derniere_activite is null or derniere_activite < now() - interval '60 days')
                order by derniere_activite nulls first limit 100"""),
            "tresoriersSuspendus", liste("""
                select t.id, t.nom, t.tresorier_nom from tontines_vue t join utilisateurs u on u.id = t.tresorier_id
                where u.statut = 'suspendu' and t.statut = 'actif'"""),
            "manquesCaisse", liste("""
                select distinct on (e.groupe_id) t.id, t.nom, t.tresorier_nom, e.recu_le as quand,
                       (e.donnees->>'compte')::numeric as compte, (e.donnees->>'attendu')::numeric as attendu
                from evenements e join tontines_vue t on t.id = e.groupe_id
                where e.type = 'controle_caisse'
                order by e.groupe_id, e.seq desc""").stream()
                .filter(r -> ((Number) r.get("compte")).doubleValue() < ((Number) r.get("attendu")).doubleValue()).toList());
    }

    /** F32-F33 : paramètres (annonce affichée aux utilisateurs, mode maintenance). */
    @GetMapping("/parametres")
    public Map<String, Object> parametres() {
        return m("annonce", parametres.lire("annonce", String.class), "maintenance", parametres.maintenance(),
            "commissionDefaut", commissionDefaut());
    }

    public record NouveauxParametres(@Size(max = 300) String annonce, Boolean maintenance) {}

    @PutMapping("/parametres")
    public Map<String, Object> modifierParametres(Authentication a, @Valid @RequestBody NouveauxParametres p) {
        superAdmin(a);
        if (p.annonce() != null) parametres.ecrire("annonce", p.annonce().trim());
        if (p.maintenance() != null) parametres.ecrire("maintenance", p.maintenance());
        audit.noter(moi(a), "parametres", null, m("annonce", p.annonce(), "maintenance", p.maintenance()));
        return parametres();
    }

    /** F34 : état du système. */
    @GetMapping("/sante")
    public Map<String, Object> sante() {
        var r = new LinkedHashMap<String, Object>(ligne("""
            select now() as heure_base, pg_size_pretty(pg_database_size(current_database())) as taille_base,
                   (select count(*) from evenements) as evenements, (select count(*) from audit_admin) as actions_admin,
                   (select max(recu_le) from evenements) as dernier_evenement"""));
        r.put("heureServeur", Instant.now());
        r.put("version", Optional.ofNullable(getClass().getPackage().getImplementationVersion()).orElse("dev"));
        r.put("memoireMo", Runtime.getRuntime().totalMemory() / 1_048_576);
        return r;
    }

    // ───────────── Outils ─────────────

    private ResponseEntity<String> csv(String nom, List<Map<String, Object>> lignes) {
        var sb = new StringBuilder("\uFEFF"); // BOM : Excel ouvre correctement les accents
        if (!lignes.isEmpty()) {
            sb.append(String.join(";", lignes.get(0).keySet())).append("\n");
            Function<Object, String> cellule = v -> {
                String s = v == null ? "" : v.toString();
                if (s.matches("^[=+\\-@].*")) s = "'" + s; // évite l'exécution de formules dans Excel
                return s.contains(";") || s.contains("\"") || s.contains("\n") ? "\"" + s.replace("\"", "\"\"") + "\"" : s;
            };
            for (var l : lignes) sb.append(String.join(";", l.values().stream().map(cellule).toList())).append("\n");
        }
        return ResponseEntity.ok().header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + nom + "\"")
            .contentType(new MediaType("text", "csv", java.nio.charset.StandardCharsets.UTF_8)).body(sb.toString());
    }
}
