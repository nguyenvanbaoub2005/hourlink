import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { safeGoBack } from '@utils/navigation';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import CommunityApi from '@api/community';
import { Radius, Spacing } from '@constants/Colors';
import { useTheme } from '@theme/ThemeContext';
import type { ColorScheme } from '@theme/colors';
import type { ActivityResponse, ParticipantResponse } from '@types';
import { openCommunityChat } from '@utils/chatNav';
import {
  analyzeEvidenceImageOnDevice,
  type OnDeviceEvidenceAnalysis,
} from '../../../src/ai/onDeviceAi';

const MAX_IMAGES = 5;
const MAX_FILE_SIZE = 5 * 1024 * 1024;

export default function ActivityEvidenceScreen() {
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const [participant, setParticipant] = useState<ParticipantResponse | null>(null);
  const [activity, setActivity] = useState<ActivityResponse | null>(null);
  const [selected, setSelected] = useState<ImagePicker.ImagePickerAsset[]>([]);
  const [note, setNote] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string>();
  const [aiAnalysis, setAiAnalysis] = useState<OnDeviceEvidenceAnalysis | null>(null);

  const hasEnded = Boolean(
    participant && new Date(participant.activityEndTime) <= new Date()
  );
  const canSubmit = Boolean(
    participant &&
    ['REGISTERED', 'CONFIRMED'].includes(participant.status) &&
    hasEnded
  );

  const showUnavailableMessage = () => {
    if (!participant) return;

    if (participant.status === 'CANCELLED') {
      Alert.alert('Không thể gửi minh chứng', 'Đăng ký này đã bị hủy.');
      return;
    }
    if (participant.status === 'ABSENT') {
      Alert.alert('Không thể gửi minh chứng', 'Tổ chức đã ghi nhận bạn vắng mặt.');
      return;
    }

    Alert.alert(
      'Hoạt động chưa kết thúc',
      `Bạn có thể gửi minh chứng sau ${new Date(participant.activityEndTime).toLocaleString('vi-VN')}.`
    );
  };

  const load = async () => {
    try {
      const [participationResponse, activityResponse] = await Promise.all([
        CommunityApi.getMyParticipation(id),
        CommunityApi.getActivityDetail(id),
      ]);
      const participation = participationResponse.data.data;
      setParticipant(participation);
      setActivity(activityResponse.data.data);
      setNote(participation.evidenceNote ?? '');
    } catch (error: any) {
      Alert.alert('Lỗi', error?.response?.data?.message ?? 'Không thể tải thông tin tham gia.');
      safeGoBack(router, '/(tabs)/home');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [id]);

  const pickImages = async () => {
    if (!canSubmit) {
      showUnavailableMessage();
      return;
    }

    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      Alert.alert('Cần quyền truy cập', 'Vui lòng cho phép HourLink truy cập thư viện ảnh.');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: true,
      selectionLimit: MAX_IMAGES,
      orderedSelection: true,
      quality: 0.8,
    });
    if (result.canceled) return;

    const oversized = result.assets.find(asset => (asset.fileSize ?? 0) > MAX_FILE_SIZE);
    if (oversized) {
      Alert.alert('Ảnh quá lớn', 'Mỗi ảnh minh chứng không được vượt quá 5 MB.');
      return;
    }
    const picked = result.assets.slice(0, MAX_IMAGES);
    setSelected(picked);
    if (picked[0]) {
      const analysis = await analyzeEvidenceImageOnDevice(
        {
          uri: picked[0].uri,
          width: picked[0].width,
          height: picked[0].height,
          fileSize: picked[0].fileSize,
          fileName: picked[0].fileName,
          mimeType: picked[0].mimeType,
        },
        participant?.activityTitle || 'Hoạt động cộng đồng',
      );
      setAiAnalysis(analysis);
      if (!note.trim()) {
        setNote(analysis.suggestedNote);
      }
    }
  };

  const submit = async () => {
    if (!canSubmit) {
      showUnavailableMessage();
      return;
    }

    if (selected.length === 0 && !participant?.evidence?.length) {
      Alert.alert('Thiếu ảnh', 'Vui lòng chọn ít nhất một ảnh minh chứng.');
      return;
    }
    if (note.trim().length > 500) {
      Alert.alert('Ghi chú quá dài', 'Ghi chú chỉ được tối đa 500 ký tự.');
      return;
    }

    const formData = new FormData();
    selected.forEach((asset, index) => {
      const uploadFile = asset.file ?? ({
        uri: asset.uri,
        name: asset.fileName ?? `minh-chung-${index + 1}.jpg`,
        type: asset.mimeType ?? 'image/jpeg',
      } as any);
      formData.append('files', uploadFile as any);
    });
    formData.append('note', note.trim());

    try {
      setSubmitting(true);
      const response = await CommunityApi.submitEvidence(id, formData);
      setParticipant(response.data.data);
      setSelected([]);
      Alert.alert('Đã gửi minh chứng', participant?.status === 'CONFIRMED'
        ? 'Minh chứng đã được bổ sung vào hồ sơ hoạt động.'
        : 'Tổ chức có thể xem ảnh trước khi xác nhận số giờ.');
    } catch (error: any) {
      Alert.alert('Không thể gửi', error?.response?.data?.message ?? 'Vui lòng thử lại.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading || !participant) {
    return <SafeAreaView style={styles.center}><ActivityIndicator size="large" color={colors.primary} /></SafeAreaView>;
  }

  const images = selected.length > 0
    ? selected.map((asset, index) => ({ id: `${asset.uri}-${index}`, url: asset.uri }))
    : (participant.evidence ?? []).map(item => ({ id: item.id, url: item.fileUrl }));

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => safeGoBack(router, '/(tabs)/home')} style={styles.iconButton}>
          <Ionicons name="arrow-back" size={24} color={colors.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Minh Chứng Tham Gia</Text>
        <View style={styles.iconButton} />
      </View>

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.activityTitle}>{participant.activityTitle}</Text>
        <Text style={styles.meta}>Kết thúc: {new Date(participant.activityEndTime).toLocaleString('vi-VN')}</Text>

        {!!activity && participant.status !== 'CANCELLED' && (
          <TouchableOpacity
            style={styles.chatButton}
            onPress={() => openCommunityChat(router, id)}
            accessibilityRole="button"
            accessibilityLabel={`Nhắn tin với ${activity.organizerName}`}
          >
            <View style={styles.chatAvatar}>
              <Text style={styles.chatAvatarText}>{activity.organizerName.charAt(0).toUpperCase()}</Text>
            </View>
            <View style={styles.chatBody}>
              <Text style={styles.chatTitle}>Chat với người tổ chức</Text>
              <Text style={styles.chatName}>{activity.organizerName}</Text>
            </View>
            <Ionicons name="chatbubble-ellipses-outline" size={23} color={colors.primary} />
          </TouchableOpacity>
        )}

        {!canSubmit && (
          <View style={styles.notice}>
            <Ionicons name="information-circle-outline" size={20} color={isDark ? '#FBBF24' : '#92400E'} />
            <Text style={styles.noticeText}>
              {participant.status === 'CANCELLED'
                ? 'Đăng ký này đã bị hủy nên không thể gửi minh chứng.'
                : participant.status === 'ABSENT'
                  ? 'Tổ chức đã ghi nhận bạn vắng mặt nên không thể gửi thêm minh chứng.'
                  : 'Bạn chỉ có thể gửi minh chứng sau khi hoạt động kết thúc.'}
            </Text>
          </View>
        )}

        {participant.status === 'CONFIRMED' && (
          <View style={styles.confirmedNotice}>
            <Ionicons name="checkmark-circle-outline" size={20} color={isDark ? '#34D399' : '#047857'} />
            <Text style={styles.confirmedNoticeText}>Bạn đã được xác nhận và nhận Credit. Minh chứng gửi thêm sẽ được lưu vào hồ sơ hoạt động.</Text>
          </View>
        )}

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Ảnh minh chứng ({images.length}/{MAX_IMAGES})</Text>
          {canSubmit && (
            <TouchableOpacity onPress={pickImages}>
              <Text style={styles.changeText}>{images.length ? 'Chọn lại' : 'Chọn ảnh'}</Text>
            </TouchableOpacity>
          )}
        </View>
        <Text style={styles.helper}>Chọn từ 1–5 ảnh, tối đa 5 MB mỗi ảnh.</Text>

        {images.length > 0 ? (
          <View style={styles.imageGrid}>
            {images.map(image => (
              <TouchableOpacity key={image.id} onPress={() => setPreviewUrl(image.url)}>
                <Image source={{ uri: image.url }} style={styles.thumbnail} />
              </TouchableOpacity>
            ))}
          </View>
        ) : (
          <TouchableOpacity style={styles.emptyPicker} onPress={pickImages}>
            <Ionicons name="images-outline" size={42} color={colors.primary} />
            <Text style={styles.emptyTitle}>Chọn ảnh tham gia hoạt động</Text>
            <Text style={styles.helper}>Ảnh check-in, ảnh hoạt động hoặc giấy xác nhận</Text>
          </TouchableOpacity>
        )}

        <Text style={styles.sectionTitle}>Ghi chú</Text>
        {aiAnalysis && (
          <View
            style={{
              backgroundColor: isDark ? 'rgba(59,130,246,0.16)' : '#EFF6FF',
              borderColor: isDark ? 'rgba(96,165,250,0.4)' : '#BFDBFE',
              borderWidth: 1,
              borderRadius: Radius.md,
              padding: 12,
              marginBottom: 10,
            }}
          >
            <Text style={{ fontSize: 13, fontWeight: '700', color: isDark ? '#93C5FD' : '#1D4ED8' }}>
              🤖 Phân tích ảnh trên thiết bị ({aiAnalysis.engine} · {aiAnalysis.inferenceTimeMs}ms)
            </Text>
            <Text style={{ fontSize: 13, color: isDark ? '#DBEAFE' : '#1E3A8A', marginTop: 4 }}>
              • Phân loại: {aiAnalysis.labelVi} (Độ tin cậy {Math.round(aiAnalysis.confidence * 100)}%)
            </Text>
            <Text style={{ fontSize: 13, color: isDark ? '#DBEAFE' : '#1E3A8A', marginTop: 2 }}>
              • Điểm chất lượng ảnh: {aiAnalysis.qualityScore}/100
            </Text>
          </View>
        )}
        <TextInput
          style={[styles.noteInput, !canSubmit && styles.disabled]}
          value={note}
          onChangeText={setNote}
          editable={canSubmit}
          multiline
          maxLength={500}
          placeholder="Mô tả ngắn về quá trình tham gia (không bắt buộc)"
          placeholderTextColor={colors.textMuted}
        />
        <Text style={styles.counter}>{note.length}/500</Text>

        {selected.length > 0 && participant.evidence?.length > 0 && (
          <Text style={styles.replaceWarning}>Ảnh mới sẽ thay thế bộ minh chứng đã gửi trước đó.</Text>
        )}

        <TouchableOpacity
          style={[styles.submitButton, (!canSubmit || submitting) && styles.disabledButton]}
          onPress={submit}
          disabled={submitting}
        >
          {submitting
            ? <ActivityIndicator color={colors.onPrimary} />
            : <Text style={styles.submitText}>{participant.evidence?.length ? 'Cập nhật minh chứng' : 'Gửi minh chứng'}</Text>}
        </TouchableOpacity>
      </ScrollView>

      <Modal visible={!!previewUrl} transparent animationType="fade" onRequestClose={() => setPreviewUrl(undefined)}>
        <View style={styles.previewOverlay}>
          <TouchableOpacity style={styles.previewClose} onPress={() => setPreviewUrl(undefined)}>
            <Ionicons name="close" size={30} color="#FFFFFF" />
          </TouchableOpacity>
          {!!previewUrl && <Image source={{ uri: previewUrl }} style={styles.previewImage} resizeMode="contain" />}
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const createStyles = (colors: ColorScheme, isDark: boolean) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bgScreen },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bgScreen },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: Spacing.md, backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.border },
  iconButton: { width: 32, height: 32, justifyContent: 'center' },
  headerTitle: { fontSize: 18, fontWeight: '700', color: colors.textPrimary },
  content: { padding: Spacing.md, paddingBottom: 36 },
  activityTitle: { fontSize: 21, fontWeight: '700', color: colors.textPrimary },
  meta: { color: colors.textMuted, marginTop: 6, marginBottom: 18 },
  chatButton: { flexDirection: 'row', alignItems: 'center', padding: 12, borderWidth: 1, borderColor: colors.border, borderRadius: Radius.md, backgroundColor: colors.surfaceCard, marginBottom: 18 },
  chatAvatar: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary, marginRight: 10 },
  chatAvatarText: { color: colors.onPrimary, fontWeight: '700', fontSize: 16 },
  chatBody: { flex: 1 },
  chatTitle: { color: colors.textPrimary, fontWeight: '700', fontSize: 14 },
  chatName: { color: colors.textMuted, fontSize: 12, marginTop: 2 },
  notice: { flexDirection: 'row', gap: 8, padding: 12, backgroundColor: isDark ? 'rgba(245,158,11,0.16)' : '#FEF3C7', borderRadius: Radius.md, marginBottom: 18 },
  noticeText: { flex: 1, color: isDark ? '#FDE68A' : '#92400E', lineHeight: 19 },
  confirmedNotice: { flexDirection: 'row', gap: 8, padding: 12, backgroundColor: isDark ? 'rgba(16,185,129,0.16)' : '#D1FAE5', borderRadius: Radius.md, marginBottom: 18 },
  confirmedNoticeText: { flex: 1, color: isDark ? '#6EE7B7' : '#047857', lineHeight: 19 },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: colors.textPrimary, marginTop: 12, marginBottom: 8 },
  changeText: { color: colors.primary, fontWeight: '700', marginTop: 12 },
  helper: { color: colors.textMuted, fontSize: 13, lineHeight: 18 },
  imageGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginVertical: 14 },
  thumbnail: { width: 96, height: 96, borderRadius: Radius.md, backgroundColor: isDark ? colors.surfaceContainer : '#E2E8F0' },
  emptyPicker: { height: 170, borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.primary, borderRadius: Radius.lg, marginVertical: 14, alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: isDark ? 'rgba(16,185,129,0.1)' : '#F0FDFA' },
  emptyTitle: { color: colors.primary, fontWeight: '700' },
  noteInput: { minHeight: 110, padding: 12, borderWidth: 1, borderColor: colors.border, borderRadius: Radius.md, backgroundColor: colors.surfaceCard, color: colors.textPrimary, textAlignVertical: 'top' },
  counter: { textAlign: 'right', color: colors.textMuted, fontSize: 12, marginTop: 4 },
  replaceWarning: { color: isDark ? '#FBBF24' : '#B45309', fontSize: 13, marginTop: 8 },
  submitButton: { marginTop: 20, padding: 15, borderRadius: Radius.md, backgroundColor: colors.primary, alignItems: 'center' },
  submitText: { color: colors.onPrimary, fontWeight: '700', fontSize: 16 },
  disabled: { backgroundColor: isDark ? colors.surfaceContainer : '#F1F5F9' },
  disabledButton: { opacity: 0.5 },
  previewOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.9)', alignItems: 'center', justifyContent: 'center' },
  previewClose: { position: 'absolute', right: 18, top: 50, zIndex: 2, padding: 8 },
  previewImage: { width: '95%', height: '82%' },
});
