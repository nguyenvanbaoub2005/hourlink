import React, { useEffect, useMemo, useState, useCallback } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, FlatList,
  ActivityIndicator, Alert, Image, Modal, ScrollView,
  Platform, TextInput
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter, useLocalSearchParams } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import SkillApi from '@api/skill';
import { useTheme, type ColorScheme } from '@theme';
import { safeGoBack } from '@utils/navigation';
import { openExternalUrlSafe } from '@utils/shareText';
import {
  analyzeEvidenceImageOnDevice,
  type OnDeviceEvidenceAnalysis,
} from '../../src/ai/onDeviceAi';

// ─── Types ─────────────────────────────────────────────────────────────────────
type Attachment = {
  id: string;
  fileUrl: string;
  publicId?: string | null;
  originalName: string;
  fileType: 'IMAGE' | 'DOCUMENT';
  fileSize: number;
  createdAt: string;
};

// ─── Helpers ────────────────────────────────────────────────────────────────────
function formatBytes(bytes: number): string {
  if (!bytes) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function getFileIcon(fileType: string, originalName: string): string {
  if (fileType === 'IMAGE') return 'image';
  const ext = originalName?.split('.').pop()?.toLowerCase() ?? '';
  if (ext === 'pdf') return 'document-text';
  if (['doc', 'docx'].includes(ext)) return 'document';
  if (['ppt', 'pptx'].includes(ext)) return 'easel';
  return 'attach';
}

// ─── Component ─────────────────────────────────────────────────────────────────
export default function SkillAttachmentsScreen() {
  const router = useRouter();
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);
  const { skillId, skillName } = useLocalSearchParams<{ skillId: string; skillName: string }>();

  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [previewImage, setPreviewImage] = useState<string | null>(null);
  
  const [renameModalVisible, setRenameModalVisible] = useState(false);
  const [fileToRename, setFileToRename] = useState<{uri: string, name: string, type: string, webFile?: File} | null>(null);
  const [newFileName, setNewFileName] = useState('');
  const [onDeviceAnalysis, setOnDeviceAnalysis] = useState<OnDeviceEvidenceAnalysis | null>(null);

  const fetchAttachments = useCallback(async () => {
    if (!skillId) {
      setLoading(false);
      return;
    }
    try {
      const res = await SkillApi.getAttachments(skillId);
      setAttachments(res.data?.data ?? []);
    } catch (e) {
      console.warn('Lỗi tải attachments:', e);
    } finally {
      setLoading(false);
    }
  }, [skillId]);

  useEffect(() => {
    fetchAttachments();
  }, [fetchAttachments]);

  // ── Upload ──────────────────────────────────────────────────────────────────
  const uploadFile = async (uri: string, name: string, type: string, webFile?: File) => {
    if (!skillId) return;
    setUploading(true);
    try {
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
          name: name,
          type: type,
        } as any);
      }

      await SkillApi.uploadAttachment(skillId, formData);
      Alert.alert('Thành công', 'File đã được upload!');
      await fetchAttachments();
    } catch (e: any) {
      const msg = e?.response?.data?.message ?? 'Không thể upload file. Vui lòng thử lại.';
      Alert.alert('Lỗi', msg);
    } finally {
      setUploading(false);
    }
  };

  const pickImage = async () => {
    try {
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Cần quyền truy cập', 'Vui lòng cấp quyền truy cập ảnh trong cài đặt.');
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: false,
        quality: 0.85,
      });
      if (!result.canceled && result.assets[0]) {
        const asset = result.assets[0];
        const name = asset.fileName ?? `image_${Date.now()}.jpg`;
        const type = asset.mimeType ?? 'image/jpeg';
        const analysis = await analyzeEvidenceImageOnDevice(
          {
            uri: asset.uri,
            width: asset.width,
            height: asset.height,
            fileSize: asset.fileSize,
            fileName: asset.fileName,
            mimeType: asset.mimeType,
          },
          skillName || 'Kỹ năng',
        );
        setOnDeviceAnalysis(analysis);
        setFileToRename({ uri: asset.uri, name, type, webFile: (asset as any).file });
        setNewFileName(analysis.suggestedTitle);
        setRenameModalVisible(true);
      }
    } catch (e) {
      console.warn('Lỗi chọn ảnh minh chứng:', e);
      Alert.alert('Lỗi', 'Không thể chọn tệp lúc này. Vui lòng thử lại.');
    }
  };

  const pickDocument = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: [
          'application/pdf',
          'application/msword',
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          'application/vnd.ms-powerpoint',
          'application/vnd.openxmlformats-officedocument.presentationml.presentation',
        ],
        copyToCacheDirectory: true,
      });
      if (!result.canceled && result.assets[0]) {
        const asset = result.assets[0];
        setOnDeviceAnalysis(null);
        setFileToRename({
          uri: asset.uri,
          name: asset.name,
          type: asset.mimeType ?? 'application/octet-stream',
          webFile: (asset as any).file,
        });
        setNewFileName(asset.name);
        setRenameModalVisible(true);
      }
    } catch (e) {
      console.warn('Lỗi chọn tài liệu minh chứng:', e);
      Alert.alert('Lỗi', 'Không thể chọn tệp lúc này. Vui lòng thử lại.');
    }
  };

  const showUploadOptions = () => {
    Alert.alert(
      'Thêm minh chứng',
      'Chọn loại file bạn muốn upload',
      [
        { text: 'Tải ảnh lên', onPress: pickImage },
        { text: 'Tải tệp lên', onPress: pickDocument },
        { text: 'Hủy', style: 'cancel' },
      ]
    );
  };

  // ── Delete ──────────────────────────────────────────────────────────────────
  const handleDelete = (attachment: Attachment) => {
    Alert.alert(
      'Xác nhận xóa',
      `Bạn có chắc muốn xóa "${attachment.originalName}"?`,
      [
        { text: 'Hủy', style: 'cancel' },
        {
          text: 'Xóa',
          style: 'destructive',
          onPress: async () => {
            try {
              await SkillApi.deleteAttachment(attachment.id);
              setAttachments(prev => prev.filter(a => a.id !== attachment.id));
            } catch (e) {
              Alert.alert('Lỗi', 'Không thể xóa file này.');
            }
          },
        },
      ]
    );
  };

  // ── Render item ─────────────────────────────────────────────────────────────
  const renderItem = ({ item }: { item: Attachment }) => {
    const isImage = item.fileType === 'IMAGE';
    const iconName = getFileIcon(item.fileType, item.originalName) as any;

    return (
      <TouchableOpacity
        style={styles.card}
        onPress={() => isImage ? setPreviewImage(item.fileUrl) : void openExternalUrlSafe(item.fileUrl, 'Không mở được tài liệu')}
        activeOpacity={0.85}
      >
        {/* Thumbnail / Icon */}
        <View style={[styles.thumbBox, isImage && styles.thumbBoxImg]}>
          {isImage ? (
            <Image source={{ uri: item.fileUrl }} style={styles.thumb} resizeMode="cover" />
          ) : (
            <View style={styles.docIconBox}>
              <Ionicons name={iconName} size={30} color={colors.primary} />
            </View>
          )}
        </View>

        {/* Info */}
        <View style={styles.cardInfo}>
          <Text style={styles.fileName} numberOfLines={1}>{item.originalName}</Text>
          <View style={styles.metaRow}>
            <View style={[styles.typeBadge, isImage ? styles.badgeImg : styles.badgeDoc]}>
              <Ionicons name={isImage ? 'image-outline' : 'document-text-outline'} size={12} color={isImage ? '#3B82F6' : '#F97316'} />
              <Text style={[styles.typeText, isImage ? styles.typeTextImg : styles.typeTextDoc]}>
                {isImage ? 'Ảnh' : 'Tài liệu'}
              </Text>
            </View>
            <Text style={styles.sizeText}>{formatBytes(item.fileSize)}</Text>
          </View>
          <Text style={styles.openHint}>{isImage ? 'Nhấn để xem ảnh' : 'Nhấn để mở file'}</Text>
        </View>

        {/* Delete button */}
        <TouchableOpacity style={styles.deleteBtn} onPress={() => handleDelete(item)} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
          <Ionicons name="trash-outline" size={20} color="#ef4444" />
        </TouchableOpacity>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => safeGoBack(router, '/profile/skills')} style={styles.navIcon}>
          <Ionicons name="chevron-back" size={26} color={colors.textPrimary} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>Minh chứng kỹ năng</Text>
          <Text style={styles.headerSub} numberOfLines={1}>{skillName}</Text>
        </View>
        <TouchableOpacity
          style={[styles.addBtn, uploading && { opacity: 0.5 }]}
          onPress={showUploadOptions}
          disabled={uploading}
        >
          {uploading
            ? <ActivityIndicator size="small" color="#fff" />
            : <Ionicons name="add" size={22} color="#fff" />
          }
        </TouchableOpacity>
      </View>

      {/* Content */}
      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : attachments.length === 0 ? (
        <View style={styles.emptyBox}>
          <View style={styles.emptyIllustration}>
            <Ionicons name="cloud-upload-outline" size={60} color={colors.primary} />
          </View>
          <Text style={styles.emptyTitle}>Chưa có minh chứng nào</Text>
          <Text style={styles.emptyDesc}>
            Upload ảnh chứng chỉ, bằng cấp, hay tài liệu để tăng độ tin cậy và thu hút người học.
          </Text>
          <TouchableOpacity style={styles.uploadBtn} onPress={showUploadOptions}>
            <Ionicons name="add-circle-outline" size={20} color="#fff" />
            <Text style={styles.uploadBtnText}>Thêm minh chứng đầu tiên</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={attachments}
          keyExtractor={i => i.id}
          renderItem={renderItem}
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
          ListHeaderComponent={
            <TouchableOpacity style={styles.addMoreRow} onPress={showUploadOptions} disabled={uploading}>
              <View style={styles.addMoreLeft}>
                <View style={styles.addMoreIcon}>
                  {uploading
                    ? <ActivityIndicator size="small" color={colors.primary} />
                    : <Ionicons name="add" size={22} color={colors.primary} />
                  }
                </View>
                <Text style={styles.addMoreText}>{uploading ? 'Đang upload...' : 'Thêm minh chứng mới'}</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
            </TouchableOpacity>
          }
        />
      )}

      {/* Image Preview Modal */}
      <Modal visible={!!previewImage} transparent animationType="fade" onRequestClose={() => setPreviewImage(null)}>
        <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setPreviewImage(null)}>
          <View style={styles.modalContent}>
            <TouchableOpacity style={styles.modalClose} onPress={() => setPreviewImage(null)}>
              <Ionicons name="close" size={28} color="#fff" />
            </TouchableOpacity>
            {previewImage && (
              <Image
                source={{ uri: previewImage }}
                style={styles.previewImg}
                resizeMode="contain"
              />
            )}
          </View>
        </TouchableOpacity>
      </Modal>

      {/* Rename Modal */}
      <Modal visible={renameModalVisible} transparent animationType="fade" onRequestClose={() => { setRenameModalVisible(false); setOnDeviceAnalysis(null); setFileToRename(null); }}>
        <View style={styles.renameOverlay}>
          <View style={styles.renameBox}>
            <Text style={styles.renameTitle}>Đổi tên file</Text>
            <Text style={styles.renameSub}>Nhập tên hiển thị cho file này trước khi tải lên</Text>
            {onDeviceAnalysis && (
              <View
                style={{
                  backgroundColor: isDark ? 'rgba(16, 185, 129, 0.14)' : '#F0FDF4',
                  borderColor: isDark ? 'rgba(52, 211, 153, 0.35)' : '#86EFAC',
                  borderWidth: 1,
                  borderRadius: 10,
                  padding: 10,
                  marginBottom: 12,
                }}
              >
                <Text style={{ fontSize: 12, fontWeight: '700', color: isDark ? '#6EE7B7' : '#15803D' }}>
                  🤖 On-Device AI ({onDeviceAnalysis.engine} · {onDeviceAnalysis.inferenceTimeMs}ms)
                </Text>
                <Text style={{ fontSize: 13, color: isDark ? '#A7F3D0' : '#166534', marginTop: 3 }}>
                  Nhãn: {onDeviceAnalysis.labelVi} ({Math.round(onDeviceAnalysis.confidence * 100)}%)
                </Text>
                <Text style={{ fontSize: 12, color: isDark ? '#6EE7B7' : '#15803D', marginTop: 2 }}>
                  Chất lượng ảnh: {onDeviceAnalysis.qualityScore}/100
                </Text>
              </View>
            )}
            <TextInput
              style={styles.renameInput}
              value={newFileName}
              onChangeText={setNewFileName}
              autoFocus
              selectTextOnFocus
            />
            <View style={styles.renameActions}>
              <TouchableOpacity style={[styles.renameBtn, styles.renameCancel]} onPress={() => { setRenameModalVisible(false); setOnDeviceAnalysis(null); setFileToRename(null); }}>
                <Text style={styles.renameCancelText}>Hủy</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.renameBtn, styles.renameConfirm]} onPress={async () => {
                if (!fileToRename || !newFileName.trim()) return;
                setRenameModalVisible(false);
                // Ensure extension is kept
                let finalName = newFileName.trim();
                const ext = fileToRename.name.split('.').pop();
                if (ext && !finalName.toLowerCase().endsWith(`.${ext.toLowerCase()}`)) {
                  finalName = `${finalName}.${ext}`;
                }
                await uploadFile(fileToRename.uri, finalName, fileToRename.type, fileToRename.webFile);
                setOnDeviceAnalysis(null);
                setFileToRename(null);
              }}>
                <Text style={styles.renameConfirmText}>Tải lên</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

