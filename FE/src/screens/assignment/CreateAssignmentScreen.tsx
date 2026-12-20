import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTheme } from '@theme';
import { container } from '@di/container';
import { useAuthStore } from '@store/authStore';
import { safeGoBack } from '@utils/navigation';
import AppointmentApi from '@api/appointment';
import DateTimePickerModal from '@components/DateTimePickerModal';
import { showAppAlert } from '@components/AppAlertModal';
import BaremEditor, { type EditableCriterion } from '@components/assignment/BaremEditor';
import AttachmentPickerSection from '@components/assignment/AttachmentPickerSection';
import type {
  AiAssignmentDifficulty,
  AssignmentAttachment,
  AssignmentType,
  BaremTemplateEntity,
} from '@domain/entities/Assignment';
import type { CreateAssignmentPayload } from '@api/assignment';
import type { AppointmentItem } from '@types';
import {
  ASSIGNMENT_TYPE_LABEL,
  formatScore,
  parseDecimalInput,
  sumBaremScores,
} from '@utils/assignmentGrading';
import { getAiSourceMeta, mapAiDraftToCriteria } from '@utils/aiCopilotMapper';

const DIFFICULTY_OPTIONS: { label: string; value: AiAssignmentDifficulty }[] = [
  { label: 'Cơ bản', value: 'BASIC' },
  { label: 'Trung bình', value: 'INTERMEDIATE' },
  { label: 'Nâng cao', value: 'ADVANCED' },
];

const ATTEMPT_OPTIONS: { label: string; value: number | null }[] = [
  { label: '1 lượt', value: 1 },
  { label: '2 lượt', value: 2 },
  { label: '3 lượt', value: 3 },
  { label: '5 lượt', value: 5 },
  { label: 'Không giới hạn', value: null },
];

const SCALE_PRESETS = ['10', '20', '40', '100'];

