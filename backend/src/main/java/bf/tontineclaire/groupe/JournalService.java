package bf.tontineclaire.groupe;

import java.security.MessageDigest;
import java.security.SecureRandom;
import java.nio.charset.StandardCharsets;
import java.sql.Timestamp;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import bf.tontineclaire.config.Parametres;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.ObjectMapper;

@Service
public class JournalService {
    private static final SecureRandom HASARD = new SecureRandom();
    private static final int TAILLE_MAX_DONNEES = 4000;

    private final JdbcClient db;
    private final ObjectMapper json;
    private final Parametres parametres;

    public JournalService(JdbcClient db, ObjectMapper json, Parametres parametres) {
        this.db = db; this.json = json; this.parametres = parametres;
    }

    public record Resume(String id, String nom, long nbEvenements, long dernierSeq) {}

    /** Commission : « aucune », « pourcentage » (valeur en %) ou « fixe » (valeur en F CFA, par tour ou par cotisation). */
    public record Commission(String mode, double valeur, String base) {
        public Commission {
            if (!Set.of("aucune", "pourcentage", "fixe").contains(mode)) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Type de commission inconnu.");
            if (!Set.of("tour", "cotisation").contains(base)) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Base de commission inconnue.");
            if (valeur < 0 || ("pourcentage".equals(mode) && valeur > 20))
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Commission invalide (0 à 20 %).");
            if ("aucune".equals(mode)) valeur = 0;
        }
    }

    /** Événement écrit par la plateforme (commission, changement de trésorier) : visible des membres. */
    public void ajouterEvenementSysteme(String groupeId, UUID auteur, String type, Map<String, Object> donnees) {
        byte[] b = new byte[8];
        HASARD.nextBytes(b);
        db.sql("insert into evenements (id, groupe_id, type, donnees, auteur, date_appareil) values (?, ?, ?, ?::jsonb, ?, now())")
            .params("ev_s" + HexFormat.of().formatHex(b), groupeId, type, json.writeValueAsString(donnees), auteur).update();
    }

    public List<Resume> groupesDe(UUID tresorier) {
        return db.sql("""
            select g.id, coalesce(c.donnees->>'nom', g.id) as nom, count(e.id) as nb_evenements, coalesce(max(e.seq), 0) as dernier_seq
            from groupes g
            left join evenements e on e.groupe_id = g.id
            left join evenements c on c.groupe_id = g.id and c.type = 'groupe_cree'
            where g.tresorier = ? group by g.id, c.donnees order by g.cree_le""")
            .param(tresorier).query(Resume.class).list();
    }

    /** Ajoute les événements absents ; ceux déjà reçus sont ignorés (renvoi après coupure réseau). */
    @Transactional
    public int ajouter(String groupeId, UUID auteur, List<Evenement> evenements) {
        if (parametres.maintenance())
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Maintenance en cours : vos saisies restent sur le téléphone et seront envoyées plus tard.");
        Optional<UUID> proprietaire = tresorier(groupeId);
        boolean nouveau = proprietaire.isEmpty();
        if (nouveau) {
            if (evenements.stream().noneMatch(e -> e.type().equals("groupe_cree")))
                throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Groupe inconnu.");
            db.sql("insert into groupes (id, tresorier, jeton_lecture) values (?, ?, ?)")
                .params(groupeId, auteur, nouveauJeton()).update();
        } else if (!proprietaire.get().equals(auteur)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Seul le trésorier peut écrire dans ce groupe.");
        } else if ("suspendu".equals(db.sql("select statut from groupes where id = ?").param(groupeId).query(String.class).single())) {
            throw new ResponseStatusException(HttpStatus.LOCKED, "Cette tontine est suspendue par l'administration. Contactez le support.");
        }
        int ajoutes = 0;
        for (Evenement e : evenements) {
            String donnees = json.writeValueAsString(e.donnees());
            if (donnees.length() > TAILLE_MAX_DONNEES)
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Événement trop volumineux : " + e.id());
            ajoutes += db.sql("""
                insert into evenements (id, groupe_id, type, donnees, auteur, date_appareil)
                values (?, ?, ?, ?::jsonb, ?, ?) on conflict (id) do nothing""")
                .params(e.id(), groupeId, e.type(), donnees, auteur, Timestamp.from(e.date())).update();
        }
        if (nouveau) {
            // La commission par défaut de la plateforme s'applique aux nouvelles tontines, et apparaît dans leur historique.
            var c = parametres.lire("commission_defaut", Commission.class);
            if (!"aucune".equals(c.mode()))
                ajouterEvenementSysteme(groupeId, auteur, "commission_fixee",
                    Map.of("mode", c.mode(), "valeur", c.valeur(), "base", c.base(), "par", "Plateforme", "motif", "Commission par défaut"));
        }
        return ajoutes;
    }

    public List<Evenement> lire(String groupeId, long apresSeq) {
        return db.sql("select id, type, date_appareil, donnees::text, seq from evenements where groupe_id = ? and seq > ? order by seq")
            .params(groupeId, apresSeq)
            .query((rs, i) -> new Evenement(rs.getString(1), rs.getString(2), rs.getTimestamp(3).toInstant(),
                json.readValue(rs.getString(4), new TypeReference<Map<String, Object>>() {}), rs.getLong(5)))
            .list();
    }

    public void verifierTresorier(String groupeId, UUID utilisateur) {
        var t = tresorier(groupeId).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Groupe inconnu."));
        if (!t.equals(utilisateur)) throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Ce groupe n'est pas le vôtre.");
    }

    public String jetonLecture(String groupeId) {
        return db.sql("select jeton_lecture from groupes where id = ?").param(groupeId).query(String.class).single();
    }

    /** Change le lien de consultation : l'ancien lien ne fonctionne plus. */
    public String renouvelerJeton(String groupeId) {
        String j = nouveauJeton();
        db.sql("update groupes set jeton_lecture = ? where id = ?").params(j, groupeId).update();
        return j;
    }

    public boolean jetonValide(String groupeId, String jeton) {
        if (jeton == null) return false;
        var attendu = db.sql("select jeton_lecture from groupes where id = ?").param(groupeId).query(String.class).optional();
        return attendu.isPresent() && MessageDigest.isEqual(
            attendu.get().getBytes(StandardCharsets.UTF_8), jeton.getBytes(StandardCharsets.UTF_8));
    }

    public Optional<UUID> tresorier(String groupeId) {
        return db.sql("select tresorier from groupes where id = ?").param(groupeId).query(UUID.class).optional();
    }

    private static String nouveauJeton() {
        byte[] b = new byte[12];
        HASARD.nextBytes(b);
        return HexFormat.of().formatHex(b);
    }
}
