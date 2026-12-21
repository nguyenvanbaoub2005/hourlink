package com.hourlink.security;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.AuthorityUtils;
import org.springframework.security.core.context.SecurityContextHolder;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;

import static org.junit.jupiter.api.Assertions.*;

class RateLimitingFilterTest {

    private RateLimitProperties properties;
    private RateLimitingFilter filter;

    @BeforeEach
    void setUp() {
        properties = new RateLimitProperties();
        properties.setEnabled(true);
        properties.setAuthMaxRequests(2);
        properties.setAuthWindowSeconds(60);
        properties.setAiMaxRequests(2);
        properties.setAiWindowSeconds(60);

        Clock fixedClock = Clock.fixed(Instant.parse("2026-12-22T00:00:00Z"), ZoneOffset.UTC);
        filter = new RateLimitingFilter(new RateLimitService(properties, fixedClock), properties);
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void throttlesAuthRequestsByForwardedIpAndReturns429Json() throws Exception {
        for (int i = 0; i < 2; i++) {
            MockHttpServletRequest req = new MockHttpServletRequest("POST", "/api/auth/login");
            req.setContextPath("/api");
            req.setServletPath("/auth/login");
            req.addHeader("X-Forwarded-For", "203.0.113.10, 10.0.0.1");
            MockHttpServletResponse res = new MockHttpServletResponse();
            MockFilterChain chain = new MockFilterChain();

            filter.doFilter(req, res, chain);

            assertEquals(200, res.getStatus());
            assertEquals("2", res.getHeader("X-RateLimit-Limit"));
            assertEquals(String.valueOf(1 - i), res.getHeader("X-RateLimit-Remaining"));
            assertNotNull(chain.getRequest());
        }

        MockHttpServletRequest blockedReq = new MockHttpServletRequest("POST", "/api/auth/login");
        blockedReq.setContextPath("/api");
        blockedReq.setServletPath("/auth/login");
        blockedReq.addHeader("X-Forwarded-For", "203.0.113.10, 10.0.0.1");
        MockHttpServletResponse blockedRes = new MockHttpServletResponse();
        MockFilterChain blockedChain = new MockFilterChain();

        filter.doFilter(blockedReq, blockedRes, blockedChain);

        assertEquals(429, blockedRes.getStatus());
        assertNotNull(blockedRes.getHeader("Retry-After"));
        assertEquals("0", blockedRes.getHeader("X-RateLimit-Remaining"));
        assertTrue(blockedRes.getContentAsString().contains("\"status\":429"));
        assertNull(blockedChain.getRequest());

        // IP khác không bị ảnh hưởng
        MockHttpServletRequest otherIpReq = new MockHttpServletRequest("POST", "/api/auth/login");
        otherIpReq.setContextPath("/api");
        otherIpReq.setServletPath("/auth/login");
        otherIpReq.addHeader("X-Forwarded-For", "203.0.113.99");
        MockHttpServletResponse otherIpRes = new MockHttpServletResponse();
        MockFilterChain otherIpChain = new MockFilterChain();

        filter.doFilter(otherIpReq, otherIpRes, otherIpChain);
        assertEquals(200, otherIpRes.getStatus());
        assertNotNull(otherIpChain.getRequest());
    }

    @Test
    void throttlesAiRoutesPerAuthenticatedUserOnSameIp() throws Exception {
        authenticate("learner1@hourlink.vn");

        // User 1 gọi đủ 2 request AI qua các endpoint khác nhau
        assertEquals(200, invokePath("POST", "/ai-chat/stream", "192.168.1.5").getStatus());
        assertEquals(200, invokePath("POST", "/assignments/ai/generate", "192.168.1.5").getStatus());
        assertEquals(
                429,
                invokePath("POST", "/assignments/11111111-1111-1111-1111-111111111111/submissions/22222222-2222-2222-2222-222222222222/ai-suggest-grade", "192.168.1.5")
                        .getStatus());

        // User 2 cùng IP vẫn dùng bình thường
        authenticate("learner2@hourlink.vn");
        MockHttpServletResponse user2Res = invokePath("POST", "/assignments/ai/generate", "192.168.1.5");
        assertEquals(200, user2Res.getStatus());
        assertEquals("1", user2Res.getHeader("X-RateLimit-Remaining"));
    }

    @Test
    void bypassesHealthCheckNonThrottledRoutesOptionsAndWhenDisabled() throws Exception {
        for (int i = 0; i < 5; i++) {
            MockHttpServletResponse healthRes = invokePath("GET", "/actuator/health", "10.0.0.5");
            assertEquals(200, healthRes.getStatus());
            assertNull(healthRes.getHeader("X-RateLimit-Limit"));

            MockHttpServletResponse skillRes = invokePath("GET", "/skill/categories", "10.0.0.5");
            assertEquals(200, skillRes.getStatus());
            assertNull(skillRes.getHeader("X-RateLimit-Limit"));
        }

        MockHttpServletResponse optionsRes = invokePath("OPTIONS", "/auth/login", "10.0.0.5");
        assertEquals(200, optionsRes.getStatus());
        assertNull(optionsRes.getHeader("X-RateLimit-Limit"));

        properties.setEnabled(false);
        for (int i = 0; i < 5; i++) {
            MockHttpServletResponse authRes = invokePath("POST", "/auth/login", "10.0.0.5");
            assertEquals(200, authRes.getStatus());
            assertNull(authRes.getHeader("X-RateLimit-Limit"));
        }
    }

    private void authenticate(String email) {
        var auth = new UsernamePasswordAuthenticationToken(
                email, null, AuthorityUtils.createAuthorityList("ROLE_USER"));
        SecurityContextHolder.getContext().setAuthentication(auth);
    }

    private MockHttpServletResponse invokePath(String method, String servletPath, String remoteAddr) throws Exception {
        MockHttpServletRequest req = new MockHttpServletRequest(method, "/api" + servletPath);
        req.setContextPath("/api");
        req.setServletPath(servletPath);
        req.setRemoteAddr(remoteAddr);
        MockHttpServletResponse res = new MockHttpServletResponse();
        filter.doFilter(req, res, new MockFilterChain());
        return res;
    }
}
