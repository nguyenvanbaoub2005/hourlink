package com.hourlink.common.service;

import com.cloudinary.Cloudinary;
import com.cloudinary.Uploader;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockMultipartFile;

import java.io.File;
import java.util.Map;
import java.util.concurrent.atomic.AtomicReference;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyMap;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class CloudinaryServiceTest {

    private final Cloudinary cloudinary = mock(Cloudinary.class);
    private final CloudinaryService service = new CloudinaryService(cloudinary);

    @Test
    void rawPublicIdKeepsSafeOriginalExtension() {
        MockMultipartFile file = new MockMultipartFile(
                "file", "C:\\fakepath\\Bai hoc.PDF", "application/pdf", new byte[]{1});

        assertTrue(service.rawPublicId(file)
                .matches("file_[0-9a-f-]{36}\\.pdf"));
    }

    @Test
    void rawPublicIdInfersExtensionFromMimeWhenNameHasNone() {
        MockMultipartFile file = new MockMultipartFile(
                "file", "attachment", "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
                new byte[]{1});

        assertTrue(service.rawPublicId(file)
                .matches("file_[0-9a-f-]{36}\\.docx"));
    }

    @Test
    void rawPublicIdDoesNotTrustAConflictingFilenameExtension() {
        MockMultipartFile file = new MockMultipartFile(
                "file", "fake.exe", "application/pdf", new byte[]{1});

        assertTrue(service.rawPublicId(file)
                .matches("file_[0-9a-f-]{36}\\.pdf"));
    }

    @Test
    void rawPublicIdInfersZipExtensionFromMime() {
        MockMultipartFile file = new MockMultipartFile(
                "file", "source", "application/zip", new byte[]{1});

        assertTrue(service.rawPublicId(file)
                .matches("file_[0-9a-f-]{36}\\.zip"));
    }

    @Test
    void uploadMediaFileVideoStreamsFromTempFileAndCleansUp() throws Exception {
        Uploader uploader = mock(Uploader.class);
        when(cloudinary.uploader()).thenReturn(uploader);

        AtomicReference<File> capturedTempFile = new AtomicReference<>();
        AtomicReference<String> capturedResourceType = new AtomicReference<>();
        when(uploader.upload(any(File.class), anyMap())).thenAnswer(inv -> {
            File uploadedFile = inv.getArgument(0);
            Map<?, ?> opts = inv.getArgument(1);
            assertTrue(uploadedFile.exists(), "Temp file must exist during Cloudinary upload");
            capturedTempFile.set(uploadedFile);
            capturedResourceType.set((String) opts.get("resource_type"));
            return Map.of("secure_url", "https://res.cloudinary.com/demo/video/upload/demo.mp4", "public_id", "demo");
        });

        MockMultipartFile video = new MockMultipartFile("file", "pitch.mp4", "video/mp4", new byte[]{1, 2, 3, 4});
        Map<String, Object> result = service.uploadMediaFile(video, "assignment_attachments", "video");

        assertEquals("video", capturedResourceType.get());
        assertEquals("https://res.cloudinary.com/demo/video/upload/demo.mp4", result.get("secure_url"));
        assertNotNull(capturedTempFile.get());
        assertFalse(capturedTempFile.get().exists(), "Temp file must be deleted after upload");
    }
}
