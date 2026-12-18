package ai.virtu.virtucraft.generation;

import com.fasterxml.jackson.databind.JsonNode;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;
import org.springframework.web.server.ResponseStatusException;

import java.util.Map;

@Component
public class TrellisTextTo3DProvider implements TextTo3DProvider {
    private final RestClient restClient;
    private final String baseUrl;
    private final String workerToken;

    public TrellisTextTo3DProvider(
            RestClient.Builder restClientBuilder,
            @Value("${app.trellis.base-url:http://localhost:8090}") String baseUrl,
            @Value("${app.trellis.token:}") String workerToken
    ) {
        this.baseUrl = baseUrl;
        this.workerToken = workerToken;
        this.restClient = restClientBuilder.baseUrl(baseUrl).build();
    }

    @Override
    public ProviderTask create(String prompt) {
        requireToken();
        RestClient.RequestBodySpec request = restClient.post()
                .uri("/v1/generations")
                .contentType(MediaType.APPLICATION_JSON)
                .header("X-Worker-Token", workerToken)
                .body(Map.of("prompt", prompt, "format", "glb"));
        return toProviderTask(execute(request));
    }

    @Override
    public ProviderTask getTask(String providerTaskId) {
        requireToken();
        RestClient.RequestHeadersSpec<?> request = restClient.get()
                .uri("/v1/generations/{id}", providerTaskId)
                .header("X-Worker-Token", workerToken);
        return toProviderTask(execute(request));
    }

    @Override
    public void deleteTask(String providerTaskId) {
        requireToken();
        RestClient.RequestHeadersSpec<?> request = restClient.delete()
                .uri("/v1/generations/{id}", providerTaskId)
                .header("X-Worker-Token", workerToken);
        execute(request);
    }

    private void requireToken() {
        if (workerToken == null || workerToken.isBlank()) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                    "The self-hosted TRELLIS worker is not configured. Set TRELLIS_WORKER_TOKEN and TRELLIS_BASE_URL.");
        }
    }

    private JsonNode execute(RestClient.RequestHeadersSpec<?> request) {
        try {
            JsonNode response = request.retrieve().body(JsonNode.class);
            if (response == null) {
                throw new ResponseStatusException(HttpStatus.BAD_GATEWAY,
                        "The self-hosted TRELLIS worker returned an empty response.");
            }
            return response;
        } catch (ResourceAccessException exception) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                    "Cannot reach the self-hosted TRELLIS worker at " + baseUrl + ".");
        } catch (RestClientResponseException exception) {
            HttpStatus status = exception.getStatusCode().value() == 503
                    ? HttpStatus.SERVICE_UNAVAILABLE
                    : HttpStatus.BAD_GATEWAY;
            throw new ResponseStatusException(status,
                    "The self-hosted TRELLIS worker returned HTTP " + exception.getStatusCode().value() + ".");
        }
    }

    private ProviderTask toProviderTask(JsonNode response) {
        String id = value(response, "id");
        if (id == null || id.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY,
                    "The self-hosted TRELLIS worker returned no task ID.");
        }
        String modelUrl = value(response, "model_url");
        if (modelUrl == null) modelUrl = value(response, "output", "model_urls", "glb");
        return new ProviderTask(
                id,
                response.path("status").asText("PENDING"),
                response.path("progress").asInt(0),
                modelUrl,
                value(response, "thumbnail_url"),
                value(response, "error_message")
        );
    }

    private String value(JsonNode node, String... path) {
        JsonNode value = node;
        for (String segment : path) value = value.path(segment);
        return value.isMissingNode() || value.isNull() || value.isContainerNode() ? null : value.asText();
    }
}
