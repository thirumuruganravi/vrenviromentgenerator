package ai.virtu.virtucraft.auth;

import ai.virtu.virtucraft.user.AppUser;

public record UserResponse(Long id, String displayName, String email, String role) {
    public static UserResponse from(AppUser user) {
        return new UserResponse(user.getId(), user.getDisplayName(), user.getEmail(), user.getRole());
    }
}
