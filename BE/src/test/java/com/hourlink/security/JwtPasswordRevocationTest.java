package com.hourlink.security;

import com.hourlink.auth.dto.request.IntrospectRequest;
import com.hourlink.auth.dto.request.RefreshRequest;
import com.hourlink.auth.repository.InvalidatedTokenRepository;
import com.hourlink.auth.service.AuthService;
import com.hourlink.common.exception.AppException;
import com.hourlink.common.exception.ErrorCode;
import com.hourlink.user.entity.User;
import com.hourlink.user.enums.UserType;
import com.hourlink.user.repository.RoleRepository;
import com.hourlink.user.repository.UserRepository;
import com.hourlink.user.repository.UserRoleRepository;
import com.hourlink.wallet.service.WalletService;
import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.JWSHeader;
import com.nimbusds.jose.JWSObject;
import com.nimbusds.jose.Payload;
import com.nimbusds.jose.crypto.MACSigner;
import com.nimbusds.jwt.JWTClaimsSet;
import com.nimbusds.jwt.SignedJWT;
import jakarta.servlet.FilterChain;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.Instant;
import java.util.Date;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class JwtPasswordRevocationTest {

    private static final String SIGNER_KEY =
            "hourlink-test-secret-key-for-hs512-password-revocation-tests-1234567890";

    private UserRepository userRepository;
    private InvalidatedTokenRepository invalidatedTokenRepository;
    private UserRoleRepository userRoleRepository;
    private AuthService authService;
    private JwtFilter jwtFilter;

    @BeforeEach
    void setUp() {
        userRepository = mock(UserRepository.class);
        invalidatedTokenRepository = mock(InvalidatedTokenRepository.class);
        userRoleRepository = mock(UserRoleRepository.class);

        authService = new AuthService(
                userRepository,
                invalidatedTokenRepository,
                mock(PasswordEncoder.class),
                mock(RoleRepository.class),
                userRoleRepository,
                mock(WalletService.class));
        ReflectionTestUtils.setField(authService, "SIGNER_KEY", SIGNER_KEY);
        ReflectionTestUtils.setField(authService, "VALID_DURATION", 3600L);
        ReflectionTestUtils.setField(authService, "REFRESHABLE_DURATION", 86400L);

        jwtFilter = new JwtFilter(authService, userRepository);
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    private String signToken(String email, String type, Instant issuedAt) throws Exception {
        JWTClaimsSet claims = new JWTClaimsSet.Builder()
                .subject(email)
                .issuer("hourlink.vn")
                .issueTime(Date.from(issuedAt))
                .expirationTime(Date.from(issuedAt.plusSeconds(3600)))
                .jwtID(UUID.randomUUID().toString())
                .claim("type", type)
                .claim("iatMs", issuedAt.toEpochMilli())
                .build();
        JWSObject jws = new JWSObject(new JWSHeader(JWSAlgorithm.HS512), new Payload(claims.toJSONObject()));
        jws.sign(new MACSigner(SIGNER_KEY.getBytes()));
        return jws.serialize();
    }

    @Test
    void jwtFilterRejectsTokenIssuedBeforePasswordChangeAndAllowsNewerToken() throws Exception {
        String email = "member@hourlink.vn";
        Instant passwordChangedAt = Instant.now();
        User user = User.builder()
                .email(email)
                .fullName("Member")
                .passwordHash("hash")
                .userType(UserType.individual)
                .passwordChangedAt(passwordChangedAt)
                .build();
        user.setId(UUID.randomUUID());

        when(userRepository.findByEmail(email)).thenReturn(Optional.of(user));
        when(invalidatedTokenRepository.existsById(anyString())).thenReturn(false);
        when(userRoleRepository.findRoleCodesByUserId(user.getId())).thenReturn(List.of("ROLE_USER"));

        // Token cũ (trước passwordChangedAt 50ms) -> bị từ chối
        String oldToken = signToken(email, "access", passwordChangedAt.minusMillis(50));
        MockHttpServletRequest oldReq = new MockHttpServletRequest("GET", "/wallet");
        oldReq.setServletPath("/wallet");
        oldReq.addHeader("Authorization", "Bearer " + oldToken);
        jwtFilter.doFilterInternal(oldReq, new MockHttpServletResponse(), mock(FilterChain.class));
        assertNull(SecurityContextHolder.getContext().getAuthentication());

        // Token mới (sau passwordChangedAt 50ms) -> được chấp nhận ngay cả trong cùng 1 giây!
        String newToken = signToken(email, "access", passwordChangedAt.plusMillis(50));
        MockHttpServletRequest newReq = new MockHttpServletRequest("GET", "/wallet");
        newReq.setServletPath("/wallet");
        newReq.addHeader("Authorization", "Bearer " + newToken);
        jwtFilter.doFilterInternal(newReq, new MockHttpServletResponse(), mock(FilterChain.class));
        assertNotNull(SecurityContextHolder.getContext().getAuthentication());
        assertEquals(email, SecurityContextHolder.getContext().getAuthentication().getName());
    }

    @Test
    void introspectAndRefreshRejectTokensIssuedBeforePasswordChange() throws Exception {
        String email = "member@hourlink.vn";
        Instant passwordChangedAt = Instant.now();
        User user = User.builder()
                .email(email)
                .fullName("Member")
                .passwordHash("hash")
                .passwordChangedAt(passwordChangedAt)
                .build();
        user.setId(UUID.randomUUID());

        when(userRepository.findByEmail(email)).thenReturn(Optional.of(user));
        when(invalidatedTokenRepository.existsById(anyString())).thenReturn(false);

        String oldAccess = signToken(email, "access", passwordChangedAt.minusMillis(10));
        String oldRefresh = signToken(email, "refresh", passwordChangedAt.minusMillis(10));

        assertFalse(authService.introspect(new IntrospectRequest(oldAccess)).isValid());

        AppException refreshEx = assertThrows(
                AppException.class,
                () -> authService.refreshToken(new RefreshRequest(oldRefresh)));
        assertEquals(ErrorCode.TOKEN_INVALID, refreshEx.getErrorCode());

        // Xác nhận SignedJWT parse bình thường cho helper
        assertTrue(authService.isTokenRevokedByPasswordChange(SignedJWT.parse(oldAccess), user));
    }
}
