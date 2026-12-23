package com.hourlink.assignment.service;

import com.hourlink.assignment.dto.response.BaremTemplateResponse;
import com.hourlink.assignment.dto.response.BaremTemplateResponse.TemplateCriterion;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.text.Normalizer;
import java.util.List;
import java.util.Locale;

/**
 * BaremTemplateProvider — Bộ 8 mẫu barem điểm (tổng = 10.00đ) và gợi ý đề bài chuẩn
 * khớp với 8 SkillCategory mặc định của HourLink (DataInitializer).
 * Hoàn toàn là dữ liệu mẫu xác định (rule-based), minh bạch cho người dùng chọn & tùy chỉnh.
 */
@Component
public class BaremTemplateProvider {

    private static BigDecimal bd(String value) {
        return new BigDecimal(value);
    }

    public List<BaremTemplateResponse> getAllTemplates() {
        return List.of(
                programmingTemplate(null),
                languageTemplate(null),
                designTemplate(null),
                businessTemplate(null),
                educationTemplate(null),
                healthTemplate(null),
                artTemplate(null),
                generalSoftSkillTemplate(null)
        );
    }

    public BaremTemplateResponse suggestTemplate(String categoryName, String skillTitle) {
        String combined = normalize((categoryName != null ? categoryName : "") + " " + (skillTitle != null ? skillTitle : ""));

        if (containsAny(combined, "lap trinh", "code", "java", "react", "python", "web", "mobile", "sql", "spring", "javascript", "typescript", "c++", "ai", "du lieu")) {
            return programmingTemplate(skillTitle);
        }
        if (containsAny(combined, "ngon ngu", "tieng anh", "ielts", "toeic", "tieng nhat", "tieng han", "tieng trung", "tieng phap", "tieng duc", "ngoai ngu", "speaking", "english")) {
            return languageTemplate(skillTitle);
        }
        if (containsAny(combined, "thiet ke", "ui", "ux", "figma", "photoshop", "illustrator", "canva", "3d", "video", "edit", "do hoa")) {
            return designTemplate(skillTitle);
        }
        if (containsAny(combined, "kinh doanh", "khoi nghiep", "tai chinh", "marketing", "ban hang", "sales", "quan tri", "ke toan")) {
            return businessTemplate(skillTitle);
        }
        if (containsAny(combined, "giao duc", "toan", "ly", "hoa", "van", "luyen thi", "gia su", "hoc thuat", "vat ly", "hoa hoc")) {
            return educationTemplate(skillTitle);
        }
        if (containsAny(combined, "suc khoe", "gym", "yoga", "dinh duong", "boi", "the thao", "chay bo", "calisthenics")) {
            return healthTemplate(skillTitle);
        }
        if (containsAny(combined, "nghe thuat", "am nhac", "hoi hoa", "guitar", "piano", "ve", "nhiep anh", "thanh nhac")) {
            return artTemplate(skillTitle);
        }
        return generalSoftSkillTemplate(skillTitle);
    }

    private BaremTemplateResponse programmingTemplate(String skillTitle) {
        String topic = topicOrDefault(skillTitle, "nội dung lập trình đã học");
        return BaremTemplateResponse.builder()
                .categoryKey("PROGRAMMING")
                .categoryName("Lập trình")
                .suggestedTitle("Bài tập thực hành: Xây dựng tính năng nhỏ với " + topic)
                .suggestedDescription(
                        "Vận dụng kiến thức từ buổi học \"" + topic + "\" để hoàn thành yêu cầu thực hành:\n"
                                + "• Tạo 1 dự án/module nhỏ chạy được đúng yêu cầu chính.\n"
                                + "• Tổ chức mã nguồn rõ ràng, xử lý các lỗi nhập liệu cơ bản.\n"
                                + "• Nộp link GitHub (hoặc nén ZIP) kèm ảnh chụp màn hình kết quả và mô tả ngắn cách làm.")
                .totalMaxScore(bd("10.00"))
                .criteria(List.of(
                        TemplateCriterion.builder().name("Đúng yêu cầu & chạy được").description("Hoàn thành đầy đủ chức năng chính, không lỗi biên dịch/runtime").maxScore(bd("4.00")).build(),
                        TemplateCriterion.builder().name("Code sạch & dễ đọc").description("Đặt tên rõ nghĩa, tách hàm/component hợp lý").maxScore(bd("2.50")).build(),
                        TemplateCriterion.builder().name("Xử lý lỗi & Edge case").description("Kiểm tra đầu vào rỗng, ngoại lệ cơ bản").maxScore(bd("1.50")).build(),
                        TemplateCriterion.builder().name("Hiểu bài & giải thích").description("Trình bày được luồng hoạt động và lý do chọn giải pháp").maxScore(bd("2.00")).build()
                ))
                .build();
    }

