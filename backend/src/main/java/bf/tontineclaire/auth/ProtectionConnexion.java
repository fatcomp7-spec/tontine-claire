package bf.tontineclaire.auth;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.stereotype.Component;

/**
 * Un code PIN est court : on bloque un numéro 15 minutes après 5 essais ratés,
 * pour qu'on ne puisse pas deviner le code en essayant toutes les combinaisons.
 */
@Component
public class ProtectionConnexion {
    static final int ESSAIS_MAX = 5;
    static final Duration BLOCAGE = Duration.ofMinutes(15);

    private record Compteur(int echecs, Instant debloqueLe) {}

    private final ConcurrentHashMap<String, Compteur> compteurs = new ConcurrentHashMap<>();
    private final Clock horloge;

    public ProtectionConnexion() { this(Clock.systemUTC()); }
    ProtectionConnexion(Clock horloge) { this.horloge = horloge; }

    public boolean estBloque(String telephone) {
        var c = compteurs.get(telephone);
        return c != null && c.debloqueLe() != null && horloge.instant().isBefore(c.debloqueLe());
    }

    public void echec(String telephone) {
        compteurs.compute(telephone, (k, c) -> {
            int n = (c == null || (c.debloqueLe() != null && !horloge.instant().isBefore(c.debloqueLe()))) ? 1 : c.echecs() + 1;
            return new Compteur(n, n >= ESSAIS_MAX ? horloge.instant().plus(BLOCAGE) : null);
        });
    }

    public void succes(String telephone) { compteurs.remove(telephone); }
}
