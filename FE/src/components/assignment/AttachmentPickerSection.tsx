import React, { useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import { useTheme } from '@theme';
import { container } from '@di/container';
import { showAppAlert } from '@components/AppAlertModal';
import type { AssignmentAttachment } from '@domain/entities/Assignment';
import {
  formatFileSize,
  MAX_ASSIGNMENT_FILES,
  resolveAttachmentKind,
  validateAttachmentBeforeUpload,
  type AttachmentKind,
} from '@utils/assignmentGrading';
import AttachmentPreviewModal from './AttachmentPreviewModal';

interface Props {
  appointmentId: string;
  attachments: AssignmentAttachment[];
  onChange: (next: AssignmentAttachment[]) => void;
  label?: string;
}

const KIND_ICON: Record<AttachmentKind, { name: keyof typeof Ionicons.glyphMap; color: string }> = {
  IMAGE: { name: 'image-outline', color: '#0EA5E9' },
  VIDEO: { name: 'videocam-outline', color: '#7C3AED' },
  AUDIO: { name: 'musical-notes-outline', color: '#059669' },
  PDF: { name: 'document-text-outline', color: '#DC2626' },
  OFFICE: { name: 'document-outline', color: '#2563EB' },
  ARCHIVE: { name: 'archive-outline', color: '#D97706' },
  DOCUMENT: { name: 'document-attach-outline', color: '#475569' },
};

export default function AttachmentPickerSection({
  appointmentId,
  attachments,
  onChange,
  label = 'Tệp đính kèm',
}: Props) {
  const { colors, isDark } = useTheme();
  const [uploadingLabel, setUploadingLabel] = useState<string | null>(null);
  const [previewIndex, setPreviewIndex] = useState<number | null>(null);

  const uploading = uploadingLabel !== null;
  const remaining = MAX_ASSIGNMENT_FILES - attachments.length;

  const uploadSingle = async (
    uri: string,
    name: string,
    mimeType: string,
    size?: number,
    webFile?: File
  ) => {
    const validationErr = validateAttachmentBeforeUpload({ name, mimeType, size });
    if (validationErr) {
      throw new Error(validationErr);
    }
    const formData = new FormData();
    if (Platform.OS === 'web') {
      if (webFile) {
        formData.append('file', webFile, name);
      } else {
        const resp = await fetch(uri);
        const blob = await resp.blob();
        formData.append('file', blob, name);
      }
    } else {
      formData.append('file', {
        uri: Platform.OS === 'ios' ? uri.replace('file://', '') : uri,
        name,
        type: mimeType,
      } as any);
    }
    return container.assignmentRepository.uploadAttachment(appointmentId, formData);
  };

  const ensureMediaPermission = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      showAppAlert({
        type: 'warning',
        title: 'Cần quyền thư viện',
        message: 'Vui lòng cấp quyền truy cập thư viện ảnh/video trong cài đặt thiết bị để đính kèm.',
      });
      return false;
    }
    return true;
  };

  const handlePickImages = async () => {
    if (remaining <= 0) {
      showAppAlert({
        type: 'info',
        title: 'Đã đủ tệp',
        message: `Chỉ được đính kèm tối đa ${MAX_ASSIGNMENT_FILES} tệp.`,
      });
      return;
    }
    if (!(await ensureMediaPermission())) return;

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: true,
      selectionLimit: remaining,
      quality: 0.85,
    });
    if (result.canceled || !result.assets?.length) return;

    const batch = result.assets.slice(0, remaining);
    const uploaded: AssignmentAttachment[] = [];
    try {
      for (let i = 0; i < batch.length; i++) {
        const asset = batch[i];
        setUploadingLabel(`Đang tải ảnh ${i + 1}/${batch.length}...`);
        const name = asset.fileName || `image_${Date.now()}_${i}.jpg`;
        const mime = asset.mimeType || 'image/jpeg';
        const res = await uploadSingle(
          asset.uri,
          name,
          mime,
          asset.fileSize,
          (asset as any).file
        );
        uploaded.push(res);
      }
      if (uploaded.length > 0) {
        onChange([...attachments, ...uploaded]);
      }
    } catch (err: any) {
      if (uploaded.length > 0) {
        onChange([...attachments, ...uploaded]);
      }
      const msg = err?.response?.data?.message || err?.message || 'Không thể tải ảnh lên. Vui lòng thử lại.';
      showAppAlert({ type: 'error', title: 'Lỗi tải ảnh', message: msg });
    } finally {
      setUploadingLabel(null);
    }
  };

  const handlePickVideo = async () => {
    if (remaining <= 0) {
      showAppAlert({
        type: 'info',
        title: 'Đã đủ tệp',
        message: `Chỉ được đính kèm tối đa ${MAX_ASSIGNMENT_FILES} tệp.`,
      });
      return;
    }
    if (!(await ensureMediaPermission())) return;

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['videos'],
      allowsMultipleSelection: false,
      videoExportPreset: ImagePicker.VideoExportPreset.MediumQuality,
    });
    if (result.canceled || !result.assets?.[0]) return;

    const asset = result.assets[0];
    setUploadingLabel('Đang tải video lên (có thể mất vài chục giây)...');
    try {
      const name = asset.fileName || `video_${Date.now()}.mp4`;
      const mime = asset.mimeType || (name.toLowerCase().endsWith('.mov') ? 'video/quicktime' : 'video/mp4');
      const res = await uploadSingle(asset.uri, name, mime, asset.fileSize);
      onChange([...attachments, res]);
    } catch (err: any) {
      const msg = err?.response?.data?.message || err?.message || 'Không thể tải video lên. Vui lòng thử lại.';
      showAppAlert({ type: 'error', title: 'Lỗi tải video', message: msg });
    } finally {
      setUploadingLabel(null);
    }
  };

  const handlePickDocument = async () => {
    if (remaining <= 0) {
      showAppAlert({
        type: 'info',
        title: 'Đã đủ tệp',
        message: `Chỉ được đính kèm tối đa ${MAX_ASSIGNMENT_FILES} tệp.`,
      });
      return;
    }
    const result = await DocumentPicker.getDocumentAsync({
      type: [
        'application/pdf',
        'application/msword',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'application/vnd.ms-powerpoint',
        'application/vnd.openxmlformats-officedocument.presentationml.presentation',
        'application/zip',
        'application/x-zip-compressed',
        'audio/*',
        'video/*',
        'image/*',
      ],
      copyToCacheDirectory: true,
    });
    if (result.canceled || !result.assets?.[0]) return;

    const asset = result.assets[0];
    setUploadingLabel('Đang tải tệp lên...');
    try {
      const res = await uploadSingle(
        asset.uri,
        asset.name || `file_${Date.now()}`,
        asset.mimeType || 'application/octet-stream',
        asset.size,
        (asset as any).file
      );
      onChange([...attachments, res]);
    } catch (err: any) {
      const msg = err?.response?.data?.message || err?.message || 'Không thể tải tệp lên. Vui lòng thử lại.';
      showAppAlert({ type: 'error', title: 'Lỗi tải tệp', message: msg });
    } finally {
      setUploadingLabel(null);
    }
  };

  const removeAt = (index: number) => {
    onChange(attachments.filter((_, i) => i !== index));
  };

  return (
    <View style={styles.wrap}>
      <View style={styles.headerRow}>
        <Text style={[styles.label, { color: colors.onSurface }]}>
          {label} ({attachments.length}/{MAX_ASSIGNMENT_FILES})
        </Text>
      </View>
      <Text style={[styles.hint, { color: colors.textMuted }]}>
        Ảnh / PDF / Word / PPT / ZIP ≤ 10MB • Video / Âm thanh ≤ 50MB
      </Text>

      {attachments.length > 0 && (
        <View style={styles.list}>
          {attachments.map((att, idx) => {
            const kind = resolveAttachmentKind(att);
            const iconMeta = KIND_ICON[kind];
            return (
              <View
                key={`${att.url}-${idx}`}
                style={[
                  styles.fileRow,
                  {
                    backgroundColor: isDark ? colors.surfaceContainerHigh : '#F1F5F9',
                    borderColor: colors.outlineVariant,
                  },
                ]}
              >
                <TouchableOpacity
                  style={styles.fileMain}
                  activeOpacity={0.75}
                  onPress={() => setPreviewIndex(idx)}
                >
                  {kind === 'IMAGE' ? (
                    <Image source={{ uri: att.url }} style={styles.thumb} />
                  ) : (
                    <View
                      style={[
                        styles.iconCircle,
                        { backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : '#FFFFFF' },
                      ]}
                    >
                      <Ionicons name={iconMeta.name} size={18} color={iconMeta.color} />
                    </View>
                  )}
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.fileName, { color: colors.onSurface }]} numberOfLines={1}>
                      {att.name}
                    </Text>
                    <Text style={[styles.fileSize, { color: colors.textMuted }]}>
                      {att.fileSize ? `${formatFileSize(att.fileSize)} • ` : ''}
                      Chạm để xem
                    </Text>
                  </View>
                </TouchableOpacity>

                <TouchableOpacity onPress={() => removeAt(idx)} hitSlop={8}>
                  <Ionicons name="close-circle" size={20} color={colors.error} />
                </TouchableOpacity>
              </View>
            );
          })}
        </View>
      )}

      {uploading && (
        <View
          style={[
            styles.uploadingBanner,
            { backgroundColor: isDark ? colors.surfaceContainer : '#EFF6FF', borderColor: colors.outlineVariant },
          ]}
        >
          <ActivityIndicator size="small" color={colors.primary} />
          <Text style={[styles.uploadingText, { color: colors.onSurface }]}>{uploadingLabel}</Text>
        </View>
      )}

      {remaining > 0 && (
        <View style={styles.btnRow}>
          <TouchableOpacity
            style={[styles.pickBtn, { backgroundColor: colors.surfaceCard, borderColor: colors.outline }]}
            onPress={handlePickImages}
            disabled={uploading}
          >
            <Ionicons name="images-outline" size={16} color="#0EA5E9" />
            <Text style={[styles.pickBtnText, { color: colors.onSurface }]}>Ảnh</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.pickBtn, { backgroundColor: colors.surfaceCard, borderColor: colors.outline }]}
            onPress={handlePickVideo}
            disabled={uploading}
          >
            <Ionicons name="videocam-outline" size={16} color="#7C3AED" />
            <Text style={[styles.pickBtnText, { color: colors.onSurface }]}>Video</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.pickBtn, { backgroundColor: colors.surfaceCard, borderColor: colors.outline }]}
            onPress={handlePickDocument}
            disabled={uploading}
          >
            <Ionicons name="document-attach-outline" size={16} color={colors.primary} />
            <Text style={[styles.pickBtnText, { color: colors.onSurface }]}>Tệp / Audio</Text>
          </TouchableOpacity>
        </View>
      )}

      <AttachmentPreviewModal
        visible={previewIndex !== null}
        attachments={attachments}
        initialIndex={previewIndex ?? 0}
        onClose={() => setPreviewIndex(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginTop: 10 },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  label: { fontSize: 13, fontWeight: '700' },
  hint: { fontSize: 11, marginTop: 2, marginBottom: 8 },
  list: { gap: 6, marginBottom: 8 },
  fileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
  },
  fileMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 9 },
  thumb: { width: 38, height: 38, borderRadius: 7, backgroundColor: '#CBD5E1' },
  iconCircle: {
    width: 38,
    height: 38,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fileName: { fontSize: 13, fontWeight: '600' },
  fileSize: { fontSize: 11, marginTop: 1 },
  uploadingBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    marginBottom: 8,
  },
  uploadingText: { fontSize: 12, fontWeight: '600', flex: 1 },
  btnRow: { flexDirection: 'row', gap: 7 },
  pickBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 9,
    paddingHorizontal: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  pickBtnText: { fontSize: 12, fontWeight: '700' },
});
