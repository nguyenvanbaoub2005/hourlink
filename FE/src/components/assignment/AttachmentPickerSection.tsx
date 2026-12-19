import React, { useState } from 'react';
import {
  ActivityIndicator,
  Linking,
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
import { formatFileSize } from '@utils/assignmentGrading';

const MAX_FILES = 5;
const MAX_FILE_BYTES = 15 * 1024 * 1024;

interface Props {
  appointmentId: string;
  attachments: AssignmentAttachment[];
  onChange: (next: AssignmentAttachment[]) => void;
  label?: string;
}

export default function AttachmentPickerSection({
  appointmentId,
  attachments,
  onChange,
  label = 'Tệp đính kèm',
}: Props) {
  const { colors, isDark } = useTheme();
  const [uploading, setUploading] = useState(false);

  const remaining = MAX_FILES - attachments.length;

  const uploadSingle = async (uri: string, name: string, mimeType: string, size?: number) => {
    if (size && size > MAX_FILE_BYTES) {
      throw new Error(`Tệp "${name}" vượt quá giới hạn 15MB.`);
    }
    const formData = new FormData();
    formData.append('file', {
      uri: Platform.OS === 'ios' ? uri.replace('file://', '') : uri,
      name,
      type: mimeType,
    } as any);
    return container.assignmentRepository.uploadAttachment(appointmentId, formData);
  };

  const handlePickImages = async () => {
    if (remaining <= 0) {
      showAppAlert({ type: 'info', title: 'Đã đủ tệp', message: `Chỉ được đính kèm tối đa ${MAX_FILES} tệp.` });
      return;
    }
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      showAppAlert({
        type: 'warning',
        title: 'Cần quyền truy cập ảnh',
        message: 'Vui lòng cấp quyền thư viện ảnh trong cài đặt điện thoại để tải ảnh đính kèm.',
      });
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsMultipleSelection: true,
      selectionLimit: remaining,
      quality: 0.85,
    });
    if (result.canceled || !result.assets?.length) return;

    setUploading(true);
    const uploaded: AssignmentAttachment[] = [];
    try {
      for (const asset of result.assets.slice(0, remaining)) {
        const name = asset.fileName || `image_${Date.now()}.jpg`;
        const mime = asset.mimeType || 'image/jpeg';
        const res = await uploadSingle(asset.uri, name, mime, asset.fileSize);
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
      showAppAlert({ type: 'error', title: 'Lỗi tải tệp', message: msg });
    } finally {
      setUploading(false);
    }
  };

  const handlePickDocument = async () => {
    if (remaining <= 0) {
      showAppAlert({ type: 'info', title: 'Đã đủ tệp', message: `Chỉ được đính kèm tối đa ${MAX_FILES} tệp.` });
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
        'image/*',
      ],
      copyToCacheDirectory: true,
    });
    if (result.canceled || !result.assets?.[0]) return;

    const asset = result.assets[0];
    setUploading(true);
    try {
      const res = await uploadSingle(
        asset.uri,
        asset.name || `file_${Date.now()}`,
        asset.mimeType || 'application/octet-stream',
        asset.size
      );
      onChange([...attachments, res]);
    } catch (err: any) {
      const msg = err?.response?.data?.message || err?.message || 'Không thể tải tệp lên. Vui lòng thử lại.';
      showAppAlert({ type: 'error', title: 'Lỗi tải tệp', message: msg });
    } finally {
      setUploading(false);
    }
  };

  const removeAt = (index: number) => {
    onChange(attachments.filter((_, i) => i !== index));
  };

  return (
    <View style={styles.wrap}>
      <View style={styles.headerRow}>
        <Text style={[styles.label, { color: colors.onSurface }]}>
          {label} ({attachments.length}/{MAX_FILES})
        </Text>
        <Text style={[styles.hint, { color: colors.textMuted }]}>Ảnh, PDF, Word, PPT, ZIP ≤ 15MB</Text>
      </View>

      {attachments.length > 0 && (
        <View style={styles.list}>
          {attachments.map((att, idx) => (
            <View
              key={`${att.url}-${idx}`}
              style={[
                styles.fileRow,
                { backgroundColor: isDark ? colors.surfaceContainerHigh : '#F1F5F9', borderColor: colors.outlineVariant },
              ]}
            >
              <Ionicons
                name={att.fileType === 'IMAGE' ? 'image-outline' : 'document-attach-outline'}
                size={18}
                color={colors.primary}
              />
              <TouchableOpacity style={{ flex: 1 }} onPress={() => Linking.openURL(att.url)}>
                <Text style={[styles.fileName, { color: colors.onSurface }]} numberOfLines={1}>
                  {att.name}
                </Text>
                {!!att.fileSize && (
                  <Text style={[styles.fileSize, { color: colors.textMuted }]}>
                    {formatFileSize(att.fileSize)}
                  </Text>
                )}
              </TouchableOpacity>
              <TouchableOpacity onPress={() => removeAt(idx)} hitSlop={8}>
                <Ionicons name="close-circle" size={19} color={colors.error} />
              </TouchableOpacity>
            </View>
          ))}
        </View>
      )}

      {remaining > 0 && (
        <View style={styles.btnRow}>
          <TouchableOpacity
            style={[styles.pickBtn, { backgroundColor: colors.surfaceCard, borderColor: colors.outline }]}
            onPress={handlePickImages}
            disabled={uploading}
          >
            {uploading ? (
              <ActivityIndicator size="small" color={colors.primary} />
            ) : (
              <>
                <Ionicons name="images-outline" size={16} color={colors.primary} />
                <Text style={[styles.pickBtnText, { color: colors.onSurface }]}>Chọn ảnh (nhiều ảnh)</Text>
              </>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.pickBtn, { backgroundColor: colors.surfaceCard, borderColor: colors.outline }]}
            onPress={handlePickDocument}
            disabled={uploading}
          >
            <Ionicons name="document-outline" size={16} color={colors.secondary} />
            <Text style={[styles.pickBtnText, { color: colors.onSurface }]}>Chọn tệp</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginTop: 10 },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  label: { fontSize: 13, fontWeight: '700' },
  hint: { fontSize: 11 },
  list: { gap: 6, marginBottom: 8 },
  fileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  fileName: { fontSize: 13, fontWeight: '600' },
  fileSize: { fontSize: 11 },
  btnRow: { flexDirection: 'row', gap: 8 },
  pickBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    paddingHorizontal: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  pickBtnText: { fontSize: 12.5, fontWeight: '600' },
});
