package ai.virtu.virtucraft.generation;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record GenerationRequest(
        @NotBlank @Size(max = 800) String prompt
) {
}
