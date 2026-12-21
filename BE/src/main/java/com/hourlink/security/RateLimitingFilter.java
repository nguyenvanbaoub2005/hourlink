package com.hourlink.security;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.nio.charset.StandardCharsets;

/**
 * RateLimitingFilter — Giới hạn tần suất request cho:
 * <ul>
 *   <li>{@code /auth/**}: theo địa chỉ IP client (chống brute-force mật khẩu/OTP).</li>
 *   <li>Endpoint AI ({@code /ai-chat/**}, {@code /assignments/ai/**}, {@code /assignments/.../ai-suggest-grade}):
 *       theo user đã xác thực hoặc IP client (bảo vệ quota Gemini API).</li>
 * </ul>
 */
@Component
@RequiredArgsConstructor
public class RateLimitingFilter extends OncePerRequestFilter {

    private static final int MAX_IP_LENGTH = 64;

    private final RateLimitService rateLimitService;
    private final RateLimitProperties properties;

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain) throws ServletException, IOException {

        if (!properties.isEnabled() || HttpMethod.OPTIONS.matches(request.getMethod())) {
            filterChain.doFilter(request, response);
            return;
        }

        String path = resolvePath(request);
        RateLimitService.RateLimitDecision decision = null;

        if (isAuthPath(path)) {
            String key = "auth:" + resolveClientIp(request);
            decision = rateLimitService.check(
                    key,
                    properties.getAuthMaxRequests(),
                    properties.getAuthWindowSeconds());
        } else if (isAiPath(path)) {
            String key = "ai:" + resolvePrincipalOrIp(request);
            decision = rateLimitService.check(
                    key,
                    properties.getAiMaxRequests(),
                    properties.getAiWindowSeconds());
        }

        if (decision == null) {
            filterChain.doFilter(request, response);
            return;
        }

        response.setHeader("X-RateLimit-Limit", String.valueOf(decision.limit()));
        response.setHeader("X-RateLimit-Remaining", String.valueOf(decision.remaining()));
        response.setHeader("X-RateLimit-Reset", String.valueOf(decision.resetEpochSeconds()));

        if (!decision.allowed()) {
            long retryAfter = Math.max(1L, decision.retryAfterSeconds());
            response.setStatus(HttpStatus.TOO_MANY_REQUESTS.value());
            response.setHeader("Retry-After", String.valueOf(retryAfter));
            response.setContentType(MediaType.APPLICATION_JSON_VALUE);
            response.setCharacterEncoding(StandardCharsets.UTF_8.name());
            response.getWriter().write("""
                    {"status":429,"message":"Bạn gửi yêu cầu quá nhanh. Vui lòng thử lại sau %d giây."}
                    """.formatted(retryAfter));
            return;
        }

        filterChain.doFilter(request, response);
    }

    private static boolean isAuthPath(String path) {
        return path.startsWith("/auth/");
    }

    private static boolean isAiPath(String path) {
        return path.equals("/ai-chat/stream")
                || path.startsWith("/ai-chat/")
                || path.startsWith("/assignments/ai/")
                || (path.startsWith("/assignments/") && path.endsWith("/ai-suggest-grade"));
    }

    private static String resolvePath(HttpServletRequest request) {
        String servletPath = request.getServletPath();
        if (servletPath != null && !servletPath.isBlank()) {
            return servletPath;
        }
        String uri = request.getRequestURI();
        if (uri == null) {
            return "";
        }
        String contextPath = request.getContextPath();
        if (contextPath != null && !contextPath.isEmpty() && uri.startsWith(contextPath)) {
            return uri.substring(contextPath.length());
        }
        return uri;
    }

    private static String resolvePrincipalOrIp(HttpServletRequest request) {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication != null
                && authentication.isAuthenticated()
                && authentication.getName() != null
                && !authentication.getName().isBlank()
                && !"anonymousUser".equalsIgnoreCase(authentication.getName())) {
            return "user:" + authentication.getName().trim().toLowerCase();
        }
        return "ip:" + resolveClientIp(request);
    }

    private static String resolveClientIp(HttpServletRequest request) {
        String forwardedFor = request.getHeader("X-Forwarded-For");
        if (forwardedFor != null && !forwardedFor.isBlank()) {
            String firstIp = forwardedFor.split(",")[0].trim();
            if (!firstIp.isEmpty()) {
                return firstIp.length() > MAX_IP_LENGTH ? firstIp.substring(0, MAX_IP_LENGTH) : firstIp;
            }
        }
        String remoteAddr = request.getRemoteAddr();
        if (remoteAddr == null || remoteAddr.isBlank()) {
            return "unknown";
        }
        String trimmed = remoteAddr.trim();
        return trimmed.length() > MAX_IP_LENGTH ? trimmed.substring(0, MAX_IP_LENGTH) : trimmed;
    }
}
