package ai.virtu.virtucraft.generation;

import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/generations")
public class GenerationController {
    private final GenerationService generationService;

    public GenerationController(GenerationService generationService) {
        this.generationService = generationService;
    }

    @GetMapping
    public List<GenerationResponse> history(Authentication authentication) {
        return generationService.getHistory(authentication.getName());
    }

    @PostMapping
    public ResponseEntity<GenerationResponse> create(
            Authentication authentication,
            @Valid @RequestBody GenerationRequest request
    ) {
        return ResponseEntity.status(HttpStatus.ACCEPTED)
                .body(generationService.create(authentication.getName(), request.prompt()));
    }

    @GetMapping("/{id}")
    public GenerationResponse getStatus(Authentication authentication, @PathVariable Long id) {
        return generationService.getStatus(authentication.getName(), id);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(Authentication authentication, @PathVariable Long id) {
        generationService.delete(authentication.getName(), id);
        return ResponseEntity.noContent().build();
    }
}
