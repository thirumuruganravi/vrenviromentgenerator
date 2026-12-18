package ai.virtu.virtucraft.generation;

import java.time.Instant;

public record GenerationResponse(
        Long id,
        String prompt,
        String status,
        int progress,
        String modelUrl,
        String thumbnailUrl,
        String errorMessage,
        Instant createdAt
) {
    public static GenerationResponse from(GenerationJob job) {
        return new GenerationResponse(job.getId(), job.getPrompt(), job.getStatus(), job.getProgress(),
                job.getModelUrl(), job.getThumbnailUrl(), job.getErrorMessage(), job.getCreatedAt());
    }
}
