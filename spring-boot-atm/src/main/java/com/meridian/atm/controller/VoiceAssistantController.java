package com.meridian.atm.controller;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/assistant")
public class VoiceAssistantController {

    private final ObjectMapper objectMapper;
    private final HttpClient httpClient = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(10))
            .build();

    @Value("${GEMINI_API_KEY:}")
    private String geminiApiKey;

    public VoiceAssistantController(ObjectMapper objectMapper) {
        this.objectMapper = objectMapper;
    }

    public record AssistantCommandRequest(
            @NotBlank String query,
            String language,
            String activeView,
            String selectedComponentId
    ) {}

    @PostMapping("/command")
    public ResponseEntity<?> handleCommand(@Valid @RequestBody AssistantCommandRequest req) {
        String apiKey = (geminiApiKey != null && !geminiApiKey.isBlank())
                ? geminiApiKey
                : System.getenv("GEMINI_API_KEY");

        if (apiKey == null || apiKey.isBlank()) {
            return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE)
                    .body(Map.of("error", "AI Voice Assistant is unavailable because GEMINI_API_KEY is not configured on the server."));
        }

        String lang = (req.language() != null && !req.language().isBlank()) ? req.language() : "en";
        String prompt = "You are the Meridian Trust Smart ATM AI Voice Assistant.\n"
                + "Respond STRICTLY in JSON with keys: reply, intent, targetView, componentId, amount, suggestedAction.\n"
                + "Language code: " + lang + ". User context: view=" + req.activeView()
                + ", selectedComponent=" + req.selectedComponentId() + ".\n"
                + "User query: " + req.query();

        try {
            Map<String, Object> body = Map.of(
                    "contents", List.of(Map.of("parts", List.of(Map.of("text", prompt)))),
                    "generationConfig", Map.of("responseMimeType", "application/json")
            );
            String jsonBody = objectMapper.writeValueAsString(body);
            HttpRequest httpRequest = HttpRequest.newBuilder()
                    .uri(URI.create("https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=" + apiKey))
                    .header("Content-Type", "application/json")
                    .timeout(Duration.ofSeconds(20))
                    .POST(HttpRequest.BodyPublishers.ofString(jsonBody))
                    .build();

            HttpResponse<String> response = httpClient.send(httpRequest, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() < 200 || response.statusCode() >= 300) {
                return ResponseEntity.status(HttpStatus.BAD_GATEWAY)
                        .body(Map.of("error", "Gemini upstream error (" + response.statusCode() + ")."));
            }

            JsonNode root = objectMapper.readTree(response.body());
            String text = root.path("candidates").path(0).path("content").path("parts").path(0).path("text").asText("");
            if (text.isBlank()) {
                return ResponseEntity.status(HttpStatus.BAD_GATEWAY)
                        .body(Map.of("error", "Empty response received from Gemini model."));
            }
            return ResponseEntity.ok(objectMapper.readTree(text));
        } catch (Exception ex) {
            return ResponseEntity.status(HttpStatus.BAD_GATEWAY)
                    .body(Map.of("error", "AI assistant service failed: " + ex.getMessage()));
        }
    }
}
