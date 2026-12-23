/// <reference types="jest" />
import {
  classifySkillOnDevice,
  evaluateImageFeatures,
  filterLocalSkills,
  normalizeVi,
  parseDaysFromVietnameseText,
  recommendHelpersOnDevice,
  type CachedSkillCandidate,
} from '../src/ai/onDeviceAi';

describe('On-Device AI (EdgeVision & N-Gram Classifier)', () => {
  it('normalizeVi bỏ dấu tiếng Việt và ký tự đặc biệt', () => {
    expect(normalizeVi('Chứng chỉ Tiếng Anh IELTS 7.5!')).toBe('chung chi tieng anh ielts 7 5');
  });

  it('nhận diện ảnh Chứng chỉ / Văn bằng từ tên file hoặc OCR text', () => {
    const res = evaluateImageFeatures(
      {
        uri: 'file:///cert.jpg',
        width: 1600,
        height: 1130,
        fileSize: 320 * 1024,
        fileName: 'IELTS_Certificate_2026.jpg',
      },
      ['UNIVERSITY OF CAMBRIDGE', 'IELTS Academic 7.5'],
      'Luyện thi IELTS',
    );
    expect(res.label).toBe('CERTIFICATE_DOCUMENT');
    expect(res.confidence).toBeGreaterThanOrEqual(0.9);
    expect(res.qualityScore).toBeGreaterThanOrEqual(85);
    expect(res.suggestedTitle).toContain('Chứng chỉ');
  });

  it('cảnh báo khi ảnh minh chứng có độ phân giải quá thấp', () => {
    const res = evaluateImageFeatures({
      uri: 'file:///blur.jpg',
      width: 240,
      height: 240,
      fileSize: 10 * 1024,
    });
    expect(res.label).toBe('LOW_RESOLUTION_WARNING');
    expect(res.qualityScore).toBeLessThan(55);
  });

  it('nhận diện ảnh chụp màn hình buổi học theo tỉ lệ màn hình điện thoại', () => {
    const res = evaluateImageFeatures({
      uri: 'file:///screen.png',
      width: 1170,
      height: 2532,
      fileSize: 400 * 1024,
    });
    expect(res.label).toBe('SCREENSHOT_EVIDENCE');
  });

  it('classifySkillOnDevice phân loại đúng danh mục kỹ năng và hình thức', () => {
    const coding = classifySkillOnDevice('Mình cần người hướng dẫn lập trình React Native qua Zoom');
    expect(coding.categoryName).toBe('Lập trình');
    expect(coding.suggestedFormat).toBe('ONLINE');
    expect(coding.confidence).toBeGreaterThan(0.7);

    const music = classifySkillOnDevice('Cần tìm bạn dạy đàn guitar cơ bản trực tiếp tại nhà');
    expect(music.categoryName).toBe('Nghệ thuật');
    expect(music.suggestedFormat).toBe('OFFLINE');
  });

  it('parseDaysFromVietnameseText nhận diện đúng ngày trong tuần', () => {
    expect(parseDaysFromVietnameseText('Tối thứ 2, thứ 6')).toEqual([1, 5]);
    expect(parseDaysFromVietnameseText('Cuối tuần')).toEqual([6, 7]);
    expect(parseDaysFromVietnameseText('Trong tuần')).toEqual([1, 2, 3, 4, 5]);
    expect(parseDaysFromVietnameseText('Mỗi ngày')).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(parseDaysFromVietnameseText('')).toEqual([]);
  });

  it('recommendHelpersOnDevice xếp hạng đúng Mentor, loại chính mình và tính trùng lịch', () => {
    const skills: CachedSkillCandidate[] = [
      {
        id: 'sk-self',
        name: 'Lập trình React Native nâng cao',
        categoryId: 'cat-it',
        categoryName: 'Lập trình',
        format: 'ONLINE',
        userId: 'user-me',
        userFullName: 'Chính Tôi',
        userReputationScore: 5.0,
        availableDays: [1, 5],
      },
      {
        id: 'sk-react',
        name: 'Lập trình React Native & Expo thực chiến',
        description: 'Hướng dẫn state management, offline SQLite và gọi API',
        categoryId: 'cat-it',
        categoryName: 'Lập trình',
        format: 'ONLINE',
        region: 'TP. Huế',
        userId: 'user-mentor-1',
        userFullName: 'Nguyễn Minh Quân',
        userReputationScore: 4.9,
        userCompletedSessions: 8,
        availableDays: [1, 3, 5],
        availabilitySummary: 'T2, T4, T6 buổi tối',
      },
      {
        id: 'sk-yoga',
        name: 'Yoga cho người mới bắt đầu',
        description: 'Tập hít thở và giãn cơ tại nhà',
        categoryId: 'cat-health',
        categoryName: 'Sức khỏe',
        format: 'OFFLINE',
        userId: 'user-mentor-2',
        userFullName: 'Đỗ Thanh Trang',
        userReputationScore: 4.8,
        availableDays: [7],
      },
    ];

    const recs = recommendHelpersOnDevice(
      {
        id: 'req-1',
        title: 'Cần học React Native offline SQLite',
        description: 'Muốn làm app mobile có cache dữ liệu',
        categoryId: 'cat-it',
        categoryName: 'Lập trình',
        format: 'ONLINE',
        desiredTime: 'Tối thứ 2, thứ 6',
        region: 'Huế',
      },
      skills,
      'user-me',
      5,
    );

    expect(recs.some((r) => r.helper.id === 'user-me')).toBe(false);
    expect(recs.length).toBeGreaterThanOrEqual(1);
    expect(recs[0].helper.fullName).toBe('Nguyễn Minh Quân');
    expect(recs[0].scheduleOverlapRatio).toBe(1);
    expect(recs[0].matchedTimeSlots).toEqual(['Thứ 2', 'Thứ 6']);
    expect(recs[0].reasons.some((r) => r.includes('uy tín'))).toBe(true);
    expect(recs[0].reasons.some((r) => r.includes('Trùng khung giờ rảnh'))).toBe(true);

    expect(recommendHelpersOnDevice({ title: 'React' }, [], 'user-me')).toEqual([]);
  });

  it('filterLocalSkills lọc không dấu, danh mục, hình thức BOTH, khu vực và thứ rảnh', () => {
    const skills: CachedSkillCandidate[] = [
      {
        id: 's1',
        name: 'Lập trình Spring Boot',
        description: 'Java REST API & JWT',
        categoryId: 'it',
        categoryName: 'Lập trình',
        format: 'BOTH',
        region: 'Thừa Thiên Huế',
        userFullName: 'Nguyễn Minh Quân',
        availableDays: [1, 5],
      },
      {
        id: 's2',
        name: 'Giao tiếp IELTS 7.5',
        description: 'Speaking Part 1-3',
        categoryId: 'lang',
        categoryName: 'Ngôn ngữ',
        format: 'OFFLINE',
        region: 'Đà Nẵng',
        userFullName: 'Trần Thảo Vy',
        availableDays: [6, 7],
      },
    ];

    expect(filterLocalSkills(skills, { keyword: 'lap trinh java' }).map((s) => s.id)).toEqual(['s1']);
    expect(filterLocalSkills(skills, { format: 'ONLINE' }).map((s) => s.id)).toEqual(['s1']);
    expect(filterLocalSkills(skills, { categoryId: 'lang' }).map((s) => s.id)).toEqual(['s2']);
    expect(filterLocalSkills(skills, { region: 'da nang' }).map((s) => s.id)).toEqual(['s2']);
    expect(filterLocalSkills(skills, { dayOfWeek: 5 }).map((s) => s.id)).toEqual(['s1']);
  });
});
