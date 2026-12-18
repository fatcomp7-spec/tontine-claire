package bf.tontineclaire.auth;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

/** Mon compte : mon nom, mes téléphones vérifiés, déconnecter tous les téléphones. */
@RestController
@RequestMapping("/api/compte")
public class CompteController {
    public record NouveauNom(@NotBlank @Size(max = 80) String nom) {}
    public record Appareil(UUID id, String nom, Instant creeLe, Instant vuLe, boolean actuel) {}

    private final JdbcClient db;
    private final AuthController auth;
    private final Appareils appareils;

    public CompteController(JdbcClient db, AuthController auth, Appareils appareils) {
        this.db = db; this.auth = auth; this.appareils = appareils;
    }

    private static UUID moi(Jwt j) { return UUID.fromString(j.getSubject()); }

    private AuthController.Utilisateur utilisateur(UUID id) {
        return db.sql("select id, nom, telephone, role, pin_temporaire from utilisateurs where id = ?").param(id)
            .query((rs, n) -> new AuthController.Utilisateur(rs.getObject("id", UUID.class), rs.getString("nom"), rs.getString("telephone"),
                rs.getString("role"), rs.getBoolean("pin_temporaire"))).single();
    }

    /** Changer le nom affiché : un nouveau jeton est rendu, car le nom y figure. */
    @PutMapping("/nom")
    public AuthController.Reponse changerNom(@AuthenticationPrincipal Jwt j, @Valid @RequestBody NouveauNom n) {
        db.sql("update utilisateurs set nom = ? where id = ?").params(n.nom().trim(), moi(j)).update();
        var u = utilisateur(moi(j));
        return new AuthController.Reponse(auth.jeton(u), u, null);
    }

    /** Téléphones vérifiés par SMS. L'en-tête X-Appareil (jeton du téléphone qui demande) sert à marquer « ce téléphone ». */
    @GetMapping("/appareils")
    public List<Appareil> mesAppareils(@AuthenticationPrincipal Jwt j, @RequestHeader(value = "X-Appareil", required = false) String actuel) {
        String empreinte = actuel == null || actuel.isBlank() ? "" : Appareils.empreinte(actuel);
        return db.sql("select id, nom, cree_le, vu_le, jeton_hash from appareils where utilisateur = ? order by vu_le desc").param(moi(j))
            .query((rs, n) -> new Appareil(rs.getObject("id", UUID.class), rs.getString("nom"), rs.getTimestamp("cree_le").toInstant(),
                rs.getTimestamp("vu_le").toInstant(), empreinte.equals(rs.getString("jeton_hash")))).list();
    }

    /** Oublier un téléphone : il devra recevoir un code SMS à sa prochaine connexion. */
    @DeleteMapping("/appareils/{id}")
    public Map<String, String> oublier(@AuthenticationPrincipal Jwt j, @PathVariable UUID id) {
        if (db.sql("delete from appareils where id = ? and utilisateur = ?").params(id, moi(j)).update() == 0)
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Téléphone introuvable.");
        return Map.of("message", "Ce téléphone devra recevoir un code SMS à sa prochaine connexion.");
    }

    /**
     * Téléphone perdu ou volé : tous les téléphones sont oubliés et toutes les connexions en cours sont coupées.
     * Le téléphone qui le demande reçoit un nouveau jeton et reste connecté.
     */
    @PostMapping("/deconnecter-partout")
    public AuthController.Reponse deconnecterPartout(@AuthenticationPrincipal Jwt j, @RequestHeader(value = "User-Agent", required = false) String agent) {
        UUID id = moi(j);
        db.sql("delete from appareils where utilisateur = ?").param(id).update();
        db.sql("update utilisateurs set jetons_valides_depuis = date_trunc('second', now()) where id = ?").param(id).update();
        var u = utilisateur(id);
        return new AuthController.Reponse(auth.jeton(u), u, appareils.enregistrer(id, agent));
    }
}
