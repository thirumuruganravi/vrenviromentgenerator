package ai.virtu.virtucraft.generation;

import ai.virtu.virtucraft.user.AppUser;
import ai.virtu.virtucraft.user.UserRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

@Service
public class GenerationService {
    private final GenerationJobRepository generationJobRepository;
    private final UserRepository userRepository;
    private final TextTo3DProvider textTo3DProvider;

    public GenerationService(
            GenerationJobRepository generationJobRepository,
            UserRepository userRepository,
            TextTo3DProvider textTo3DProvider
    ) {
        this.generationJobRepository = generationJobRepository;
        this.userRepository = userRepository;
        this.textTo3DProvider = textTo3DProvider;
    }

    public GenerationResponse create(String email, String prompt) {
        AppUser user = userRepository.findByEmail(email)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Account not found"));
        TextTo3DProvider.ProviderTask providerTask = textTo3DProvider.create(prompt.trim());
        GenerationJob job = new GenerationJob(user, prompt.trim(), providerTask.id());
        job.applyProviderTask(providerTask);
        return GenerationResponse.from(generationJobRepository.save(job));
    }

    public GenerationResponse getStatus(String email, Long id) {
        GenerationJob job = generationJobRepository.findByIdAndUser_Email(id, email)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Generation job not found"));
        if (!isTerminal(job.getStatus())) {
            TextTo3DProvider.ProviderTask providerTask = textTo3DProvider.getTask(job.getProviderTaskId());
            job.applyProviderTask(providerTask);
            generationJobRepository.save(job);
        }
        return GenerationResponse.from(job);
    }

    public List<GenerationResponse> getHistory(String email) {
        return generationJobRepository.findAllByUser_EmailOrderByCreatedAtDesc(email).stream()
                .map(GenerationResponse::from)
                .toList();
    }

    public void delete(String email, Long id) {
        GenerationJob job = generationJobRepository.findByIdAndUser_Email(id, email)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Generation job not found"));
        if (!isTerminal(job.getStatus())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Wait for generation to finish before deleting it");
        }
        textTo3DProvider.deleteTask(job.getProviderTaskId());
        generationJobRepository.delete(job);
    }

    private boolean isTerminal(String status) {
        return "SUCCEEDED".equalsIgnoreCase(status)
                || "FAILED".equalsIgnoreCase(status)
                || "CANCELED".equalsIgnoreCase(status);
    }
}
