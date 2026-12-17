package bf.tontineclaire.auth;

import bf.tontineclaire.config.AppProperties;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

/** Comptes : numéro de téléphone + code PIN (pas de SMS payant, pas d'email). */
@RestController
public class AuthController {

    static final Set<String> PIN_TROP_SIMPLES = Set.of("0000", "1111", "1234", "4321", "000000", "123456", "111111");

    public record Inscription(@NotBlank @Size(max = 80) String nom, @NotBlank String telephone,
                              @Pattern(regexp = "\\d{4,6}", message = "Le code doit avoir 4 à 6 chiffres") String pin) {}
    public record Connexion(@NotBlank String telephone, @NotBlank String pin) {}
    public record NouveauPin(@Pattern(regexp = "\\d{4,6}", message = "Le code doit avoir 4 à 6 chiffres") String pin) {}
    public record Utilisateur(UUID id, String nom, String telephone, String role, boolean doitChangerPin) {}
    public record Reponse(String jeton, Utilisateur utilisateur) {}

    private final JdbcClient db;
    private final PasswordEncoder encodeur;
    private final JwtEncoder jwt;
    private final ProtectionConnexion protection;
    private final AppProperties props;

    public AuthController(JdbcClient db, PasswordEncoder encodeur, JwtEncoder jwt, ProtectionConnexion protection, AppProperties props) {
        this.db = db; this.encodeur = encodeur; this.jwt = jwt; this.protection = protection; this.props = props;
    }

    private boolean estSuperAdmin(String tel) {
        String sa = Telephone.normaliser(props.superAdminTelephone());
        return sa != null && sa.equals(tel);
    }

    static void verifierPin(String pin) {
        if (PIN_TROP_SIMPLES.contains(pin)) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Ce code est trop facile à deviner.");
    }

    @PostMapping("/api/auth/inscription")
    @ResponseStatus(HttpStatus.CREATED)
    public Reponse inscription(@Valid @RequestBody Inscription i) {
        String tel = Telephone.normaliser(i.telephone());
        if (tel == null) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Numéro de téléphone invalide.");
        verifierPin(i.pin());
        String role = estSuperAdmin(tel) ? "super_admin" : "tresorier";
        try {
            UUID id = db.sql("insert into utilisateurs (telephone, nom, pin_hash, role, derniere_connexion) values (?, ?, ?, ?, now()) returning id")
                .params(tel, i.nom().trim(), encodeur.encode(i.pin()), role).query(UUID.class).single();
            var u = new Utilisateur(id, i.nom().trim(), tel, role, false);
            return new Reponse(jeton(u), u);
        } catch (DuplicateKeyException e) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Ce numéro a déjà un compte. Connectez-vous.");
        }
    }

    @PostMapping("/api/auth/connexion")
    public Reponse connexion(@Valid @RequestBody Connexion c) {
        String tel = Telephone.normaliser(c.telephone());
        if (tel == null) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Numéro de téléphone invalide.");
        if (protection.estBloque(tel))
            throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS, "Trop d'essais. Réessayez dans 15 minutes.");
        record Ligne(UUID id, String nom, String pinHash, String role, String statut, boolean pinTemporaire) {}
        var ligne = db.sql("select id, nom, pin_hash, role, statut, pin_temporaire from utilisateurs where telephone = ?")
            .param(tel).query(Ligne.class).optional();
        if (ligne.isEmpty() || !encodeur.matches(c.pin(), ligne.get().pinHash())) {
            protection.echec(tel);
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Numéro ou code incorrect.");
        }
        var l = ligne.get();
        if ("suspendu".equals(l.statut()))
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Ce compte est suspendu. Contactez le support.");
        protection.succes(tel);
        String role = l.role();
        if (estSuperAdmin(tel) && !"super_admin".equals(role)) role = "super_admin";
        db.sql("update utilisateurs set derniere_connexion = now(), role = ? where id = ?").params(role, l.id()).update();
        var u = new Utilisateur(l.id(), l.nom(), tel, role, l.pinTemporaire());
        return new Reponse(jeton(u), u);
    }

    /** Changer son code (obligatoire après un code temporaire donné par le support). */
    @PostMapping("/api/compte/pin")
    public Map<String, String> changerPin(@AuthenticationPrincipal Jwt moi, @Valid @RequestBody NouveauPin n) {
        verifierPin(n.pin());
        db.sql("update utilisateurs set pin_hash = ?, pin_temporaire = false where id = ?")
            .params(encodeur.encode(n.pin()), UUID.fromString(moi.getSubject())).update();
        return Map.of("message", "Code changé.");
    }

    private String jeton(Utilisateur u) {
        Instant maintenant = Instant.now();
        var claims = JwtClaimsSet.builder()
            .subject(u.id().toString()).claim("nom", u.nom()).claim("role", u.role())
            .issuedAt(maintenant).expiresAt(maintenant.plus(props.jwtValiditeJours(), ChronoUnit.DAYS)).build();
        return jwt.encode(JwtEncoderParameters.from(JwsHeader.with(MacAlgorithm.HS256).build(), claims)).getTokenValue();
    }
}
