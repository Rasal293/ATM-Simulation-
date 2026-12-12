package com.meridian.atm.security;

import com.meridian.atm.entity.AtmConfig;
import com.meridian.atm.entity.AtmSession;
import com.meridian.atm.repository.AtmConfigRepository;
import com.meridian.atm.repository.AtmSessionRepository;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.List;

@Component
public class SessionAuthFilter extends OncePerRequestFilter {
    private final AtmSessionRepository sessionRepository;
    private final AtmConfigRepository configRepository;

    public SessionAuthFilter(AtmSessionRepository sessionRepository, AtmConfigRepository configRepository) {
        this.sessionRepository = sessionRepository;
        this.configRepository = configRepository;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain filterChain)
            throws ServletException, IOException {
        String authHeader = request.getHeader("Authorization");
        if (authHeader != null && authHeader.startsWith("Bearer ")) {
            String token = authHeader.substring(7).trim();
            AtmSession session = sessionRepository.findById(token).orElse(null);
            if (session != null) {
                long now = System.currentTimeMillis();
                if (session.getExpiresAt() <= now) {
                    sessionRepository.delete(session);
                } else {
                    int timeoutSec = configRepository.findById(1L)
                            .map(AtmConfig::getSessionTimeoutSeconds)
                            .orElse(180);
                    long nextExpiry = now + timeoutSec * 1000L;
                    session.setExpiresAt(nextExpiry);
                    sessionRepository.save(session);

                    AtmPrincipal principal = new AtmPrincipal(
                            session.getAccount().getId(),
                            session.getToken(),
                            session.getAuthMethod(),
                            nextExpiry
                    );
                    var auth = new UsernamePasswordAuthenticationToken(
                            principal,
                            null,
                            List.of(new SimpleGrantedAuthority("ROLE_" + session.getAccount().getUser().getRole().name()))
                    );
                    SecurityContextHolder.getContext().setAuthentication(auth);
                }
            }
        }
        filterChain.doFilter(request, response);
    }
}
