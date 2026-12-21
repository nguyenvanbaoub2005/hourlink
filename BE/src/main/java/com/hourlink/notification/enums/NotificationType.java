package com.hourlink.notification.enums;

/**
 * NotificationType — Phân loại thông báo trong HourLink.
 */
public enum NotificationType {
    /** Nhận được lời mời hỗ trợ mới */
    INVITATION_RECEIVED,

    /** Lời mời của bạn được chấp nhận */
    INVITATION_ACCEPTED,

    /** Lời mời của bạn bị từ chối */
    INVITATION_REJECTED,

    /** Người nhận đề xuất đổi thời gian */
    INVITATION_RESCHEDULED,

    /** Người gửi đồng ý với thời gian mới do người nhận đề xuất */
    INVITATION_RESCHEDULE_ACCEPTED,

    /** Người gửi chưa đồng ý và yêu cầu người nhận chọn lại thời gian */
    INVITATION_RESCHEDULE_REJECTED,

    /** Lời mời bị hủy bởi người gửi */
    INVITATION_CANCELLED,

    /** Có tin nhắn mới trong cuộc trò chuyện */
    NEW_MESSAGE,

    /** Người kia đề xuất đổi lịch ngay trong cuộc trò chuyện */
    CHAT_RESCHEDULE_PROPOSED,

    /** Lịch hẹn sắp đến */
    APPOINTMENT_REMINDER,

    /** Có đánh giá mới */
    NEW_RATING,

    /** Tạo lịch hẹn mới */
    APPOINTMENT_CREATED,

    /** Xác nhận lịch hẹn */
    APPOINTMENT_CONFIRMED,

    /** Hủy lịch hẹn */
    APPOINTMENT_CANCELLED,

    /** Đổi lịch hẹn */
    APPOINTMENT_RESCHEDULED,

    /** Hoàn thành lịch hẹn */
    APPOINTMENT_COMPLETED,

    /** Buổi hẹn phát sinh tranh chấp */
    APPOINTMENT_DISPUTED,

    /** Quản trị viên đã phân xử tranh chấp buổi hẹn */
    APPOINTMENT_DISPUTE_RESOLVED,

    /** Người dùng được xác nhận tham gia hoạt động và cộng Time Credit */
    COMMUNITY_CREDIT_AWARDED,

    /** Quản trị viên điều chỉnh số dư Time Credit của người dùng */
    WALLET_ADJUSTED,

    /** Tổ chức đánh dấu người đăng ký vắng mặt */
    COMMUNITY_PARTICIPANT_ABSENT,

    /** Tổ chức hủy hoạt động cộng đồng */
    COMMUNITY_ACTIVITY_CANCELLED,

    /** Tổ chức đang theo dõi tạo hoạt động cộng đồng mới */
    COMMUNITY_NEW_ACTIVITY,

    /** Mentor giao bài tập mới cho buổi học */
    ASSIGNMENT_ASSIGNED,

    /** Học viên nộp bài tập (hoặc nộp lại) */
    ASSIGNMENT_SUBMITTED,

    /** Mentor đã chấm điểm hoặc cập nhật lại điểm bài tập */
    ASSIGNMENT_GRADED,

    /** Mentor gia hạn hạn nộp hoặc cấp thêm lượt nộp bài */
    ASSIGNMENT_DEADLINE_EXTENDED,

    /** Nhắc bài tập sắp đến hạn nộp (trước 24h hoặc 2h) */
    ASSIGNMENT_DUE_SOON,

    /** Thông báo bài tập đã quá hạn nộp */
    ASSIGNMENT_OVERDUE,

    /** Thông báo toàn hệ thống do Quản trị viên gửi */
    SYSTEM_BROADCAST,
}
