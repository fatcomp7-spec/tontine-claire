package bf.tontineclaire.admin;

import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import tools.jackson.databind.ObjectMapper;

/** Trace de chaque action d'administration. Le journal d'audit ne peut être ni modifié ni effacé. */
@Service
public class Audit {
    private final JdbcClient db;
    private final ObjectMapper json;
    public Audit(JdbcClient db, ObjectMapper json) { this.db = db; this.json = json; }

    public void noter(UUID admin, String action, String cible, Map<String, ?> details) {
        db.sql("insert into audit_admin (admin, action, cible, details) values (?, ?, ?, ?::jsonb)")
            .params(admin, action, cible, json.writeValueAsString(details)).update();
    }
}
