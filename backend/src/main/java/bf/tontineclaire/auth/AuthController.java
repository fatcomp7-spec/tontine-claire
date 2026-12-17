package bf.tontineclaire.auth;

import bf.tontineclaire.config.AppProperties;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Set;
import java.util.UUID;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

/** Comptes des trésoriers : numéro de téléphone + code PIN (pas de SMS payant, pas d'email). */
@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private static final Set<String> PIN_TROP_SIMPLES = Set.of("0000", "1111", "1234", "4321", "000000", "123456", "111111");

    public record Inscription(@NotBlank @Size(max = 80) String nom, @NotBlank String telephone,
                              @Pattern(regexp = "\\d{4,6}", message = "Le code doit avoir 4 à 6 chiffres") String pin) {}
    public record Connexion(@NotBlank String telephone, @NotBlank String pin) {}
    public record Utilisateur(UUID id, String nom, String telephone) {}
    public record Reponse(String jeton, Utilisateur utilisateur) {}

    private final JdbcClient db;
    private final PasswordEncoder encodeur;
    private final JwtEncoder jwt;
    private final ProtectionConnexion protection;
    private final AppProperties props;

    public AuthController(JdbcClient db, PasswordEncoder encodeur, JwtEncoder jwt, ProtectionConnexion protection, AppProperties props) {
        this.db = db; this.encodeur = encodeur; this.jwt = jwt; this.protection = protection; this.props = props;
    }

    @PostMapping("/inscription")
    @ResponseStatus(HttpStatus.CREATED)
    public Reponse inscription(@Valid @RequestBody Inscription i) {
        String tel = Telephone.normaliser(i.telephone());
        if (tel == null) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Numéro de téléphone invalide.");
        if (PIN_TROP_SIMPLES.contains(i.pin())) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Ce code est trop facile à deviner.");
        try {
            UUID id = db.sql("insert into utilisateurs (telephone, nom, pin_hash) values (?, ?, ?) returning id")
                .params(tel, i.nom().trim(), encodeur.encode(i.pin())).query(UUID.class).single();
            var u = new Utilisateur(id, i.nom().trim(), tel);
            return new Reponse(jeton(u), u);
        } catch (DuplicateKeyException e) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Ce numéro a déjà un compte. Connectez-vous.");
        }
    }

    @PostMapping("/connexion")
    public Reponse connexion(@Valid @RequestBody Connexion c) {
        String tel = Telephone.normaliser(c.telephone());
        if (tel == null) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Numéro de téléphone invalide.");
        if (protection.estBloque(tel))
            throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS, "Trop d'essais. Réessayez dans 15 minutes.");
        record Ligne(UUID id, String nom, String pinHash) {}
        var ligne = db.sql("select id, nom, pin_hash from utilisateurs where telephone = ?").param(tel).query(Ligne.class).optional();
        if (ligne.isEmpty() || !encodeur.matches(c.pin(), ligne.get().pinHash())) {
            protection.echec(tel);
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Numéro ou code incorrect.");
        }
        protection.succes(tel);
        var u = new Utilisateur(ligne.get().id(), ligne.get().nom(), tel);
        return new Reponse(jeton(u), u);
    }

    private String jeton(Utilisateur u) {
        Instant maintenant = Instant.now();
        var claims = JwtClaimsSet.builder()
            .subject(u.id().toString()).claim("nom", u.nom())
            .issuedAt(maintenant).expiresAt(maintenant.plus(props.jwtValiditeJours(), ChronoUnit.DAYS)).build();
        return jwt.encode(JwtEncoderParameters.from(JwsHeader.with(MacAlgorithm.HS256).build(), claims)).getTokenValue();
    }
}
