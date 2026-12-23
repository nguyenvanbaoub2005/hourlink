import {
  balanceBaremToTen,
  buildInAppDocumentPreviewUrl,
  countAssignmentsByTab,
  formatScore,
  getGradeMeta,
  matchesAssignmentTab,
  MAX_ASSIGNMENT_FILES,
  MAX_IMAGE_DOC_BYTES,
  MAX_MEDIA_BYTES,
  normalizeToTen,
  parseDecimalInput,
  resolveAttachmentKind,
  sumBaremScores,
  validateAttachmentBeforeUpload,
} from '../src/utils/assignmentGrading';
import { notificationTarget } from '../src/utils/notificationNav';

describe('assignmentGrading utilities', () => {
  test('parseDecimalInput handles dot, comma, and rejects invalid/3-decimal strings', () => {
    expect(parseDecimalInput('7.75')).toBe(7.75);
    expect(parseDecimalInput('7,75')).toBe(7.75);
    expect(parseDecimalInput('10')).toBe(10);
    expect(parseDecimalInput('0')).toBe(0);
    expect(parseDecimalInput('  8,5 ')).toBe(8.5);
    expect(parseDecimalInput('7.333')).toBeNull();
    expect(parseDecimalInput('-1')).toBeNull();
    expect(parseDecimalInput('abc')).toBeNull();
    expect(parseDecimalInput('')).toBeNull();
  });

  test('normalizeToTen converts arbitrary scales cleanly to 10-point scale', () => {
    expect(normalizeToTen(31, 40)).toBe(7.75);
    expect(normalizeToTen(17, 20)).toBe(8.5);
    expect(normalizeToTen(8.25, 10)).toBe(8.25);
    expect(normalizeToTen(100, 100)).toBe(10);
    expect(normalizeToTen(0, 40)).toBe(0);
  });

  test('sumBaremScores avoids JS floating-point drift', () => {
    expect(sumBaremScores([0.1, 0.2])).toBe(0.3);
    expect(sumBaremScores([2.25, 3.75, 2.5])).toBe(8.5);
    expect(sumBaremScores([4, 2.5, 1.5, 2])).toBe(10);
  });

  test('balanceBaremToTen sums strictly to 10 for 1..6 items', () => {
    for (let n = 1; n <= 6; n++) {
      const parts = balanceBaremToTen(n);
      expect(parts).toHaveLength(n);
      expect(sumBaremScores(parts)).toBe(10);
    }
  });

  test('getGradeMeta classifies according to Vietnamese 10-point scale and custom passingScore', () => {
    expect(getGradeMeta(9.5, 5).label).toBe('Xuất sắc');
    expect(getGradeMeta(8.25, 5).label).toBe('Giỏi');
    expect(getGradeMeta(7.0, 5).label).toBe('Khá');
    expect(getGradeMeta(5.5, 5).label).toBe('Đạt');
    expect(getGradeMeta(4.75, 5, false).label).toBe('Cần làm lại');
    expect(getGradeMeta(4.75, 5, true).label).toBe('Chưa đạt');

    // Custom passingScore = 7.0: 6.5 phải bị tính chưa đạt
    const strict = getGradeMeta(6.5, 7, false);
    expect(strict.passed).toBe(false);
    expect(strict.label).toBe('Cần làm lại');
  });

  test('formatScore trims trailing zeros cleanly', () => {
    expect(formatScore(8.0)).toBe('8');
    expect(formatScore(7.75)).toBe('7.75');
    expect(formatScore(null)).toBe('—');
  });

  test('notificationTarget routes ASSIGNMENT_* notifications directly to assignment detail', () => {
    expect(notificationTarget({ type: 'ASSIGNMENT_ASSIGNED', referenceId: 'abc-123' })).toEqual({
      pathname: '/assignment/[id]',
      params: { id: 'abc-123' },
    });
    expect(notificationTarget({ type: 'ASSIGNMENT_SUBMITTED', referenceId: 'xyz-9' })).toEqual({
      pathname: '/assignment/[id]',
      params: { id: 'xyz-9' },
    });
    expect(notificationTarget({ type: 'ASSIGNMENT_GRADED' })).toEqual({
      pathname: '/profile/assignments',
    });
  });

  test('resolveAttachmentKind classifies images, videos, audio, pdf, office, and zip accurately', () => {
    expect(resolveAttachmentKind({ fileType: 'IMAGE', name: 'a.jpg' })).toBe('IMAGE');
    expect(resolveAttachmentKind({ fileType: 'VIDEO', name: 'demo.mov' })).toBe('VIDEO');
    expect(resolveAttachmentKind({ fileType: 'AUDIO', name: 'voice.m4a' })).toBe('AUDIO');
    expect(resolveAttachmentKind({ fileType: 'DOCUMENT', name: 'slides.pdf' })).toBe('PDF');
    expect(resolveAttachmentKind({ fileType: 'DOCUMENT', name: 'report.docx' })).toBe('OFFICE');
    expect(resolveAttachmentKind({ fileType: 'DOCUMENT', name: 'code.zip' })).toBe('ARCHIVE');
    expect(resolveAttachmentKind({ name: 'clip.mp4', url: 'https://x.com/clip.mp4' })).toBe('VIDEO');
  });

  test('buildInAppDocumentPreviewUrl uses direct URL on iOS/Web PDF and Google Docs Viewer on Android/Web Office', () => {
    const rawPdf = 'https://res.cloudinary.com/demo/raw/upload/file_123.pdf';
    const rawDocx = 'https://res.cloudinary.com/demo/raw/upload/file_123.docx';
    expect(buildInAppDocumentPreviewUrl(rawPdf, 'ios')).toBe(rawPdf);
    expect(buildInAppDocumentPreviewUrl(rawPdf, 'web', 'De_Bai.pdf')).toBe(rawPdf);
    expect(buildInAppDocumentPreviewUrl(rawDocx, 'web', 'Phieu.docx')).toBe(
      `https://docs.google.com/gview?embedded=true&url=${encodeURIComponent(rawDocx)}`
    );
    expect(buildInAppDocumentPreviewUrl(rawPdf, 'android')).toBe(
      `https://docs.google.com/gview?embedded=true&url=${encodeURIComponent(rawPdf)}`
    );
  });

  test('matchesAssignmentTab and countAssignmentsByTab match BE tab rules for Learner and Mentor', () => {
    const sample = [
      { status: 'ASSIGNED' as const },
      { status: 'NEEDS_REVISION' as const },
      { status: 'SUBMITTED' as const },
      { status: 'PASSED' as const },
      { status: 'FAILED' as const },
    ];

    expect(countAssignmentsByTab(sample, 'LEARNER')).toEqual({
      TODO: 2,
      WAITING: 1,
      DONE: 2,
      ALL: 5,
    });
    expect(countAssignmentsByTab(sample, 'MENTOR')).toEqual({
      TO_GRADE: 1,
      ACTIVE: 2,
      DONE: 2,
      ALL: 5,
    });
    expect(matchesAssignmentTab('NEEDS_REVISION', 'LEARNER', 'TODO')).toBe(true);
    expect(matchesAssignmentTab('SUBMITTED', 'MENTOR', 'TO_GRADE')).toBe(true);
    expect(matchesAssignmentTab('PASSED', 'MENTOR', 'ACTIVE')).toBe(false);
  });

  test('validateAttachmentBeforeUpload enforces 10MB image/doc, 50MB video/audio, and rejects unsupported types', () => {
    expect(MAX_ASSIGNMENT_FILES).toBe(10);
    expect(
      validateAttachmentBeforeUpload({ name: 'photo.png', mimeType: 'image/png', size: MAX_IMAGE_DOC_BYTES })
    ).toBeNull();
    expect(
      validateAttachmentBeforeUpload({ name: 'big.pdf', mimeType: 'application/pdf', size: MAX_IMAGE_DOC_BYTES + 1 })
    ).toContain('10MB');
    expect(
      validateAttachmentBeforeUpload({ name: 'clip.mov', mimeType: 'video/quicktime', size: MAX_MEDIA_BYTES })
    ).toBeNull();
    expect(
      validateAttachmentBeforeUpload({ name: 'voice.m4a', mimeType: 'audio/mp4', size: 25 * 1024 * 1024 })
    ).toBeNull();
    expect(
      validateAttachmentBeforeUpload({ name: 'long.mp4', mimeType: 'video/mp4', size: MAX_MEDIA_BYTES + 1 })
    ).toContain('50MB');
    expect(
      validateAttachmentBeforeUpload({ name: 'app.exe', mimeType: 'application/octet-stream', size: 1024 })
    ).toContain('chưa được hỗ trợ');
  });
});
