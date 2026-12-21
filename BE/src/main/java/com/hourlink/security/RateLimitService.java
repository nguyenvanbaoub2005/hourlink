package com.hourlink.security;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.time.Clock;
import java.util.Iterator;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * RateLimitService — Bộ đếm fixed-window gọn nhẹ trong bộ nhớ, an toàn đa luồng.
 * Hỗ trợ dọn dẹp các cửa sổ hết hạn để giới hạn dung lượng RAM.
 */
@Service
public class RateLimitService {

    private static final int CLEANUP_INTERVAL = 256;

    private final RateLimitProperties properties;
    private final Clock clock;
    private final ConcurrentHashMap<String, WindowBucket> buckets = new ConcurrentHashMap<>();
    private final AtomicInteger checkCounter = new AtomicInteger();

    @Autowired
    public RateLimitService(RateLimitProperties properties) {
        this(properties, Clock.systemUTC());
    }

    RateLimitService(RateLimitProperties properties, Clock clock) {
        this.properties = properties;
        this.clock = clock;
    }

    public RateLimitDecision check(String key, int maxRequests, long windowSeconds) {
        long nowMillis = clock.millis();
        long safeWindowSeconds = Math.max(1L, windowSeconds);
        long windowMillis = safeWindowSeconds * 1000L;
        int safeLimit = Math.max(1, maxRequests);

        maybeCleanup(nowMillis);

        WindowBucket bucket = buckets.compute(key, (k, existing) -> {
            if (existing == null || nowMillis >= existing.resetAtMillis) {
                return new WindowBucket(nowMillis + windowMillis, 1);
            }
            existing.count++;
            return existing;
        });

        int count;
        long resetAtMillis;
        synchronized (bucket) {
            count = bucket.count;
            resetAtMillis = bucket.resetAtMillis;
        }

        long resetEpochSeconds = (resetAtMillis + 999L) / 1000L;
        long retryAfterSeconds = Math.max(1L, (resetAtMillis - nowMillis + 999L) / 1000L);
        boolean allowed = count <= safeLimit;
        int remaining = Math.max(0, safeLimit - count);
        return new RateLimitDecision(allowed, safeLimit, remaining, resetEpochSeconds, retryAfterSeconds);
    }

    int trackedKeyCount() {
        return buckets.size();
    }

    private void maybeCleanup(long nowMillis) {
        int calls = checkCounter.incrementAndGet();
        int maxKeys = Math.max(1, properties.getMaxTrackedKeys());
        boolean forceSweep = buckets.size() >= maxKeys;
        if (!forceSweep && calls % CLEANUP_INTERVAL != 0) {
            return;
        }

        Iterator<Map.Entry<String, WindowBucket>> iterator = buckets.entrySet().iterator();
        while (iterator.hasNext()) {
            Map.Entry<String, WindowBucket> entry = iterator.next();
            WindowBucket bucket = entry.getValue();
            if (nowMillis >= bucket.resetAtMillis) {
                iterator.remove();
            }
        }

        // Nếu vẫn vượt ngưỡng (đang bị flood nhiều IP còn hiệu lực), xóa bớt khóa cũ nhất theo iter order
        if (buckets.size() > maxKeys) {
            Iterator<String> trim = buckets.keySet().iterator();
            while (buckets.size() > maxKeys && trim.hasNext()) {
                trim.next();
                trim.remove();
            }
        }
    }

    public record RateLimitDecision(
            boolean allowed,
            int limit,
            int remaining,
            long resetEpochSeconds,
            long retryAfterSeconds
    ) {
    }

    private static final class WindowBucket {
        final long resetAtMillis;
        int count;

        WindowBucket(long resetAtMillis, int count) {
            this.resetAtMillis = resetAtMillis;
            this.count = count;
        }
    }
}
