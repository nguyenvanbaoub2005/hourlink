package com.hourlink.security;

import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;

import static org.junit.jupiter.api.Assertions.*;

class RateLimitServiceTest {

    private static final class MutableClock extends Clock {
        private Instant current;

        MutableClock(Instant initial) {
            this.current = initial;
        }

        void advanceSeconds(long seconds) {
            this.current = this.current.plusSeconds(seconds);
        }

        @Override
        public ZoneId getZone() {
            return ZoneOffset.UTC;
        }

        @Override
        public Clock withZone(ZoneId zone) {
            return this;
        }

        @Override
        public Instant instant() {
            return current;
        }
    }

    @Test
    void allowsUpToLimitAndBlocksSubsequentRequests() {
        RateLimitProperties props = new RateLimitProperties();
        MutableClock clock = new MutableClock(Instant.parse("2026-12-22T00:00:00Z"));
        RateLimitService service = new RateLimitService(props, clock);

        var first = service.check("auth:1.2.3.4", 3, 60);
        var second = service.check("auth:1.2.3.4", 3, 60);
        var third = service.check("auth:1.2.3.4", 3, 60);
        var fourth = service.check("auth:1.2.3.4", 3, 60);

        assertTrue(first.allowed());
        assertEquals(2, first.remaining());
        assertTrue(second.allowed());
        assertEquals(1, second.remaining());
        assertTrue(third.allowed());
        assertEquals(0, third.remaining());

        assertFalse(fourth.allowed());
        assertEquals(0, fourth.remaining());
        assertEquals(60, fourth.retryAfterSeconds());
    }

    @Test
    void resetsCounterAfterWindowExpires() {
        RateLimitProperties props = new RateLimitProperties();
        MutableClock clock = new MutableClock(Instant.parse("2026-12-22T00:00:00Z"));
        RateLimitService service = new RateLimitService(props, clock);

        assertTrue(service.check("ai:user:a@hourlink.vn", 2, 30).allowed());
        assertTrue(service.check("ai:user:a@hourlink.vn", 2, 30).allowed());
        assertFalse(service.check("ai:user:a@hourlink.vn", 2, 30).allowed());

        clock.advanceSeconds(31);

        var afterReset = service.check("ai:user:a@hourlink.vn", 2, 30);
        assertTrue(afterReset.allowed());
        assertEquals(1, afterReset.remaining());
    }

    @Test
    void isolatesDifferentKeys() {
        RateLimitProperties props = new RateLimitProperties();
        MutableClock clock = new MutableClock(Instant.parse("2026-12-22T00:00:00Z"));
        RateLimitService service = new RateLimitService(props, clock);

        assertTrue(service.check("auth:10.0.0.1", 1, 60).allowed());
        assertFalse(service.check("auth:10.0.0.1", 1, 60).allowed());
        assertTrue(service.check("auth:10.0.0.2", 1, 60).allowed());
    }

    @Test
    void sweepsExpiredKeysWhenMaxTrackedKeysReached() {
        RateLimitProperties props = new RateLimitProperties();
        props.setMaxTrackedKeys(3);
        MutableClock clock = new MutableClock(Instant.parse("2026-12-22T00:00:00Z"));
        RateLimitService service = new RateLimitService(props, clock);

        service.check("k1", 5, 10);
        service.check("k2", 5, 10);
        service.check("k3", 5, 10);
        clock.advanceSeconds(11);

        service.check("k4", 5, 10);
        assertEquals(1, service.trackedKeyCount());
    }
}
