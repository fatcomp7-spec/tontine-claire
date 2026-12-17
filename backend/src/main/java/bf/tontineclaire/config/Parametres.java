package bf.tontineclaire.config;

import java.util.Map;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;
import tools.jackson.databind.ObjectMapper;

/** Paramètres de la plateforme (commission par défaut, annonce, maintenance). */
@Service
public class Parametres {
    private final JdbcClient db;
    private final ObjectMapper json;

    public Parametres(JdbcClient db, ObjectMapper json) { this.db = db; this.json = json; }

    public <T> T lire(String cle, Class<T> type) {
        String v = db.sql("select valeur::text from parametres where cle = ?").param(cle).query(String.class).single();
        return json.readValue(v, type);
    }

    public void ecrire(String cle, Object valeur) {
        db.sql("insert into parametres (cle, valeur) values (?, ?::jsonb) on conflict (cle) do update set valeur = excluded.valeur, modifie_le = now()")
            .params(cle, json.writeValueAsString(valeur)).update();
    }

    public boolean maintenance() { return Boolean.TRUE.equals(lire("maintenance", Boolean.class)); }

    /** Informations publiques affichées dans l'application (bandeau). */
    @RestController
    public static class InfosPubliques {
        private final Parametres p;
        public InfosPubliques(Parametres p) { this.p = p; }

        @GetMapping("/api/public/infos")
        public Map<String, Object> infos() {
            return Map.of("annonce", p.lire("annonce", String.class), "maintenance", p.maintenance());
        }
    }
}