export default function CreateAssignmentScreen() {
  const params = useLocalSearchParams<{
    appointmentId?: string;
    appointmentTitle?: string;
    skillName?: string;
    categoryName?: string;
    assignmentId?: string;
  }>();
  const { colors, isDark } = useTheme();
  const { user } = useAuthStore();
  const router = useRouter();

  const isEditMode = Boolean(params.assignmentId);

  const [selectedAppointmentId, setSelectedAppointmentId] = useState<string>(params.appointmentId || '');
  const [selectedAppointmentTitle, setSelectedAppointmentTitle] = useState<string>(params.appointmentTitle || '');
  const [selectedSkillName, setSelectedSkillName] = useState<string>(params.skillName || '');
  const [selectedCategoryName, setSelectedCategoryName] = useState<string>(params.categoryName || '');
  const [eligibleAppointments, setEligibleAppointments] = useState<AppointmentItem[]>([]);
  const [loadingInit, setLoadingInit] = useState(true);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [assignmentType, setAssignmentType] = useState<AssignmentType>('PRACTICE');
  const [required, setRequired] = useState(true);
  const [attachments, setAttachments] = useState<AssignmentAttachment[]>([]);

  // Hạn nộp
  const [hasDeadline, setHasDeadline] = useState(false);
  const [dueDateStr, setDueDateStr] = useState(''); // YYYY-MM-DD
  const [dueTimeStr, setDueTimeStr] = useState('23:55'); // HH:MM
  const [pickerMode, setPickerMode] = useState<'date' | 'time' | null>(null);
  const [allowLateSubmission, setAllowLateSubmission] = useState(true);

  // Chấm điểm
  const [useBarem, setUseBarem] = useState(false);
  const [maxScoreText, setMaxScoreText] = useState('10');
  const [passingScoreText, setPassingScoreText] = useState('5');
  const [maxAttempts, setMaxAttempts] = useState<number | null>(3);
  const [criteria, setCriteria] = useState<EditableCriterion[]>([
    { key: 'c1', name: 'Đúng yêu cầu chính', description: '', maxScoreText: '5' },
    { key: 'c2', name: 'Trình bày & Hoàn thiện', description: '', maxScoreText: '5' },
  ]);

  const [templates, setTemplates] = useState<BaremTemplateEntity[]>([]);
  const [saving, setSaving] = useState(false);

  // AI Co-pilot soạn đề
  const [aiExpanded, setAiExpanded] = useState(false);
  const [aiDifficulty, setAiDifficulty] = useState<AiAssignmentDifficulty>('INTERMEDIATE');
  const [aiFocusNotes, setAiFocusNotes] = useState('');
  const [aiIncludeBarem, setAiIncludeBarem] = useState(true);
  const [aiGenerating, setAiGenerating] = useState(false);
  const [aiDraftMeta, setAiDraftMeta] = useState<{ badgeText: string; caption: string } | null>(null);

  useEffect(() => {
    const init = async () => {
      try {
        setLoadingInit(true);
        const tpls = await container.assignmentRepository.getTemplates(
          params.categoryName,
          params.skillName || params.appointmentTitle
        );
        setTemplates(tpls);

        if (params.assignmentId) {
          const detail = await container.assignmentRepository.getDetail(params.assignmentId);
          const a = detail.assignment;
          setSelectedAppointmentId(a.appointmentId);
          setSelectedAppointmentTitle(a.appointmentTitle);
          setSelectedSkillName(a.skillName || '');
          setSelectedCategoryName(a.categoryName || '');
          setTitle(a.title);
          setDescription(a.description);
          setAssignmentType(a.assignmentType);
          setRequired(a.required);
          setAttachments(a.promptAttachments ?? []);
          setAllowLateSubmission(a.allowLateSubmission);
          setPassingScoreText(formatScore(a.passingScore));
          setMaxAttempts(a.maxAttempts ?? null);

          if (a.dueAt) {
            const d = new Date(a.dueAt);
            if (!Number.isNaN(d.getTime())) {
              setHasDeadline(true);
              setDueDateStr(
                `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
              );
              setDueTimeStr(
                `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
              );
            }
          }

          if (a.gradingMode === 'CRITERIA_SUM' && detail.criteria.length >= 2) {
            setUseBarem(true);
            setCriteria(
              detail.criteria.map((c) => ({
                key: c.id,
                name: c.name,
                description: c.description || '',
                maxScoreText: formatScore(c.maxScore),
              }))
            );
          } else {
            setUseBarem(false);
            setMaxScoreText(formatScore(a.maxScore));
          }
        } else if (!params.appointmentId) {
          // Tải các buổi hẹn mà user là Mentor để chọn buổi giao bài
          const [upRes, progRes, histRes] = await Promise.allSettled([
            AppointmentApi.getMyAppointments('UPCOMING', 0, 30),
            AppointmentApi.getMyAppointments('IN_PROGRESS', 0, 20),
            AppointmentApi.getMyAppointments('HISTORY', 0, 30),
          ]);
          const all: AppointmentItem[] = [];
          for (const r of [upRes, progRes, histRes]) {
            if (r.status === 'fulfilled') {
              const content = r.value.data?.data?.content ?? (Array.isArray(r.value.data?.data) ? r.value.data.data : []);
              all.push(...(content as AppointmentItem[]));
            }
          }
          const mineAsMentor = all.filter((apt) => {
            const providerId = apt.providerId || (apt as any).provider?.id;
            const st = (apt.status || '').toUpperCase();
            return (
              providerId === user?.id &&
              ['CONFIRMED', 'UPCOMING', 'IN_PROGRESS', 'COMPLETED'].includes(st)
            );
          });
          setEligibleAppointments(mineAsMentor);
          if (mineAsMentor.length === 1) {
            const only = mineAsMentor[0];
            setSelectedAppointmentId(only.id);
            setSelectedAppointmentTitle(only.title);
            setSelectedSkillName(only.skillName || only.title);
          }
        }
      } catch {
        // ignore
      } finally {
        setLoadingInit(false);
      }
    };
    void init();
  }, [params.assignmentId, params.appointmentId]);

  const applyTemplateToForm = (tpl: BaremTemplateEntity, applyPrompt: boolean) => {
    if (applyPrompt) {
      setTitle(tpl.suggestedTitle);
      setDescription(tpl.suggestedDescription);
    }
    setCriteria(
      tpl.criteria.map((c, idx) => ({
        key: `${tpl.categoryKey}_${idx}_${Date.now()}`,
        name: c.name,
        description: c.description || '',
        maxScoreText: formatScore(c.maxScore),
      }))
    );
  };

  const handleAiGenerateDraft = async () => {
    if (aiGenerating) return;
    setAiGenerating(true);
    try {
      const draft = await container.assignmentRepository.generateWithAi({
        appointmentId: selectedAppointmentId || undefined,
        skillTitle: selectedSkillName || selectedAppointmentTitle || undefined,
        categoryName: selectedCategoryName || undefined,
        assignmentType,
        difficulty: aiDifficulty,
        focusNotes: aiFocusNotes.trim() || undefined,
        includeBarem: aiIncludeBarem,
      });

      setTitle(draft.title);
      setDescription(draft.description);
      setPassingScoreText(formatScore(draft.passingScore ?? 5));

      const mappedCriteria = mapAiDraftToCriteria(draft);
      if (draft.gradingMode === 'CRITERIA_SUM' && mappedCriteria.length >= 2) {
        setUseBarem(true);
        setCriteria(mappedCriteria);
      } else {
        setUseBarem(false);
        setMaxScoreText(formatScore(draft.maxScore ?? 10));
      }

      const meta = getAiSourceMeta(draft.source, draft.model);
      setAiDraftMeta({ badgeText: meta.badgeText, caption: meta.caption });
      showAppAlert({
        type: 'success',
        title: `Đã tạo đề bài (${meta.badgeText})`,
        message: 'Đề bài và tiêu chí chấm điểm đã được điền sẵn. Bạn có thể chỉnh sửa tự do trước khi giao cho học viên.',
      });
    } catch (e: any) {
      showAppAlert({
        type: 'error',
        title: 'Không thể tạo gợi ý AI',
        message: e?.response?.data?.message || 'Trợ lý AI đang bận, bạn vui lòng thử lại sau.',
      });
    } finally {
      setAiGenerating(false);
    }
  };

  const buildDueAtIso = (): string | null => {
    if (!hasDeadline || !dueDateStr) return null;
    const [y, m, d] = dueDateStr.split('-').map((n) => parseInt(n, 10));
    const [hh, mm] = (dueTimeStr || '23:55').split(':').map((n) => parseInt(n, 10));
    const localDate = new Date(y, (m || 1) - 1, d || 1, hh || 23, mm || 55, 0);
    return localDate.toISOString();
  };

  const handleSave = async () => {
    if (!selectedAppointmentId) {
      showAppAlert({ type: 'warning', title: 'Chưa chọn buổi học', message: 'Vui lòng chọn buổi hẹn cần giao bài tập.' });
      return;
    }
    if (!title.trim() || !description.trim()) {
      showAppAlert({ type: 'warning', title: 'Thiếu thông tin', message: 'Vui lòng nhập tiêu đề và nội dung yêu cầu bài tập.' });
      return;
    }

    const passingScore = parseDecimalInput(passingScoreText);
    if (passingScore === null || passingScore < 1 || passingScore > 10) {
      showAppAlert({ type: 'warning', title: 'Điểm đạt chưa hợp lệ', message: 'Điểm đạt trên thang 10 phải nằm trong khoảng 1 đến 10.' });
      return;
    }

    let dueAtIso: string | null = null;
    if (hasDeadline) {
      if (!dueDateStr) {
        showAppAlert({ type: 'warning', title: 'Chưa chọn ngày hạn nộp', message: 'Vui lòng chọn ngày hạn nộp hoặc tắt tùy chọn Hạn nộp.' });
        return;
      }
      dueAtIso = buildDueAtIso();
      if (dueAtIso && new Date(dueAtIso).getTime() <= Date.now()) {
        showAppAlert({ type: 'warning', title: 'Hạn nộp không hợp lệ', message: 'Hạn nộp bài phải nằm ở thời điểm trong tương lai.' });
        return;
      }
    }

    let payload: CreateAssignmentPayload;
    if (useBarem) {
      if (criteria.length < 2 || criteria.length > 6) {
        showAppAlert({ type: 'warning', title: 'Barem chưa hợp lệ', message: 'Chế độ barem cần từ 2 đến 6 mục điểm.' });
        return;
      }
      const parsedCriteria: { name: string; description?: string; maxScore: number }[] = [];
      for (let i = 0; i < criteria.length; i++) {
        const c = criteria[i];
        const sc = parseDecimalInput(c.maxScoreText);
        if (!c.name.trim()) {
          showAppAlert({ type: 'warning', title: 'Thiếu tên mục', message: `Vui lòng nhập tên cho Mục ${i + 1}.` });
          return;
        }
        if (sc === null || sc < 0.5 || sc > 1000) {
          showAppAlert({ type: 'warning', title: 'Điểm mục chưa hợp lệ', message: `Điểm tối đa của Mục ${i + 1} phải từ 0.5 đến 1000 (tối đa 2 chữ số thập phân).` });
          return;
        }
        parsedCriteria.push({
          name: c.name.trim(),
          description: c.description.trim() || undefined,
          maxScore: sc,
        });
      }
      const sumMax = sumBaremScores(parsedCriteria.map((c) => c.maxScore));
      if (sumMax < 1 || sumMax > 1000) {
        showAppAlert({ type: 'warning', title: 'Tổng barem không hợp lệ', message: 'Tổng điểm barem phải từ 1 đến 1000.' });
        return;
      }
      payload = {
        title: title.trim(),
        description: description.trim(),
        assignmentType,
        required,
        gradingMode: 'CRITERIA_SUM',
        passingScore,
        maxAttempts: maxAttempts ?? undefined,
        unlimitedAttempts: maxAttempts === null,
        dueAt: dueAtIso,
        allowLateSubmission,
        promptAttachments: attachments,
        criteria: parsedCriteria,
      };
    } else {
      const maxScore = parseDecimalInput(maxScoreText);
      if (maxScore === null || maxScore < 1 || maxScore > 1000) {
        showAppAlert({ type: 'warning', title: 'Thang điểm chưa hợp lệ', message: 'Thang điểm tối đa phải từ 1 đến 1000 (VD: 10, 20, 40, 100).' });
        return;
      }
      payload = {
        title: title.trim(),
        description: description.trim(),
        assignmentType,
        required,
        gradingMode: 'TOTAL_SCORE',
        maxScore,
        passingScore,
        maxAttempts: maxAttempts ?? undefined,
        unlimitedAttempts: maxAttempts === null,
        dueAt: dueAtIso,
        allowLateSubmission,
        promptAttachments: attachments,
      };
    }

    setSaving(true);
    try {
      if (isEditMode && params.assignmentId) {
        await container.assignmentRepository.update(params.assignmentId, payload);
        showAppAlert({
          type: 'success',
          title: 'Đã cập nhật bài tập',
          message: 'Thông tin bài tập đã được lưu thành công.',
          onConfirm: () => safeGoBack(router, '/profile/assignments'),
        });
      } else {
        const created = await container.assignmentRepository.create(selectedAppointmentId, payload);
        showAppAlert({
          type: 'success',
          title: 'Đã giao bài tập',
          message: 'Học viên đã nhận được thông báo và có thể bắt đầu làm bài ngay.',
          onConfirm: () => {
            router.replace({ pathname: '/assignment/[id]', params: { id: created.assignment.id } } as any);
          },
        });
      }
    } catch (e: any) {
      const msg = e?.response?.data?.message || 'Không thể lưu bài tập. Vui lòng kiểm tra lại điều kiện buổi học.';
      showAppAlert({ type: 'error', title: 'Không thể lưu bài tập', message: msg });
    } finally {
      setSaving(false);
    }
  };

  const inputBg = isDark ? colors.surfaceContainerHigh : '#FFFFFF';
  const cardStyle = [styles.sectionCard, { backgroundColor: colors.surfaceCard, borderColor: colors.outlineVariant }];

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]} edges={['top']}>
      {/* Header */}
      <View style={[styles.header, { backgroundColor: colors.surface, borderBottomColor: colors.outlineVariant }]}>
        <TouchableOpacity
          onPress={() => safeGoBack(router, '/profile/assignments')}
          hitSlop={10}
        >
          <Ionicons name="chevron-back" size={26} color={colors.onSurface} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: colors.onSurface }]}>
          {isEditMode ? 'Chỉnh sửa bài tập' : 'Giao bài tập mới'}
        </Text>
        <TouchableOpacity
          style={[styles.saveHeaderBtn, { backgroundColor: colors.primary, opacity: saving ? 0.6 : 1 }]}
          onPress={handleSave}
          disabled={saving || loadingInit}
        >
          {saving ? (
            <ActivityIndicator size="small" color={colors.onPrimary} />
          ) : (
            <Text style={[styles.saveHeaderBtnText, { color: colors.onPrimary }]}>{isEditMode ? 'Lưu' : 'Giao bài'}</Text>
          )}
        </TouchableOpacity>
      </View>

      {loadingInit ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
          {/* Chọn buổi hẹn (nếu mở từ màn Trung tâm Bài tập) */}
          {!isEditMode && !params.appointmentId ? (
            <View style={cardStyle}>
              <Text style={[styles.sectionTitle, { color: colors.onSurface }]}>1. Chọn buổi học để giao bài</Text>
              {eligibleAppointments.length === 0 ? (
                <Text style={[styles.helperText, { color: colors.onSurfaceVariant }]}>
                  Bạn chưa có buổi hẹn nào ở vai trò Người hướng dẫn (đã xác nhận / đang diễn ra / đã hoàn thành trong 14 ngày).
                </Text>
              ) : (
                <View style={{ gap: 8, marginTop: 8 }}>
                  {eligibleAppointments.map((apt) => {
                    const active = selectedAppointmentId === apt.id;
                    return (
                      <TouchableOpacity
                        key={apt.id}
                        style={[
                          styles.aptOption,
                          {
                            backgroundColor: active ? (isDark ? 'rgba(16,185,129,0.18)' : '#ECFDF5') : colors.background,
                            borderColor: active ? colors.primary : colors.outline,
                          },
                        ]}
                        onPress={() => {
                          setSelectedAppointmentId(apt.id);
                          setSelectedAppointmentTitle(apt.title);
                          setSelectedSkillName(apt.skillName || apt.title);
                        }}
                      >
                        <View style={{ flex: 1 }}>
                          <Text style={[styles.aptOptionTitle, { color: colors.onSurface }]} numberOfLines={1}>
                            {apt.title}
                          </Text>
                          <Text style={[styles.aptOptionSub, { color: colors.onSurfaceVariant }]}>
                            Học viên: {apt.receiverName || 'Học viên'} · {apt.appointmentDate}
                          </Text>
                        </View>
                        <Ionicons
                          name={active ? 'radio-button-on' : 'radio-button-off'}
                          size={20}
                          color={active ? colors.primary : colors.textMuted}
                        />
                      </TouchableOpacity>
                    );
                  })}
                </View>
              )}
            </View>
          ) : (
            <View style={[styles.selectedBanner, { backgroundColor: isDark ? 'rgba(16,185,129,0.15)' : '#ECFDF5', borderColor: colors.primary }]}>
              <Ionicons name="calendar-outline" size={18} color={colors.primary} />
              <Text style={[styles.selectedBannerText, { color: colors.onSurface }]} numberOfLines={1}>
                Buổi học: {selectedAppointmentTitle || selectedSkillName}
              </Text>
            </View>
          )}

          {/* Trợ lý AI soạn đề bài & barem */}
          <View
            style={[
              styles.aiCard,
              {
                backgroundColor: isDark ? 'rgba(124, 58, 237, 0.14)' : '#F5F3FF',
                borderColor: isDark ? 'rgba(167, 139, 250, 0.38)' : '#DDD6FE',
              },
            ]}
          >
            <TouchableOpacity
              style={styles.aiHeaderRow}
              onPress={() => setAiExpanded((v) => !v)}
              activeOpacity={0.8}
            >
              <View style={[styles.aiIconBox, { backgroundColor: isDark ? 'rgba(167, 139, 250, 0.22)' : '#EDE9FE' }]}>
                <Ionicons name="sparkles" size={18} color={isDark ? '#C4B5FD' : '#7C3AED'} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.aiTitle, { color: isDark ? '#EDE9FE' : '#5B21B6' }]}>
                  Trợ lý AI soạn đề & barem
                </Text>
                <Text style={[styles.aiSub, { color: isDark ? '#C4B5FD' : '#6D28D9' }]}>
                  {aiDraftMeta
                    ? `${aiDraftMeta.badgeText} · ${aiDraftMeta.caption}`
                    : 'Gợi ý nhanh đề bài thực tế theo kỹ năng và độ khó'}
                </Text>
              </View>
              <Ionicons
                name={aiExpanded ? 'chevron-up' : 'chevron-down'}
                size={18}
                color={isDark ? '#C4B5FD' : '#7C3AED'}
              />
            </TouchableOpacity>

            {aiExpanded && (
              <View style={{ marginTop: 12, gap: 10 }}>
                <View>
                  <Text style={[styles.fieldLabel, { color: isDark ? '#DDD6FE' : '#5B21B6' }]}>
                    Độ khó bài tập
                  </Text>
                  <View style={styles.chipRow}>
                    {DIFFICULTY_OPTIONS.map((opt) => {
                      const active = aiDifficulty === opt.value;
                      return (
                        <TouchableOpacity
                          key={opt.value}
                          style={[
                            styles.choiceChip,
                            {
                              backgroundColor: active
                                ? (isDark ? '#7C3AED' : '#6D28D9')
                                : inputBg,
                              borderColor: active
                                ? (isDark ? '#A78BFA' : '#6D28D9')
                                : colors.outline,
                            },
                          ]}
                          onPress={() => setAiDifficulty(opt.value)}
                        >
                          <Text
                            style={[
                              styles.choiceChipText,
                              { color: active ? '#FFFFFF' : colors.onSurface },
                            ]}
                          >
                            {opt.label}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>

                <View>
                  <Text style={[styles.fieldLabel, { color: isDark ? '#DDD6FE' : '#5B21B6' }]}>
                    Trọng tâm buổi học (tùy chọn)
                  </Text>
                  <TextInput
                    style={[
                      styles.input,
                      {
                        backgroundColor: inputBg,
                        borderColor: isDark ? 'rgba(167, 139, 250, 0.4)' : '#C4B5FD',
                        color: colors.onSurface,
                      },
                    ]}
                    value={aiFocusNotes}
                    onChangeText={setAiFocusNotes}
                    placeholder="VD: Tập trung hội thoại thực tế, thể bị động hoặc bài tập ngắn 30 phút..."
                    placeholderTextColor={colors.textMuted}
                    maxLength={500}
                  />
                </View>

                <View style={[styles.switchRow, { marginTop: 2 }]}>
                  <Text style={[styles.switchLabel, { color: colors.onSurface, flex: 1 }]}>
                    Tạo kèm barem chấm điểm (3–4 mục)
                  </Text>
                  <Switch
                    value={aiIncludeBarem}
                    onValueChange={setAiIncludeBarem}
                    trackColor={{ false: isDark ? '#334155' : '#CBD5E1', true: '#7C3AED' }}
                  />
                </View>

                <TouchableOpacity
                  style={[
                    styles.aiActionBtn,
                    {
                      backgroundColor: isDark ? '#7C3AED' : '#6D28D9',
                      opacity: aiGenerating ? 0.65 : 1,
                    },
                  ]}
                  onPress={handleAiGenerateDraft}
                  disabled={aiGenerating}
                >
                  {aiGenerating ? (
                    <>
                      <ActivityIndicator size="small" color="#FFFFFF" />
                      <Text style={styles.aiActionBtnText}>AI đang soạn đề bài...</Text>
                    </>
                  ) : (
                    <>
                      <Ionicons name="sparkles" size={16} color="#FFFFFF" />
                      <Text style={styles.aiActionBtnText}>AI Gợi ý đề bài ngay</Text>
                    </>
                  )}
                </TouchableOpacity>
              </View>
            )}
          </View>

          {/* Thông tin bài tập */}
          <View style={cardStyle}>
            <View style={styles.rowBetween}>
              <Text style={[styles.sectionTitle, { color: colors.onSurface }]}>Nội dung bài tập</Text>
              {templates.length > 0 && (
                <TouchableOpacity
                  style={[styles.sampleBtn, { backgroundColor: isDark ? 'rgba(16,185,129,0.2)' : '#D1FAE5' }]}
                  onPress={() => applyTemplateToForm(templates[0], true)}
                >
                  <Ionicons name="document-text-outline" size={14} color={colors.primary} />
                  <Text style={[styles.sampleBtnText, { color: isDark ? '#6EE7B7' : '#065F46' }]}>
                    Điền mẫu ({templates[0].categoryName})
                  </Text>
                </TouchableOpacity>
              )}
            </View>

            <Text style={[styles.fieldLabel, { color: colors.onSurfaceVariant }]}>Tiêu đề bài tập *</Text>
            <TextInput
              style={[styles.input, { backgroundColor: inputBg, borderColor: colors.outline, color: colors.onSurface }]}
              value={title}
              onChangeText={setTitle}
              placeholder="VD: Bài tập thực hành React Hooks TodoList"
              placeholderTextColor={colors.textMuted}
              maxLength={255}
            />

            <Text style={[styles.fieldLabel, { color: colors.onSurfaceVariant, marginTop: 10 }]}>Loại bài tập</Text>
            <View style={styles.chipRow}>
              {(['PREPARATION', 'PRACTICE', 'ASSESSMENT'] as AssignmentType[]).map((t) => {
                const active = assignmentType === t;
                return (
                  <TouchableOpacity
                    key={t}
                    style={[
                      styles.choiceChip,
                      {
                        backgroundColor: active ? colors.primary : inputBg,
                        borderColor: active ? colors.primary : colors.outline,
                      },
                    ]}
                    onPress={() => setAssignmentType(t)}
                  >
                    <Text style={[styles.choiceChipText, { color: active ? colors.onPrimary : colors.onSurface }]}>
                      {ASSIGNMENT_TYPE_LABEL[t]}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <View style={styles.switchRow}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.switchLabel, { color: colors.onSurface }]}>Bài tập bắt buộc</Text>
                <Text style={[styles.switchSub, { color: colors.onSurfaceVariant }]}>
                  Tính vào tiến độ và điểm trung bình của buổi học
                </Text>
              </View>
              <Switch
                value={required}
                onValueChange={setRequired}
                trackColor={{ false: isDark ? '#334155' : '#CBD5E1', true: colors.primary }}
              />
            </View>

            <Text style={[styles.fieldLabel, { color: colors.onSurfaceVariant, marginTop: 10 }]}>
              Yêu cầu chi tiết / Đề bài *
            </Text>
            <TextInput
              style={[styles.textArea, { backgroundColor: inputBg, borderColor: colors.outline, color: colors.onSurface }]}
              value={description}
              onChangeText={setDescription}
              multiline
              placeholder="Mô tả rõ yêu cầu, các bước học viên cần làm và sản phẩm cần nộp..."
              placeholderTextColor={colors.textMuted}
              maxLength={5000}
            />

            {!!selectedAppointmentId && (
              <AttachmentPickerSection
                appointmentId={selectedAppointmentId}
                attachments={attachments}
                onChange={setAttachments}
                label="Tài liệu / ảnh minh họa đề bài"
              />
            )}
          </View>

          {/* Hạn nộp & Lượt nộp */}
          <View style={cardStyle}>
            <Text style={[styles.sectionTitle, { color: colors.onSurface }]}>Hạn nộp & Lượt nộp</Text>

            <View style={styles.switchRow}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.switchLabel, { color: colors.onSurface }]}>Đặt hạn nộp bài</Text>
                <Text style={[styles.switchSub, { color: colors.onSurfaceVariant }]}>
                  Hiển thị đếm ngược và cảnh báo quá hạn cho học viên
                </Text>
              </View>
              <Switch
                value={hasDeadline}
                onValueChange={(v) => {
                  setHasDeadline(v);
                  if (v && !dueDateStr) {
                    const next3Days = new Date(Date.now() + 3 * 86400000);
                    setDueDateStr(
                      `${next3Days.getFullYear()}-${String(next3Days.getMonth() + 1).padStart(2, '0')}-${String(next3Days.getDate()).padStart(2, '0')}`
                    );
                  }
                }}
                trackColor={{ false: isDark ? '#334155' : '#CBD5E1', true: colors.primary }}
              />
            </View>

            {hasDeadline && (
              <View style={{ marginTop: 8 }}>
                <View style={styles.dateRow}>
                  <TouchableOpacity
                    style={[styles.dateBtn, { backgroundColor: inputBg, borderColor: colors.outline }]}
                    onPress={() => setPickerMode('date')}
                  >
                    <Ionicons name="calendar-outline" size={16} color={colors.primary} />
                    <Text style={[styles.dateBtnText, { color: colors.onSurface }]}>
                      {dueDateStr || 'Chọn ngày'}
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.dateBtn, { backgroundColor: inputBg, borderColor: colors.outline }]}
                    onPress={() => setPickerMode('time')}
                  >
                    <Ionicons name="time-outline" size={16} color={colors.primary} />
                    <Text style={[styles.dateBtnText, { color: colors.onSurface }]}>
                      {dueTimeStr || '23:55'}
                    </Text>
                  </TouchableOpacity>
                </View>

                <View style={styles.switchRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.switchLabel, { color: colors.onSurface }]}>Cho phép nộp trễ</Text>
                    <Text style={[styles.switchSub, { color: colors.onSurfaceVariant }]}>
                      {allowLateSubmission
                        ? 'Vẫn cho nộp sau hạn nhưng gắn nhãn cam "Nộp trễ"'
                        : 'Khóa nút nộp ngay khi quá hạn'}
                    </Text>
                  </View>
                  <Switch
                    value={allowLateSubmission}
                    onValueChange={setAllowLateSubmission}
                    trackColor={{ false: isDark ? '#334155' : '#CBD5E1', true: colors.primary }}
                  />
                </View>
              </View>
            )}

            <Text style={[styles.fieldLabel, { color: colors.onSurfaceVariant, marginTop: 12 }]}>
              Số lượt nộp tối đa
            </Text>
            <View style={styles.chipRow}>
              {ATTEMPT_OPTIONS.map((opt) => {
                const active = maxAttempts === opt.value;
                return (
                  <TouchableOpacity
                    key={opt.label}
                    style={[
                      styles.choiceChip,
                      {
                        backgroundColor: active ? colors.primary : inputBg,
                        borderColor: active ? colors.primary : colors.outline,
                      },
                    ]}
                    onPress={() => setMaxAttempts(opt.value)}
                  >
                    <Text style={[styles.choiceChipText, { color: active ? colors.onPrimary : colors.onSurface }]}>
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {/* Cách chấm điểm */}
          <View style={cardStyle}>
            <Text style={[styles.sectionTitle, { color: colors.onSurface }]}>Cấu hình chấm điểm</Text>

            <View style={styles.twoColRow}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.fieldLabel, { color: colors.onSurfaceVariant }]}>
                  Điểm đạt (trên thang 10)
                </Text>
                <TextInput
                  style={[styles.input, { backgroundColor: inputBg, borderColor: colors.outline, color: colors.onSurface }]}
                  value={passingScoreText}
                  onChangeText={setPassingScoreText}
                  keyboardType="decimal-pad"
                  placeholder="5"
                  placeholderTextColor={colors.textMuted}
                />
              </View>

              {!useBarem && (
                <View style={{ flex: 1 }}>
                  <Text style={[styles.fieldLabel, { color: colors.onSurfaceVariant }]}>
                    Thang điểm tối đa
                  </Text>
                  <TextInput
                    style={[styles.input, { backgroundColor: inputBg, borderColor: colors.outline, color: colors.onSurface }]}
                    value={maxScoreText}
                    onChangeText={setMaxScoreText}
                    keyboardType="decimal-pad"
                    placeholder="10"
                    placeholderTextColor={colors.textMuted}
                  />
                </View>
              )}
            </View>

            {!useBarem && (
              <View style={{ marginTop: 8 }}>
                <Text style={[styles.helperText, { color: colors.textMuted, marginBottom: 6 }]}>
                  Chọn nhanh thang điểm có sẵn (nếu bài có 20/40/100 điểm, hệ thống tự quy đổi về thang 10):
                </Text>
                <View style={styles.chipRow}>
                  {SCALE_PRESETS.map((s) => {
                    const active = maxScoreText.trim() === s;
                    return (
                      <TouchableOpacity
                        key={s}
                        style={[
                          styles.scalePill,
                          {
                            backgroundColor: active ? colors.secondary : inputBg,
                            borderColor: active ? colors.secondary : colors.outline,
                          },
                        ]}
                        onPress={() => setMaxScoreText(s)}
                      >
                        <Text style={[styles.scalePillText, { color: active ? colors.onSecondary : colors.onSurface }]}>
                          Thang {s}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            )}

            <View style={[styles.switchRow, { marginTop: 12 }]}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.switchLabel, { color: colors.onSurface }]}>
                  Chia barem nhiều mục điểm (tùy chọn)
                </Text>
                <Text style={[styles.switchSub, { color: colors.onSurfaceVariant }]}>
                  Bật để chấm chi tiết theo 2–6 mục thay vì 1 điểm tổng
                </Text>
              </View>
              <Switch
                value={useBarem}
                onValueChange={setUseBarem}
                trackColor={{ false: isDark ? '#334155' : '#CBD5E1', true: colors.primary }}
              />
            </View>

            {useBarem && (
              <BaremEditor
                criteria={criteria}
                onChange={setCriteria}
                templates={templates}
                onApplyTemplate={(tpl) => applyTemplateToForm(tpl, false)}
              />
            )}
          </View>

          <TouchableOpacity
            style={[styles.primarySubmitBtn, { backgroundColor: colors.primary, opacity: saving ? 0.65 : 1 }]}
            onPress={handleSave}
            disabled={saving}
          >
            {saving ? (
              <ActivityIndicator size="small" color={colors.onPrimary} />
            ) : (
              <>
                <Ionicons name="paper-plane-outline" size={18} color={colors.onPrimary} />
                <Text style={[styles.primarySubmitText, { color: colors.onPrimary }]}>
                  {isEditMode ? 'Lưu thay đổi' : 'Giao bài tập ngay'}
                </Text>
              </>
            )}
          </TouchableOpacity>
        </ScrollView>
      )}

      {/* Modal chọn ngày/giờ hạn nộp */}
      <DateTimePickerModal
        visible={pickerMode !== null}
        mode={pickerMode || 'date'}
        initialValue={pickerMode === 'time' ? dueTimeStr : dueDateStr}
        title={pickerMode === 'time' ? 'Chọn giờ hạn nộp' : 'Chọn ngày hạn nộp'}
        onClose={() => setPickerMode(null)}
        onSelect={(val) => {
          if (pickerMode === 'date') setDueDateStr(val);
          else if (pickerMode === 'time') setDueTimeStr(val);
          setPickerMode(null);
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  headerTitle: { flex: 1, marginLeft: 8, fontSize: 17.5, fontWeight: '800' },
  saveHeaderBtn: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 10 },
  saveHeaderBtnText: { color: '#FFF', fontSize: 13.5, fontWeight: '700' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  scrollContent: { padding: 14, gap: 12, paddingBottom: 42 },
  selectedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  selectedBannerText: { flex: 1, fontSize: 13.5, fontWeight: '700' },
  sectionCard: {
    borderRadius: 15,
    borderWidth: 1,
    padding: 14,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  sectionTitle: { fontSize: 15, fontWeight: '800' },
  sampleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
  },
  sampleBtnText: { fontSize: 11.5, fontWeight: '700' },
  fieldLabel: { fontSize: 12.5, fontWeight: '600', marginBottom: 5 },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 9,
    fontSize: 14,
  },
  textArea: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 10,
    minHeight: 104,
    fontSize: 14,
    textAlignVertical: 'top',
  },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  choiceChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
  },
  choiceChipText: { fontSize: 12.5, fontWeight: '700' },
  scalePill: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 9,
    borderWidth: 1,
  },
  scalePillText: { fontSize: 12, fontWeight: '700' },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    marginTop: 10,
  },
  switchLabel: { fontSize: 13.5, fontWeight: '700' },
  switchSub: { fontSize: 11.5, marginTop: 2 },
  dateRow: { flexDirection: 'row', gap: 10 },
  dateBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  dateBtnText: { fontSize: 13.5, fontWeight: '700' },
  twoColRow: { flexDirection: 'row', gap: 10, marginTop: 8 },
  helperText: { fontSize: 12, lineHeight: 17 },
  aptOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 11,
    borderRadius: 11,
    borderWidth: 1,
  },
  aptOptionTitle: { fontSize: 14, fontWeight: '700' },
  aptOptionSub: { fontSize: 12, marginTop: 2 },
  primarySubmitBtn: {
    marginTop: 4,
    borderRadius: 14,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  primarySubmitText: { color: '#FFF', fontSize: 15, fontWeight: '800' },
  aiCard: {
    borderRadius: 15,
    borderWidth: 1,
    padding: 13,
  },
  aiHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  aiIconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  aiTitle: { fontSize: 14.5, fontWeight: '800' },
  aiSub: { fontSize: 12, marginTop: 2 },
  aiActionBtn: {
    borderRadius: 11,
    paddingVertical: 11,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  aiActionBtnText: { color: '#FFFFFF', fontSize: 13.5, fontWeight: '800' },
});
