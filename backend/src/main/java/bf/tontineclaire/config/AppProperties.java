package bf.tontineclaire.config;

import java.util.List;
import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "app")
public record AppProperties(String jwtSecret, int jwtValiditeJours, List<String> corsOrigines) {
    public AppProperties {
        if (jwtSecret == null || jwtSecret.length() < 32)
            throw new IllegalArgumentException("app.jwt-secret doit faire au moins 32 caractères");
    }
}
