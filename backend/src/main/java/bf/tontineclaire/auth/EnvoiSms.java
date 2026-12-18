package bf.tontineclaire.auth;

import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * Envoi des SMS.
 * Mode « test » (seul mode pour l'instant) : aucun SMS n'est envoyé, le texte est écrit dans le journal du serveur.
 * Pour la production, brancher ici un fournisseur (Orange, Moov…) et ajouter son mode.
 */
@Component
public class EnvoiSms {
    private static final Logger log = LoggerFactory.getLogger(EnvoiSms.class);

    private final Map<String, String> derniersCodes = new ConcurrentHashMap<>();

    public EnvoiSms(@Value("${app.sms-mode:test}") String mode) {
        if (!"test".equals(mode))
            throw new IllegalStateException("app.sms-mode « " + mode + " » inconnu : seul « test » existe pour l'instant.");
        log.warn("SMS en MODE TEST : aucun SMS n'est envoyé, les codes sont écrits dans ce journal. À ne pas utiliser avec de vrais clients.");
    }

    public void envoyerCode(String telephone, String code) {
        derniersCodes.put(telephone, code);
        log.warn("[SMS test] à +{} : Tontine Claire : votre code est {}. Il expire dans 10 minutes. Ne le donnez à personne.", telephone, code);
    }

    /** Pour les tests automatiques : dernier code « envoyé » à ce numéro. */
    public String dernierCode(String telephone) { return derniersCodes.get(telephone); }
}
