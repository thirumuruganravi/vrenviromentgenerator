package ai.virtu.virtucraft.generation;

import ai.virtu.virtucraft.user.AppUser;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.UpdateTimestamp;

import java.time.Instant;

@Entity
@Table(name = "generation_jobs", indexes = {
        @Index(name = "idx_generation_jobs_user_created", columnList = "user_id, created_at")
})
public class GenerationJob {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false)
    private AppUser user;

    @Column(nullable = false, length = 800)
    private String prompt;

    @Column(name = "provider_task_id", nullable = false, unique = true, length = 80)
    private String providerTaskId;

    @Column(nullable = false, length = 32)
    private String status = "PENDING";

    @Column(nullable = false)
    private int progress;

    @Column(name = "model_url", columnDefinition = "TEXT")
    private String modelUrl;

    @Column(name = "thumbnail_url", columnDefinition = "TEXT")
    private String thumbnailUrl;

    @Column(name = "error_message", columnDefinition = "TEXT")
    private String errorMessage;

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @UpdateTimestamp
    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected GenerationJob() {
    }

    public GenerationJob(AppUser user, String prompt, String providerTaskId) {
        this.user = user;
        this.prompt = prompt;
        this.providerTaskId = providerTaskId;
    }

    public void applyProviderTask(TextTo3DProvider.ProviderTask task) {
        this.status = task.status();
        this.progress = Math.max(0, Math.min(100, task.progress()));
        this.modelUrl = task.modelUrl();
        this.thumbnailUrl = task.thumbnailUrl();
        this.errorMessage = task.errorMessage();
    }

    public Long getId() {
        return id;
    }

    public String getPrompt() {
        return prompt;
    }

    public String getProviderTaskId() {
        return providerTaskId;
    }

    public String getStatus() {
        return status;
    }

    public int getProgress() {
        return progress;
    }

    public String getModelUrl() {
        return modelUrl;
    }

    public String getThumbnailUrl() {
        return thumbnailUrl;
    }

    public String getErrorMessage() {
        return errorMessage;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }
}
