package com.hourlink.security;

import lombok.Getter;
import lombok.Setter;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

/**
 * RateLimitProperties — Cấu hình giới hạn tần suất request cho các nhóm endpoint nhạy cảm.
 */
@Getter
@Setter
@Component
@ConfigurationProperties(prefix = "rate-limit")
public class RateLimitProperties {

    /** Bật/tắt toàn bộ rate limiting. */
    private boolean enabled = true;

    /** Số request tối đa cho /auth/** trong một cửa sổ thời gian (theo IP). */
    private int authMaxRequests = 20;

    /** Độ dài cửa sổ thời gian cho /auth/** (giây). */
    private long authWindowSeconds = 60;

    /** Số request tối đa cho endpoint AI trong một cửa sổ thời gian (theo user hoặc IP). */
    private int aiMaxRequests = 15;

    /** Độ dài cửa sổ thời gian cho endpoint AI (giây). */
    private long aiWindowSeconds = 60;

    /** Ngưỡng khóa tối đa trong bộ nhớ để tránh rò rỉ khi bị flood nhiều IP. */
    private int maxTrackedKeys = 10_000;
}
