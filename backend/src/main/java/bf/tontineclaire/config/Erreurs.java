package bf.tontineclaire.config;

import jakarta.validation.ConstraintViolationException;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestControllerAdvice;

/** Données mal formées : réponse 400 avec un message lisible, sans détail technique. */
@RestControllerAdvice
public class Erreurs {
    @ExceptionHandler({ConstraintViolationException.class, MethodArgumentNotValidException.class})
    @ResponseStatus(HttpStatus.BAD_REQUEST)
    public Map<String, String> donneesInvalides(Exception e) {
        String detail = e instanceof MethodArgumentNotValidException m && m.getBindingResult().getFieldError() != null
            ? m.getBindingResult().getFieldError().getDefaultMessage() : "Données invalides.";
        return Map.of("message", detail);
    }

    @ExceptionHandler(ResponseStatusException.class)
    public ResponseEntity<Map<String, String>> statut(ResponseStatusException e) {
        return ResponseEntity.status(e.getStatusCode()).body(Map.of("message", e.getReason() == null ? "Erreur." : e.getReason()));
    }
}
