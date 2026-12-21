package com.hourlink.auth.controller;

import com.hourlink.auth.dto.request.ForgotPasswordRequest;
import com.hourlink.auth.dto.request.IntrospectRequest;
import com.hourlink.auth.dto.request.LoginRequest;
import com.hourlink.auth.dto.request.LogoutRequest;
import com.hourlink.auth.dto.request.RefreshRequest;
import com.hourlink.auth.dto.request.RegisterRequest;
import com.hourlink.auth.dto.request.ResetPasswordRequest;
import com.hourlink.auth.dto.request.SocialLoginRequest;
import com.hourlink.auth.dto.request.VerifyOtpRequest;
import com.hourlink.auth.dto.response.AuthResponse;
import com.hourlink.auth.dto.response.ForgotPasswordResponse;
import com.hourlink.auth.dto.response.IntrospectResponse;
import com.hourlink.auth.dto.response.VerifyOtpResponse;
import com.hourlink.auth.service.AuthService;
import com.hourlink.auth.service.PasswordResetService;
import com.hourlink.common.response.ApiResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import lombok.experimental.FieldDefaults;
import org.springframework.web.bind.annotation.*;

@Tag(name = "Authentication")
@RestController
@RequestMapping("/auth")
@RequiredArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE, makeFinal = true)
public class AuthController {

    AuthService authService;
    PasswordResetService passwordResetService;

    @PostMapping("/login")
    public ApiResponse<AuthResponse> authenticate(@RequestBody @Valid LoginRequest request) {
        var result = authService.authenticate(request);
        return ApiResponse.success(result);
    }

    @PostMapping("/register")
    public ApiResponse<AuthResponse> register(@RequestBody @Valid RegisterRequest request) {
        var result = authService.register(request);
        return ApiResponse.success(result);
    }

    @PostMapping("/social-login")
    public ApiResponse<AuthResponse> socialLogin(@RequestBody @Valid SocialLoginRequest request) {
        var result = authService.socialLogin(request);
        return ApiResponse.success(result);
    }

    @PostMapping("/introspect")
    public ApiResponse<IntrospectResponse> introspect(@RequestBody IntrospectRequest request) {
        var result = authService.introspect(request);
        return ApiResponse.success(result);
    }

    @PostMapping("/refresh")
    public ApiResponse<AuthResponse> refreshToken(@RequestBody RefreshRequest request) {
        var result = authService.refreshToken(request);
        return ApiResponse.success(result);
    }

    @PostMapping("/logout")
    public ApiResponse<Void> logout(@RequestBody LogoutRequest request) {
        authService.logout(request);
        return ApiResponse.success(null);
    }

    @Operation(summary = "Gửi mã OTP 6 chữ số đặt lại mật khẩu qua email")
    @PostMapping("/forgot-password")
    public ApiResponse<ForgotPasswordResponse> forgotPassword(
            @RequestBody @Valid ForgotPasswordRequest request) {
        return ApiResponse.success(
                "Mã OTP đã được gửi đến email của bạn",
                passwordResetService.requestPasswordReset(request));
    }

    @Operation(summary = "Xác minh mã OTP đặt lại mật khẩu và cấp resetToken ngắn hạn")
    @PostMapping("/verify-otp")
    public ApiResponse<VerifyOtpResponse> verifyOtp(
            @RequestBody @Valid VerifyOtpRequest request) {
        return ApiResponse.success(
                "Xác minh OTP thành công",
                passwordResetService.verifyPasswordResetOtp(request));
    }

    @Operation(summary = "Đặt lại mật khẩu mới và thu hồi toàn bộ JWT cũ")
    @PostMapping("/reset-password")
    public ApiResponse<Void> resetPassword(
            @RequestBody @Valid ResetPasswordRequest request) {
        passwordResetService.resetPassword(request);
        return ApiResponse.success(
                "Đặt lại mật khẩu thành công. Các phiên đăng nhập cũ đã được đăng xuất.", null);
    }
}
