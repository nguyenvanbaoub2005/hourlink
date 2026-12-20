package com.hourlink.assignment.dto.request;

import com.hourlink.assignment.enums.AssignmentType;
import jakarta.validation.constraints.Size;
import lombok.*;
import lombok.experimental.FieldDefaults;

import java.util.UUID;

/**
 * Yêu cầu AI gợi ý đề bài tập và barem chấm điểm cho mentor.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
@FieldDefaults(level = AccessLevel.PRIVATE)
public class AiGenerateAssignmentRequest {

    /** Optional: ID buổi hẹn để BE lấy chính xác ngữ cảnh kỹ năng & kiểm tra quyền mentor */
    UUID appointmentId;

    @Size(max = 180, message = "Tên kỹ năng quá dài")
    String skillTitle;

    @Size(max = 100, message = "Tên danh mục quá dài")
    String categoryName;

    AssignmentType assignmentType;

    /** Mức độ bài tập: BASIC | INTERMEDIATE | ADVANCED */
    @Size(max = 20)
    String difficulty;

    /** Trọng tâm hoặc yêu cầu thêm do mentor nhập */
    @Size(max = 500, message = "Ghi chú trọng tâm tối đa 500 ký tự")
    String focusNotes;

    /** Có tạo kèm barem chấm điểm 3-4 tiêu chí hay chỉ chấm điểm tổng */
    Boolean includeBarem;
}