// ─── Styles ─────────────────────────────────────────────────────────────────────
const createStyles = (colors: ColorScheme, isDark: boolean) => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bgScreen },

  // Header
  header: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingHorizontal: 16, paddingVertical: 12,
    backgroundColor: colors.surface,
    borderBottomWidth: 1, borderBottomColor: colors.border,
  },
  navIcon: { padding: 4 },
  headerTitle: { fontSize: 16, fontWeight: 'bold', color: colors.textPrimary },
  headerSub: { fontSize: 12, color: colors.textMuted, marginTop: 1 },
  addBtn: {
    width: 38, height: 38, borderRadius: 12,
    backgroundColor: colors.primary,
    alignItems: 'center', justifyContent: 'center',
  },

  // Empty state
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  emptyBox: {
    flex: 1, alignItems: 'center', justifyContent: 'center',
    paddingHorizontal: 32, gap: 12,
  },
  emptyIllustration: {
    width: 110, height: 110, borderRadius: 55,
    backgroundColor: isDark ? 'rgba(16, 185, 129, 0.16)' : '#ECFDF5',
    alignItems: 'center', justifyContent: 'center',
    marginBottom: 8,
  },
  emptyTitle: { fontSize: 18, fontWeight: 'bold', color: colors.textPrimary },
  emptyDesc: {
    fontSize: 14, color: colors.textSecondary, textAlign: 'center', lineHeight: 22,
  },
  uploadBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: colors.primary,
    paddingHorizontal: 24, paddingVertical: 14,
    borderRadius: 14, marginTop: 8,
  },
  uploadBtnText: { color: colors.onPrimary, fontSize: 15, fontWeight: 'bold' },

  // List
  list: { padding: 16, gap: 12 },

  addMoreRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    backgroundColor: colors.surfaceCard, borderRadius: 14, padding: 14,
    borderWidth: 1.5, borderColor: colors.primary, borderStyle: 'dashed',
    marginBottom: 4,
  },
  addMoreLeft: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  addMoreIcon: {
    width: 36, height: 36, borderRadius: 10,
    backgroundColor: isDark ? 'rgba(16, 185, 129, 0.16)' : '#ECFDF5',
    alignItems: 'center', justifyContent: 'center',
  },
  addMoreText: { fontSize: 15, fontWeight: '600', color: colors.primary },

  // Card
  card: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: colors.surfaceCard, borderRadius: 16, padding: 12,
    borderWidth: 1, borderColor: colors.border,
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05, shadowRadius: 6, elevation: 2,
    gap: 12,
  },
  thumbBox: {
    width: 64, height: 64, borderRadius: 12,
    backgroundColor: colors.surfaceContainer,
    overflow: 'hidden',
  },
  thumbBoxImg: { borderWidth: 1, borderColor: colors.border },
  thumb: { width: '100%', height: '100%' },
  docIconBox: {
    flex: 1, alignItems: 'center', justifyContent: 'center',
    backgroundColor: isDark ? 'rgba(16, 185, 129, 0.16)' : '#ECFDF5',
  },
  cardInfo: { flex: 1 },
  fileName: { fontSize: 14, fontWeight: '600', color: colors.textPrimary, marginBottom: 6 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 },
  typeBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8 },
  badgeImg: { backgroundColor: isDark ? 'rgba(59, 130, 246, 0.2)' : '#EFF6FF' },
  badgeDoc: { backgroundColor: isDark ? 'rgba(249, 115, 22, 0.2)' : '#FFF7ED' },
  typeText: { fontSize: 11, fontWeight: '600' },
  typeTextImg: { color: isDark ? '#60A5FA' : '#3B82F6' },
  typeTextDoc: { color: isDark ? '#FB923C' : '#F97316' },
  sizeText: { fontSize: 12, color: colors.textMuted },
  openHint: { fontSize: 11, color: colors.primary, fontWeight: '500' },

  deleteBtn: {
    padding: 8, borderRadius: 10, backgroundColor: isDark ? 'rgba(239, 68, 68, 0.16)' : '#FEF2F2',
  },

  // Preview modal
  modalOverlay: {
    flex: 1, backgroundColor: 'rgba(0,0,0,0.88)',
    justifyContent: 'center', alignItems: 'center',
  },
  modalContent: { width: '100%', height: '100%', justifyContent: 'center', alignItems: 'center' },
  modalClose: {
    position: 'absolute', top: 52, right: 20, zIndex: 10,
    width: 40, height: 40, borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center', justifyContent: 'center',
  },
  previewImg: { width: '95%', height: '80%' },

  // Rename modal
  renameOverlay: {
    flex: 1, backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center', alignItems: 'center',
    padding: 24,
  },
  renameBox: {
    width: '100%', backgroundColor: colors.surfaceCard,
    borderWidth: isDark ? 1 : 0, borderColor: colors.border,
    borderRadius: 20, padding: 20,
    shadowColor: '#000', shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15, shadowRadius: 12, elevation: 5,
  },
  renameTitle: { fontSize: 18, fontWeight: 'bold', color: colors.textPrimary, marginBottom: 6 },
  renameSub: { fontSize: 13, color: colors.textSecondary, marginBottom: 16 },
  renameInput: {
    borderWidth: 1, borderColor: colors.border,
    borderRadius: 12, padding: 12, fontSize: 15,
    color: colors.textPrimary, backgroundColor: colors.surfaceContainer,
    marginBottom: 20,
  },
  renameActions: { flexDirection: 'row', gap: 12 },
  renameBtn: {
    flex: 1, paddingVertical: 12, borderRadius: 12,
    alignItems: 'center', justifyContent: 'center',
  },
  renameCancel: { backgroundColor: isDark ? colors.surfaceContainerHigh : '#F1F5F9' },
  renameConfirm: { backgroundColor: colors.primary },
  renameCancelText: { color: colors.textSecondary, fontWeight: '600', fontSize: 15 },
  renameConfirmText: { color: colors.onPrimary, fontWeight: 'bold', fontSize: 15 },
});
