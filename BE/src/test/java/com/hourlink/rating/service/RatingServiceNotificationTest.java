package com.hourlink.rating.service;

import com.hourlink.appointment.entity.Appointment;
import com.hourlink.appointment.enums.AppointmentStatus;
import com.hourlink.appointment.repository.AppointmentRepository;
import com.hourlink.notification.enums.NotificationType;
import com.hourlink.notification.service.NotificationService;
import com.hourlink.rating.dto.request.RatingRequest;
import com.hourlink.rating.entity.Rating;
import com.hourlink.rating.repository.RatingRepository;
import com.hourlink.user.entity.User;
import com.hourlink.user.repository.BadgeRepository;
import com.hourlink.user.repository.UserBadgeRepository;
import com.hourlink.user.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class RatingServiceNotificationTest {

    @Mock RatingRepository ratingRepository;
    @Mock AppointmentRepository appointmentRepository;
    @Mock UserRepository userRepository;
    @Mock BadgeRepository badgeRepository;
    @Mock UserBadgeRepository userBadgeRepository;
    @Mock NotificationService notificationService;

    private RatingService service;

    @BeforeEach
    void setUp() {
        service = new RatingService(
                ratingRepository,
                appointmentRepository,
                userRepository,
                badgeRepository,
                userBadgeRepository,
                notificationService);
    }

    @Test
    void submitRating_createsRealtimeNewRatingNotificationForReviewee() {
        User reviewer = user("Ngọc", "ngoc@hourlink.vn");
        User reviewee = user("Khoa", "khoa@hourlink.vn");
        UUID appointmentId = UUID.randomUUID();
        Appointment appointment = Appointment.builder()
                .provider(reviewee)
                .receiver(reviewer)
                .status(AppointmentStatus.COMPLETED)
                .build();
        appointment.setId(appointmentId);

        when(userRepository.findByEmail(reviewer.getEmail())).thenReturn(Optional.of(reviewer));
        when(appointmentRepository.findById(appointmentId)).thenReturn(Optional.of(appointment));
        when(ratingRepository.existsByAppointmentIdAndReviewerId(appointmentId, reviewer.getId())).thenReturn(false);
        when(userRepository.findById(reviewee.getId())).thenReturn(Optional.of(reviewee));
        when(ratingRepository.save(any(Rating.class))).thenAnswer(inv -> {
            Rating r = inv.getArgument(0);
            r.setId(UUID.randomUUID());
            return r;
        });
        when(ratingRepository.calculateAverageScoreByUserId(reviewee.getId())).thenReturn(5.0);
        when(ratingRepository.countByRevieweeId(reviewee.getId())).thenReturn(1L);

        RatingRequest req = new RatingRequest();
        req.setAppointmentId(appointmentId.toString());
        req.setRevieweeId(reviewee.getId().toString());
        req.setPunctualityScore(5);
        req.setAttitudeScore(5);
        req.setCommunicationScore(5);
        req.setQualityScore(5);
        req.setOverallStars(5);
        req.setComment("Buổi học rất hữu ích!");

        service.submitRating(reviewer.getEmail(), req);

        verify(notificationService).createNotification(
                eq(reviewee),
                eq(reviewer),
                eq(NotificationType.NEW_RATING),
                anyString(),
                anyString(),
                eq(appointmentId));
    }

    private User user(String fullName, String email) {
        User u = User.builder()
                .fullName(fullName)
                .email(email)
                .passwordHash("hash")
                .completedSessions(0)
                .reputationScore(0)
                .build();
        u.setId(UUID.randomUUID());
        return u;
    }
}
