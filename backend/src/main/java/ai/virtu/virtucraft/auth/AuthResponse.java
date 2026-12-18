package ai.virtu.virtucraft.auth;

public record AuthResponse(String accessToken, String tokenType, long expiresInSeconds, UserResponse user) {
}
