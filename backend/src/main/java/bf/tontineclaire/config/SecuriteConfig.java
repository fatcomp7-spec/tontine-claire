package bf.tontineclaire.config;

import com.nimbusds.jose.jwk.source.ImmutableSecret;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.UUID;
import org.springframework.core.convert.converter.Converter;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.authentication.AbstractAuthenticationToken;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.DisabledException;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import javax.crypto.SecretKey;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.security.oauth2.jwt.NimbusJwtEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

@Configuration
public class SecuriteConfig {

    @Bean
    SecurityFilterChain filtres(HttpSecurity http, Converter<Jwt, AbstractAuthenticationToken> convertisseur) throws Exception {
        http
            .csrf(c -> c.disable()) // API sans cookie : jeton dans l'en-tête Authorization
            .cors(c -> {})
            .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .authorizeHttpRequests(a -> a
                .requestMatchers(HttpMethod.OPTIONS, "/**").permitAll()
                .requestMatchers("/api/auth/**", "/api/public/**", "/actuator/health").permitAll()
                .requestMatchers("/api/admin/**").hasAnyRole("ADMIN", "SUPER_ADMIN")
                .requestMatchers("/api/**").authenticated()
                .anyRequest().permitAll()) // fichiers de l'application Angular
            .oauth2ResourceServer(o -> o.jwt(j -> j.jwtAuthenticationConverter(convertisseur)));
        return http.build();
    }

    /**
     * À chaque appel, on relit le rôle et le statut du compte dans la base :
     * un compte suspendu ou un rôle retiré prend effet tout de suite, sans attendre l'expiration du jeton.
     */
    @Bean
    Converter<Jwt, AbstractAuthenticationToken> convertisseur(JdbcClient db) {
        return jwt -> {
            record Compte(String role, String statut, java.time.OffsetDateTime jetonsValidesDepuis) {}
            var c = db.sql("select role, statut, jetons_valides_depuis from utilisateurs where id = ?").param(UUID.fromString(jwt.getSubject()))
                .query(Compte.class).optional().orElseThrow(() -> new BadCredentialsException("Compte inconnu"));
            if ("suspendu".equals(c.statut())) throw new DisabledException("Compte suspendu");
            // « Déconnecter tous les téléphones » : les jetons plus anciens ne valent plus rien.
            if (c.jetonsValidesDepuis() != null && (jwt.getIssuedAt() == null || jwt.getIssuedAt().isBefore(c.jetonsValidesDepuis().toInstant())))
                throw new BadCredentialsException("Session fermée");
            return new JwtAuthenticationToken(jwt, List.of(new SimpleGrantedAuthority("ROLE_" + c.role().toUpperCase())));
        };
    }

    private SecretKey cle(AppProperties p) {
        return new SecretKeySpec(p.jwtSecret().getBytes(StandardCharsets.UTF_8), "HmacSHA256");
    }

    @Bean
    JwtEncoder jwtEncoder(AppProperties p) {
        return new NimbusJwtEncoder(new ImmutableSecret<>(cle(p)));
    }

    @Bean
    JwtDecoder jwtDecoder(AppProperties p) {
        return NimbusJwtDecoder.withSecretKey(cle(p)).macAlgorithm(MacAlgorithm.HS256).build();
    }

    @Bean
    PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    @Bean
    CorsConfigurationSource cors(AppProperties p) {
        var c = new CorsConfiguration();
        c.setAllowedOrigins(p.corsOrigines());
        c.addAllowedMethod("*");
        c.addAllowedHeader("*");
        var source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/api/**", c);
        return source;
    }
}
