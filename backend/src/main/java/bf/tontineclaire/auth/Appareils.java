package bf.tontineclaire.auth;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.HexFormat;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

/**
 * Téléphones déjà vérifiés par SMS. Le téléphone garde un jeton aléatoire ; le serveur n'en garde que l'empreinte.
 * Sur un téléphone connu, le numéro et le code PIN suffisent.
 */
@Component
public class Appareils {
    private static final SecureRandom HASARD = new SecureRandom();
    private final JdbcClient db;

    public Appareils(JdbcClient db) { this.db = db; }

    /** Enregistre ce téléphone et renvoie le jeton à garder dessus. */
    public String enregistrer(UUID utilisateur, String agent) {
        byte[] b = new byte[32];
        HASARD.nextBytes(b);
        String jeton = Base64.getUrlEncoder().withoutPadding().encodeToString(b);
        db.sql("insert into appareils (utilisateur, jeton_hash, nom) values (?, ?, ?)").params(utilisateur, empreinte(jeton), decrire(agent)).update();
        return jeton;
    }

    public boolean estConnu(UUID utilisateur, String jeton) {
        if (jeton == null || jeton.isBlank() || jeton.length() > 100) return false;
        return db.sql("update appareils set vu_le = now() where utilisateur = ? and jeton_hash = ?")
            .params(utilisateur, empreinte(jeton)).update() > 0;
    }

    /** « Android · Chrome », « iPhone · Safari »… pour reconnaître ses téléphones dans la liste. */
    static String decrire(String agent) {
        if (agent == null || agent.isBlank()) return "Appareil inconnu";
        String a = agent.toLowerCase();
        String systeme = a.contains("android") ? "Android" : a.contains("iphone") ? "iPhone" : a.contains("ipad") ? "iPad"
            : a.contains("windows") ? "Windows" : a.contains("mac os") ? "Mac" : a.contains("linux") ? "Linux" : "Appareil";
        String nav = a.contains("edg/") ? "Edge" : a.contains("opr/") || a.contains("opera") ? "Opera" : a.contains("firefox") ? "Firefox"
            : a.contains("chrome") ? "Chrome" : a.contains("safari") ? "Safari" : "navigateur";
        return systeme + " · " + nav;
    }

    static String empreinte(String jeton) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(jeton.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
