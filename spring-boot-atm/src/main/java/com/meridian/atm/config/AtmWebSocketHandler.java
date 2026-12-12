package com.meridian.atm.config;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;
import org.springframework.web.socket.handler.TextWebSocketHandler;

import java.io.IOException;
import java.time.Instant;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

@Component
public class AtmWebSocketHandler extends TextWebSocketHandler {
    private final Set<WebSocketSession> sessions = ConcurrentHashMap.newKeySet();
    private final ObjectMapper objectMapper;

    public AtmWebSocketHandler(ObjectMapper objectMapper) {
        this.objectMapper = objectMapper;
    }

    @Override
    public void afterConnectionEstablished(WebSocketSession session) throws Exception {
        sessions.add(session);
        sendToSession(session, Map.of(
                "type", "CONNECTED",
                "timestamp", Instant.now().toString(),
                "payload", Map.of("terminalId", "MTM-ATM-0428", "status", "ONLINE")
        ));
    }

    @Override
    public void afterConnectionClosed(WebSocketSession session, CloseStatus status) {
        sessions.remove(session);
    }

    public void broadcast(String type, Map<String, Object> payload) {
        String frame;
        try {
            frame = objectMapper.writeValueAsString(Map.of(
                    "type", type,
                    "timestamp", Instant.now().toString(),
                    "payload", payload
            ));
        } catch (Exception e) {
            return;
        }
        TextMessage msg = new TextMessage(frame);
        for (WebSocketSession session : sessions) {
            if (session.isOpen()) {
                try {
                    session.sendMessage(msg);
                } catch (IOException ignored) {
                }
            }
        }
    }

    private void sendToSession(WebSocketSession session, Map<String, Object> data) throws IOException {
        session.sendMessage(new TextMessage(objectMapper.writeValueAsString(data)));
    }
}
