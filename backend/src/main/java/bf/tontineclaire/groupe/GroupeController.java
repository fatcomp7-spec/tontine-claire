package bf.tontineclaire.groupe;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@Validated
public class GroupeController {
    private final JournalService journal;

    public GroupeController(JournalService journal) { this.journal = journal; }

    private static UUID moi(Jwt jwt) { return UUID.fromString(jwt.getSubject()); }

    private static void verifierId(String id) {
        if (!id.matches("^g_[a-z0-9]{4,40}$")) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Identifiant de groupe invalide.");
    }

    /** Groupes du trésorier connecté (pour les retrouver sur un nouveau téléphone). */
    @GetMapping("/api/groupes")
    public List<JournalService.Resume> mesGroupes(@AuthenticationPrincipal Jwt jwt) {
        return journal.groupesDe(moi(jwt));
    }

    @PostMapping("/api/groupes/{id}/evenements")
    public Map<String, Integer> envoyer(@AuthenticationPrincipal Jwt jwt, @PathVariable String id,
                                        @RequestBody @Size(min = 1, max = 500) List<@Valid Evenement> evenements) {
        verifierId(id);
        return Map.of("ajoutes", journal.ajouter(id, moi(jwt), evenements));
    }

    @GetMapping("/api/groupes/{id}/evenements")
    public List<Evenement> lire(@AuthenticationPrincipal Jwt jwt, @PathVariable String id,
                                @RequestParam(defaultValue = "0") long apresSeq) {
        verifierId(id);
        journal.verifierTresorier(id, moi(jwt));
        return journal.lire(id, apresSeq);
    }

    @GetMapping("/api/groupes/{id}/lien")
    public Map<String, String> jeton(@AuthenticationPrincipal Jwt jwt, @PathVariable String id) {
        verifierId(id);
        journal.verifierTresorier(id, moi(jwt));
        return Map.of("jeton", journal.jetonLecture(id));
    }

    @PostMapping("/api/groupes/{id}/lien/renouveler")
    public Map<String, String> renouveler(@AuthenticationPrincipal Jwt jwt, @PathVariable String id) {
        verifierId(id);
        journal.verifierTresorier(id, moi(jwt));
        return Map.of("jeton", journal.renouvelerJeton(id));
    }

    /** Consultation par les membres, sans compte : il faut le jeton du lien. */
    @GetMapping("/api/public/groupes/{id}/evenements")
    public List<Evenement> consulter(@PathVariable String id, @RequestParam String jeton) {
        verifierId(id);
        if (!journal.jetonValide(id, jeton)) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Lien invalide.");
        return journal.lire(id, 0);
    }
}
