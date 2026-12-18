package ai.virtu.virtucraft.generation;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface GenerationJobRepository extends JpaRepository<GenerationJob, Long> {
    Optional<GenerationJob> findByIdAndUser_Email(Long id, String email);
    List<GenerationJob> findAllByUser_EmailOrderByCreatedAtDesc(String email);
}
