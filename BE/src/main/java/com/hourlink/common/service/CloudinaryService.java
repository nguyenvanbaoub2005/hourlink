package com.hourlink.common.service;

import com.cloudinary.Cloudinary;
import com.cloudinary.utils.ObjectUtils;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;

/**
 * CloudinaryService — Xử lý upload và xoá file trên Cloudinary.
 * Hỗ trợ ảnh (image), video/âm thanh (video) và tài liệu (raw: pdf, docx, zip...).
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class CloudinaryService {

    private final Cloudinary cloudinary;

    /**
     * Upload một file lên Cloudinary.
     *
     * @param file   MultipartFile nhận từ request
     * @param folder Thư mục lưu trên Cloudinary (VD: "skill_attachments")
     * @return Map chứa thông tin file đã upload (url, public_id, bytes, resource_type...)
     */
    @SuppressWarnings("unchecked")
    public Map<String, Object> uploadFile(MultipartFile file, String folder) throws IOException {
        String contentType = file.getContentType() != null ? file.getContentType() : "";
        return uploadFile(file, folder, contentType.startsWith("image/"));
    }

    /**
     * Upload với loại tài nguyên đã được tầng nghiệp vụ xác thực. Cách này xử
     * lý đúng file ảnh mà thiết bị gửi lên dưới MIME application/octet-stream.
     */
    @SuppressWarnings("unchecked")
    public Map<String, Object> uploadFile(MultipartFile file, String folder,
                                          boolean isImage) throws IOException {
        return uploadMediaFile(file, folder, isImage ? "image" : "raw");
    }

    /**
     * Upload file theo resource_type tường minh ("image", "video", "raw").
     * Với "video" (gồm cả video & audio trên Cloudinary), ghi sang file tạm để
     * stream thẳng lên Cloudinary thay vì nạp toàn bộ byte[] vào RAM JVM.
     */
    @SuppressWarnings("unchecked")
    public Map<String, Object> uploadMediaFile(MultipartFile file, String folder,
                                               String resourceType) throws IOException {
        String normalizedType = resourceType != null ? resourceType.toLowerCase(Locale.ROOT) : "raw";

        if ("video".equals(normalizedType)) {
            Map<String, Object> options = ObjectUtils.asMap(
                    "folder", folder,
                    "resource_type", "video",
                    "use_filename", true,
                    "unique_filename", true,
                    "overwrite", false);
            Path tempFile = Files.createTempFile("hourlink_media_", safeSuffix(file.getOriginalFilename()));
            try {
                try (InputStream in = file.getInputStream()) {
                    Files.copy(in, tempFile, StandardCopyOption.REPLACE_EXISTING);
                }
                return (Map<String, Object>) cloudinary.uploader().upload(tempFile.toFile(), options);
            } finally {
                try {
                    Files.deleteIfExists(tempFile);
                } catch (IOException cleanupEx) {
                    log.warn("Không thể xóa tệp tạm sau khi upload Cloudinary: {}", cleanupEx.getMessage());
                }
            }
        }

        boolean isImage = "image".equals(normalizedType);
        Map<String, Object> options = isImage
                ? ObjectUtils.asMap(
                        "folder", folder,
                        "resource_type", "image",
                        "use_filename", true,
                        "unique_filename", true,
                        "overwrite", false)
                : ObjectUtils.asMap(
                        "folder", folder,
                        "resource_type", "raw",
                        // Cloudinary yêu cầu public_id của raw asset có phần mở
                        // rộng. MultipartFile được chuyển thành byte[] nên phải
                        // gắn public_id rõ ràng để URL tải xuống vẫn có .pdf/.docx/.zip.
                        "public_id", rawPublicId(file),
                        "overwrite", false);

        return (Map<String, Object>) cloudinary.uploader().upload(file.getBytes(), options);
    }

    private String safeSuffix(String originalFilename) {
        if (originalFilename == null) return ".tmp";
        String cleaned = originalFilename.replace('\\', '/');
        int slash = cleaned.lastIndexOf('/');
        if (slash >= 0) cleaned = cleaned.substring(slash + 1);
        int dot = cleaned.lastIndexOf('.');
        if (dot < 0) return ".tmp";
        String ext = cleaned.substring(dot).toLowerCase(Locale.ROOT);
        return ext.matches("\\.[a-z0-9]{1,10}") ? ext : ".tmp";
    }

    String rawPublicId(MultipartFile file) {
        String originalName = file.getOriginalFilename() != null
                ? file.getOriginalFilename().replace('\\', '/') : "";
        int slash = originalName.lastIndexOf('/');
        if (slash >= 0) originalName = originalName.substring(slash + 1);
        int dot = originalName.lastIndexOf('.');
        String extensionFromName = dot >= 0
                ? originalName.substring(dot).toLowerCase(Locale.ROOT) : "";
        String extensionFromMime = extensionForContentType(file.getContentType());
        String extension = !".bin".equals(extensionFromMime)
                ? extensionFromMime : extensionFromName;
        if (!extension.matches("\\.[a-z0-9]{1,10}")) {
            extension = ".bin";
        }
        return "file_" + UUID.randomUUID() + extension;
    }

    private String extensionForContentType(String contentType) {
        String normalized = contentType != null
                ? contentType.split(";", 2)[0].trim().toLowerCase(Locale.ROOT) : "";
        return switch (normalized) {
            case "application/pdf" -> ".pdf";
            case "application/msword" -> ".doc";
            case "application/vnd.openxmlformats-officedocument.wordprocessingml.document" -> ".docx";
            case "application/vnd.ms-powerpoint" -> ".ppt";
            case "application/vnd.openxmlformats-officedocument.presentationml.presentation" -> ".pptx";
            case "application/zip", "application/x-zip-compressed" -> ".zip";
            default -> ".bin";
        };
    }

    /**
     * Xoá một file khỏi Cloudinary theo public ID.
     *
     * @param publicId   Public ID của file cần xoá
     * @param isImage    true nếu là ảnh, false nếu là tài liệu (raw)
     */
    public void deleteFile(String publicId, boolean isImage) {
        deleteFile(publicId, isImage ? "image" : "raw");
    }

    public void deleteFile(String publicId, String resourceType) {
        try {
            Map<String, Object> options = ObjectUtils.asMap(
                    "resource_type", resourceType != null ? resourceType : "raw"
            );
            cloudinary.uploader().destroy(publicId, options);
        } catch (IOException e) {
            log.error("Lỗi khi xoá file trên Cloudinary: publicId={}, error={}", publicId, e.getMessage());
        }
    }
}
