package ai.virtu.virtucraft.generation;

public interface TextTo3DProvider {
    ProviderTask create(String prompt);
    ProviderTask getTask(String providerTaskId);
    void deleteTask(String providerTaskId);

    record ProviderTask(
            String id,
            String status,
            int progress,
            String modelUrl,
            String thumbnailUrl,
            String errorMessage
    ) {
    }
}