    private BaremTemplateResponse languageTemplate(String skillTitle) {
        String topic = topicOrDefault(skillTitle, "chủ đề giao tiếp đã học");
        return BaremTemplateResponse.builder()
                .categoryKey("LANGUAGE")
                .categoryName("Ngôn ngữ")
                .suggestedTitle("Bài thực hành giao tiếp / viết đoạn: " + topic)
                .suggestedDescription(
                        "Áp dụng từ vựng và cấu trúc trong buổi \"" + topic + "\":\n"
                                + "• Viết đoạn hội thoại (6–8 lượt) hoặc đoạn văn khoảng 150 từ sử dụng ít nhất 5 cấu trúc đã học.\n"
                                + "• Đính kèm link ghi âm/video tự đọc (nếu luyện nói/phát âm).")
                .totalMaxScore(bd("10.00"))
                .criteria(List.of(
                        TemplateCriterion.builder().name("Phát âm & Ngữ điệu").description("Phát âm rõ ràng, nhấn trọng âm và ngữ điệu tự nhiên").maxScore(bd("3.00")).build(),
                        TemplateCriterion.builder().name("Ngữ pháp & Từ vựng").description("Dùng đúng cấu trúc và từ vựng đã học").maxScore(bd("3.00")).build(),
                        TemplateCriterion.builder().name("Độ trôi chảy & Phản xạ").description("Diễn đạt mạch lạc, ít ngập ngừng").maxScore(bd("2.50")).build(),
                        TemplateCriterion.builder().name("Đúng ngữ cảnh").description("Nội dung phù hợp tình huống giao tiếp thực tế").maxScore(bd("1.50")).build()
                ))
                .build();
    }

    private BaremTemplateResponse designTemplate(String skillTitle) {
        String topic = topicOrDefault(skillTitle, "kỹ năng thiết kế đã học");
        return BaremTemplateResponse.builder()
                .categoryKey("DESIGN")
                .categoryName("Thiết kế")
                .suggestedTitle("Bài thực hành thiết kế sản phẩm: " + topic)
                .suggestedDescription(
                        "Hoàn thiện 1 sản phẩm thiết kế ngắn dựa trên buổi \"" + topic + "\":\n"
                                + "• Nộp ảnh xuất bản (PNG/PDF) hoặc link Figma/Canva.\n"
                                + "• Ghi chú ngắn về bảng màu, font chữ và ý đồ bố cục.")
                .totalMaxScore(bd("10.00"))
                .criteria(List.of(
                        TemplateCriterion.builder().name("Bố cục & Thẩm mỹ").description("Cân đối khoảng trắng, màu sắc và phân cấp thị giác").maxScore(bd("3.00")).build(),
                        TemplateCriterion.builder().name("Đúng yêu cầu / Brief").description("Đáp ứng đầy đủ mục tiêu và nội dung đề bài").maxScore(bd("2.50")).build(),
                        TemplateCriterion.builder().name("Tính ứng dụng / UX").description("Dễ nhìn, dễ sử dụng với người xem thực tế").maxScore(bd("2.50")).build(),
                        TemplateCriterion.builder().name("Sáng tạo & Độ hoàn thiện").description("Chi tiết chỉn chu, có điểm nhấn riêng").maxScore(bd("2.00")).build()
                ))
                .build();
    }

