package com.hourlink.user.entity;

import com.hourlink.common.entity.BaseEntity;
import jakarta.persistence.*;
import lombok.*;
import lombok.experimental.FieldDefaults;

import java.time.LocalTime;

/**
 * UserAvailabilitySlot — Khung giờ rảnh lặp lại hàng tuần của người dùng.
 * dayOfWeek tuân theo chuẩn ISO-8601: 1 (Thứ 2) .. 7 (Chủ nhật).
 */
@Entity
@Table(name = "user_availability_slot", indexes = {
        @Index(name = "idx_availability_user_day", columnList = "user_id,day_of_week")
})
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE)
public class UserAvailabilitySlot extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "user_id", nullable = false)
    User user;

    /** 1 = Thứ 2, ..., 7 = Chủ nhật (ISO-8601) */
    @Column(name = "day_of_week", nullable = false)
    Integer dayOfWeek;

    @Column(name = "start_time", nullable = false)
    LocalTime startTime;

    @Column(name = "end_time", nullable = false)
    LocalTime endTime;

    @Column(name = "is_active", nullable = false)
    @Builder.Default
    Boolean isActive = true;
}
