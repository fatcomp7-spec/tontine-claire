package bf.tontineclaire.auth;

import java.security.SecureRandom;
import java.time.Duration;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;

/**
 * Codes à 6 chiffres envoyés par SMS.
 * Un code expire après 10 minutes, ne sert qu'une fois et tombe après 5 essais ratés.
 * On limite les envois (1 par minute, 5 par heure et par numéro) : chaque SMS coûte, et on ne doit pas
 * pouvoir inonder quelqu'un de messages.
 */
@Component
public class CodesOtp {
    static final Duration VALIDITE = Duration.ofMinutes(10);
    static final Duration ATTENTE = Duration.ofSeconds(60);
    static final int ENVOIS_PAR_HEURE = 5;
    static final int ESSAIS_MAX = 5;
    private static final SecureRandom HASARD = new SecureRandom();

    private final JdbcClient db;
    private final PasswordEncoder encodeur;
    private final EnvoiSms sms;

    public CodesOtp(JdbcClient db, PasswordEncoder encodeur, EnvoiSms sms) {
        this.db = db; this.encodeur = encodeur; this.sms = sms;
    }

    /** Un code a-t-il été envoyé à ce numéro il y a moins d'une minute ? */
    public boolean envoiRecent(String telephone, String but) {
        return db.sql("select count(*) from codes_otp where telephone = ? and but = ? and not utilise and cree_le > now() - make_interval(secs => ?)")
            .params(telephone, but, ATTENTE.toSeconds()).query(Long.class).single() > 0;
    }

    public void envoyer(String telephone, String but) {
        long dernierHeure = db.sql("select count(*) from codes_otp where telephone = ? and cree_le > now() - interval '1 hour'")
            .param(telephone).query(Long.class).single();
        if (dernierHeure >= ENVOIS_PAR_HEURE)
            throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS, "Trop de codes demandés pour ce numéro. Réessayez dans une heure.");
        if (envoiRecent(telephone, but))
            throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS, "Un code vient d'être envoyé. Patientez une minute avant d'en demander un autre.");
        String code = String.format("%06d", HASARD.nextInt(1_000_000));
        // Un seul code valable à la fois : les anciens ne servent plus.
        db.sql("update codes_otp set utilise = true where telephone = ? and but = ? and not utilise").params(telephone, but).update();
        db.sql("insert into codes_otp (telephone, but, code_hash, expire_le) values (?, ?, ?, now() + make_interval(secs => ?))")
            .params(telephone, but, encodeur.encode(code), VALIDITE.toSeconds()).update();
        sms.envoyerCode(telephone, code);
    }

    /** Vérifie le code et le consomme ; sinon lève une erreur lisible. */
    public void verifier(String telephone, String but, String code) {
        record Ligne(UUID id, String codeHash, int essais) {}
        var l = db.sql("""
            select id, code_hash, essais from codes_otp
            where telephone = ? and but = ? and not utilise and expire_le > now()
            order by cree_le desc limit 1""").params(telephone, but).query(Ligne.class).optional();
        if (l.isEmpty() || l.get().essais() >= ESSAIS_MAX)
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Ce code n'est plus valable. Demandez un nouveau code.");
        if (code == null || !encodeur.matches(code, l.get().codeHash())) {
            int essais = l.get().essais() + 1;
            db.sql("update codes_otp set essais = ? where id = ?").params(essais, l.get().id()).update();
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, essais >= ESSAIS_MAX
                ? "Code SMS incorrect. Trop d'essais : demandez un nouveau code." : "Code SMS incorrect.");
        }
        db.sql("update codes_otp set utilise = true where id = ?").param(l.get().id()).update();
    }
}