    private BaremTemplateResponse businessTemplate(String skillTitle) {
        String topic = topicOrDefault(skillTitle, "chủ đề kinh doanh đã học");
        return BaremTemplateResponse.builder()
                .categoryKey("BUSINESS")
                .categoryName("Kinh doanh")
                .suggestedTitle("Bài tập phân tích tình huống: " + topic)
                .suggestedDescription(
                        "Xây dựng bản đề xuất ngắn (1–2 trang hoặc slide) cho chủ đề \"" + topic + "\":\n"
                                + "• Nêu rõ mục tiêu, đối tượng khách hàng và phương án triển khai.\n"
                                + "• Đưa ra các con số ước tính cơ bản và rủi ro cần lưu ý.")
                .totalMaxScore(bd("10.00"))
                .criteria(List.of(
                        TemplateCriterion.builder().name("Tính logic & Số liệu").description("Lập luận chặt chẽ, dẫn chứng/số liệu có cơ sở").maxScore(bd("3.00")).build(),
                        TemplateCriterion.builder().name("Tính khả thi thực tế").description("Kế hoạch triển khai rõ bước, phù hợp nguồn lực").maxScore(bd("3.00")).build(),
                        TemplateCriterion.builder().name("Cấu trúc & Trình bày").description("Rõ ràng, súc tích, dễ theo dõi").maxScore(bd("2.00")).build(),
                        TemplateCriterion.builder().name("Ý tưởng khác biệt").description("Có điểm nhấn tạo giá trị nổi bật").maxScore(bd("2.00")).build()
                ))
                .build();
    }

    private BaremTemplateResponse educationTemplate(String skillTitle) {
        String topic = topicOrDefault(skillTitle, "chuyên đề đã học");
        return BaremTemplateResponse.builder()
                .categoryKey("EDUCATION")
                .categoryName("Giáo dục")
                .suggestedTitle("Bài tập vận dụng sau buổi học: " + topic)
                .suggestedDescription(
                        "Hoàn thành các câu hỏi/bài toán ôn tập cho chuyên đề \"" + topic + "\":\n"
                                + "• Trình bày đầy đủ các bước giải (có thể chụp ảnh bài viết tay rõ nét hoặc nộp PDF).\n"
                                + "• Ghi chú lại bước nào bạn còn phân vân để người hướng dẫn giải đáp thêm.")
                .totalMaxScore(bd("10.00"))
                .criteria(List.of(
                        TemplateCriterion.builder().name("Kết quả chính xác").description("Đáp án cuối cùng đúng yêu cầu đề bài").maxScore(bd("4.00")).build(),
                        TemplateCriterion.builder().name("Phương pháp & Các bước giải").description("Áp dụng đúng công thức/định lý, lập luận hợp lý").maxScore(bd("3.50")).build(),
                        TemplateCriterion.builder().name("Trình bày rõ ràng").description("Sạch đẹp, dễ theo dõi từng bước").maxScore(bd("2.50")).build()
                ))
                .build();
    }

    private BaremTemplateResponse healthTemplate(String skillTitle) {
        String topic = topicOrDefault(skillTitle, "bài tập đã hướng dẫn");
        return BaremTemplateResponse.builder()
                .categoryKey("HEALTH")
                .categoryName("Sức khỏe")
                .suggestedTitle("Nhật ký thực hành kỹ thuật: " + topic)
                .suggestedDescription(
                        "Tự thực hành bài tập \"" + topic + "\" theo hướng dẫn trong buổi hẹn:\n"
                                + "• Ghi lại số hiệp/thời gian tập và cảm nhận cơ thể.\n"
                                + "• Đính kèm ảnh/link video ngắn góc nghiêng để người hướng dẫn chỉnh tư thế.")
                .totalMaxScore(bd("10.00"))
                .criteria(List.of(
                        TemplateCriterion.builder().name("Đúng kỹ thuật / Tư thế").description("Động tác đúng biên độ và điểm tập trung").maxScore(bd("4.00")).build(),
                        TemplateCriterion.builder().name("An toàn & Kiểm soát").description("Nhịp thở đều, kiểm soát tốt, tránh chấn thương").maxScore(bd("3.00")).build(),
                        TemplateCriterion.builder().name("Hoàn thành đủ khối lượng").description("Thực hiện đủ bài tập và ghi nhận nghiêm túc").maxScore(bd("3.00")).build()
                ))
                .build();
    }

    private BaremTemplateResponse artTemplate(String skillTitle) {
        String topic = topicOrDefault(skillTitle, "kỹ năng nghệ thuật đã học");
        return BaremTemplateResponse.builder()
                .categoryKey("ART")
                .categoryName("Nghệ thuật")
                .suggestedTitle("Bài thực hành tác phẩm ngắn: " + topic)
                .suggestedDescription(
                        "Thực hành 1 đoạn nhạc/bức phác thảo/tác phẩm nhỏ theo nội dung \"" + topic + "\":\n"
                                + "• Nộp ảnh chụp tác phẩm hoặc link video/ghi âm tự thực hiện.\n"
                                + "• Chia sẻ ngắn phần bạn thấy ưng ý nhất và phần còn gặp khó khăn.")
                .totalMaxScore(bd("10.00"))
                .criteria(List.of(
                        TemplateCriterion.builder().name("Kỹ thuật thể hiện").description("Đúng thao tác, đường nét hoặc kỹ thuật nền tảng").maxScore(bd("3.50")).build(),
                        TemplateCriterion.builder().name("Nhịp điệu / Bố cục").description("Giữ vững nhịp phách hoặc tỷ lệ bố cục hài hòa").maxScore(bd("3.00")).build(),
                        TemplateCriterion.builder().name("Cảm xúc & Sáng tạo").description("Thể hiện được sắc thái và cá tính riêng").maxScore(bd("2.00")).build(),
                        TemplateCriterion.builder().name("Độ hoàn thiện").description("Tác phẩm trọn vẹn, chỉn chu").maxScore(bd("1.50")).build()
                ))
                .build();
    }

    private BaremTemplateResponse generalSoftSkillTemplate(String skillTitle) {
        String topic = topicOrDefault(skillTitle, "kỹ năng buổi học");
        return BaremTemplateResponse.builder()
                .categoryKey("GENERAL")
                .categoryName("Khác / Kỹ năng mềm")
                .suggestedTitle("Bài tập vận dụng thực tế: " + topic)
                .suggestedDescription(
                        "Sau buổi trao đổi \"" + topic + "\", hãy hoàn thành bài tập sau:\n"
                                + "• Tóm tắt 3 điểm cốt lõi bạn rút ra từ buổi học.\n"
                                + "• Trình bày cách bạn áp dụng vào 1 tình huống cụ thể (có thể kèm link video/slide hoặc file minh chứng).")
                .totalMaxScore(bd("10.00"))
                .criteria(List.of(
                        TemplateCriterion.builder().name("Nội dung & Vận dụng").description("Bám sát kiến thức buổi học, giải pháp thực tế").maxScore(bd("4.00")).build(),
                        TemplateCriterion.builder().name("Giao tiếp & Diễn đạt").description("Cấu trúc rõ ràng, ngôn từ mạch lạc").maxScore(bd("3.00")).build(),
                        TemplateCriterion.builder().name("Tư duy & Sự tự tin").description("Chủ động phân tích, đúc kết bài học riêng").maxScore(bd("3.00")).build()
                ))
                .build();
    }

    private static String topicOrDefault(String raw, String fallback) {
        return (raw != null && !raw.isBlank()) ? raw.trim() : fallback;
    }

    private static boolean containsAny(String normalized, String... keywords) {
        for (String kw : keywords) {
            if (normalized.contains(kw)) return true;
        }
        return false;
    }

    private static String normalize(String text) {
        String decomposed = Normalizer.normalize(text.toLowerCase(Locale.ROOT), Normalizer.Form.NFD);
        return decomposed.replaceAll("\\p{M}", "").replace('đ', 'd').replaceAll("[^a-z0-9+ ]", " ");
    }
}
