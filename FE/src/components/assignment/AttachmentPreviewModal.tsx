import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { VideoView, useVideoPlayer } from 'expo-video';
import { WebView } from 'react-native-webview';
import { useTheme } from '@theme';
import { openExternalUrlSafe } from '@utils/shareText';
import type { AssignmentAttachment } from '@domain/entities/Assignment';
import {
  buildInAppDocumentPreviewUrl,
  formatFileSize,
  resolveAttachmentKind,
  type AttachmentKind,
} from '@utils/assignmentGrading';

interface Props {
  visible: boolean;
  attachments: AssignmentAttachment[];
  initialIndex?: number;
  onClose: () => void;
}

const KIND_LABEL: Record<AttachmentKind, string> = {
  IMAGE: 'Ảnh',
  VIDEO: 'Video',
  AUDIO: 'Âm thanh',
  PDF: 'PDF',
  OFFICE: 'Tài liệu',
  ARCHIVE: 'Tệp nén',
  DOCUMENT: 'Tệp',
};

/**
 * Tách thành component con để `useVideoPlayer` chỉ khởi tạo khi đang mở video/audio
 * và tự động giải phóng AVPlayer / ExoPlayer ngay khi đóng modal hoặc chuyển tệp.
 */
function InAppMediaPlayer({
  url,
  name,
  isAudio,
}: {
  url: string;
  name: string;
  isAudio: boolean;
}) {
  if (Platform.OS === 'web') {
    if (isAudio) {
      return (
        <View style={styles.audioWrapper}>
          <View style={styles.audioArtwork}>
            <Ionicons name="musical-notes" size={56} color="#38BDF8" />
          </View>
          <Text style={styles.audioTitle} numberOfLines={2}>
            {name}
          </Text>
          <Text style={styles.audioHint}>Đang phát trực tiếp trong trình duyệt</Text>
          {React.createElement('audio', {
            src: url,
            controls: true,
            autoPlay: true,
            style: { width: '100%', marginTop: 4 },
          })}
        </View>
      );
    }
    return (
      <View style={styles.videoWrapper}>
        {React.createElement('video', {
          src: url,
          controls: true,
          autoPlay: true,
          playsInline: true,
          style: { width: '100%', height: '100%', maxHeight: '100%', objectFit: 'contain', backgroundColor: '#000' },
        })}
      </View>
    );
  }

  return <NativeMediaPlayer url={url} name={name} isAudio={isAudio} />;
}

function NativeMediaPlayer({
  url,
  name,
  isAudio,
}: {
  url: string;
  name: string;
  isAudio: boolean;
}) {
  const player = useVideoPlayer(url, (p) => {
    p.loop = false;
    p.play();
  });

  if (isAudio) {
    return (
      <View style={styles.audioWrapper}>
        <View style={styles.audioArtwork}>
          <Ionicons name="musical-notes" size={56} color="#38BDF8" />
        </View>
        <Text style={styles.audioTitle} numberOfLines={2}>
          {name}
        </Text>
        <Text style={styles.audioHint}>Đang phát trực tiếp trong ứng dụng</Text>
        <VideoView
          player={player}
          style={styles.audioControlsBar}
          nativeControls
          contentFit="contain"
          fullscreenOptions={{ enable: false }}
        />
      </View>
    );
  }

  return (
    <View style={styles.videoWrapper}>
      <VideoView
        player={player}
        style={styles.videoView}
        nativeControls
        contentFit="contain"
        fullscreenOptions={{ enable: true }}
      />
    </View>
  );
}

export default function AttachmentPreviewModal({
  visible,
  attachments,
  initialIndex = 0,
  onClose,
}: Props) {
  const { colors } = useTheme();
  const [index, setIndex] = useState(initialIndex);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    if (visible) {
      const clamped = Math.max(0, Math.min(initialIndex, Math.max(0, attachments.length - 1)));
      setIndex(clamped);
      setLoading(true);
      setLoadError(false);
    }
  }, [visible, initialIndex, attachments.length]);

  useEffect(() => {
    setLoading(true);
    setLoadError(false);
  }, [index]);

  const current = attachments[index];
  if (!visible || !current) return null;

  const kind = resolveAttachmentKind(current);
  const openExternal = () => {
    void openExternalUrlSafe(current.url, 'Không mở được tệp đính kèm');
  };

  const canPrev = index > 0;
  const canNext = index < attachments.length - 1;

  return (
    <Modal visible={visible} animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity onPress={onClose} style={styles.iconBtn} hitSlop={8}>
            <Ionicons name="close" size={24} color="#F8FAFC" />
          </TouchableOpacity>

          <View style={{ flex: 1, marginHorizontal: 10 }}>
            <Text style={styles.headerTitle} numberOfLines={1}>
              {current.name}
            </Text>
            <View style={styles.headerSubRow}>
              <View style={styles.typePill}>
                <Text style={styles.typePillText}>{KIND_LABEL[kind]}</Text>
              </View>
              {!!current.fileSize && (
                <Text style={styles.headerSubText}>{formatFileSize(current.fileSize)}</Text>
              )}
              {attachments.length > 1 && (
                <Text style={styles.headerSubText}>
                  • {index + 1}/{attachments.length}
                </Text>
              )}
            </View>
          </View>

          <TouchableOpacity onPress={openExternal} style={styles.externalBtn}>
            <Ionicons name="download-outline" size={16} color="#F8FAFC" />
            <Text style={styles.externalBtnText}>Tải / Mở</Text>
          </TouchableOpacity>
        </View>

        {/* Body */}
        <View style={styles.body}>
          {kind === 'IMAGE' && (
            <View style={styles.imageStage}>
              {loading && !loadError && (
                <ActivityIndicator size="large" color="#38BDF8" style={styles.centerOverlay} />
              )}
              {loadError ? (
                <View style={styles.fallbackCard}>
                  <Ionicons name="image-outline" size={44} color="#94A3B8" />
                  <Text style={styles.fallbackTitle}>Không thể tải ảnh xem trước</Text>
                  <TouchableOpacity
                    style={[styles.fallbackBtn, { backgroundColor: colors.primary }]}
                    onPress={openExternal}
                  >
                    <Ionicons name="open-outline" size={16} color="#FFF" />
                    <Text style={styles.fallbackBtnText}>Mở bằng trình duyệt</Text>
                  </TouchableOpacity>
                </View>
              ) : (
                <Image
                  key={current.url}
                  source={{ uri: current.url }}
                  style={styles.fullImage}
                  resizeMode="contain"
                  onLoadEnd={() => setLoading(false)}
                  onError={() => {
                    setLoading(false);
                    setLoadError(true);
                  }}
                />
              )}
            </View>
          )}

          {(kind === 'VIDEO' || kind === 'AUDIO') && (
            <InAppMediaPlayer
              key={current.url}
              url={current.url}
              name={current.name}
              isAudio={kind === 'AUDIO'}
            />
          )}

          {(kind === 'PDF' || kind === 'OFFICE' || kind === 'DOCUMENT') && (
            <View style={styles.webWrap}>
              {loadError ? (
                <View style={styles.fallbackCard}>
                  <Ionicons name="document-text-outline" size={44} color="#94A3B8" />
                  <Text style={styles.fallbackTitle}>Không thể xem trực tiếp tài liệu này</Text>
                  <Text style={styles.fallbackSub}>
                    Bạn có thể mở bằng trình duyệt hoặc tải tệp về máy để xem đầy đủ.
                  </Text>
                  <TouchableOpacity
                    style={[styles.fallbackBtn, { backgroundColor: colors.primary }]}
                    onPress={openExternal}
                  >
                    <Ionicons name="download-outline" size={16} color="#FFF" />
                    <Text style={styles.fallbackBtnText}>Tải về / Mở trình duyệt</Text>
                  </TouchableOpacity>
                </View>
              ) : Platform.OS === 'web' ? (
                <>
                  {React.createElement('iframe', {
                    key: current.url,
                    src: buildInAppDocumentPreviewUrl(current.url, 'web', current.name),
                    title: current.name,
                    onLoad: () => setLoading(false),
                    style: { width: '100%', height: '100%', border: 'none', backgroundColor: '#FFFFFF' },
                  })}
                  {loading && (
                    <View pointerEvents="none" style={styles.webLoadingOverlay}>
                      <ActivityIndicator size="large" color={colors.primary} />
                      <Text style={styles.webLoadingText}>Đang mở tài liệu trong ứng dụng...</Text>
                    </View>
                  )}
                </>
              ) : (
                <>
                  <WebView
                    key={`${current.url}-${Platform.OS}`}
                    source={{ uri: buildInAppDocumentPreviewUrl(current.url, Platform.OS, current.name) }}
                    style={styles.webView}
                    startInLoadingState
                    scalesPageToFit
                    javaScriptEnabled
                    domStorageEnabled
                    onLoadEnd={() => setLoading(false)}
                    onError={() => {
                      setLoading(false);
                      setLoadError(true);
                    }}
                    renderLoading={() => (
                      <View style={styles.webLoadingOverlay}>
                        <ActivityIndicator size="large" color={colors.primary} />
                        <Text style={styles.webLoadingText}>Đang mở tài liệu trong ứng dụng...</Text>
                      </View>
                    )}
                  />
                  {loading && (
                    <View pointerEvents="none" style={styles.webLoadingOverlay}>
                      <ActivityIndicator size="large" color={colors.primary} />
                      <Text style={styles.webLoadingText}>Đang mở tài liệu trong ứng dụng...</Text>
                    </View>
                  )}
                </>
              )}
            </View>
          )}

          {kind === 'ARCHIVE' && (
            <View style={styles.fallbackCard}>
              <Ionicons name="archive-outline" size={50} color="#F59E0B" />
              <Text style={styles.fallbackTitle}>{current.name}</Text>
              <Text style={styles.fallbackSub}>
                Tệp nén (.zip) cần mở bằng trình duyệt hoặc ứng dụng quản lý tệp trên thiết bị để giải nén.
              </Text>
              <TouchableOpacity
                style={[styles.fallbackBtn, { backgroundColor: colors.primary }]}
                onPress={openExternal}
              >
                <Ionicons name="download-outline" size={16} color="#FFF" />
                <Text style={styles.fallbackBtnText}>Tải tệp ZIP về máy</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>

        {/* Bottom Prev / Next bar when viewing multiple attachments */}
        {attachments.length > 1 && (
          <View style={styles.footer}>
            <TouchableOpacity
              style={[styles.navBtn, !canPrev && styles.navBtnDisabled]}
              disabled={!canPrev}
              onPress={() => setIndex((i) => Math.max(0, i - 1))}
            >
              <Ionicons name="chevron-back" size={18} color="#F8FAFC" />
              <Text style={styles.navBtnText}>Trước</Text>
            </TouchableOpacity>

            <Text style={styles.footerCounter}>
              Tệp {index + 1} / {attachments.length}
            </Text>

            <TouchableOpacity
              style={[styles.navBtn, !canNext && styles.navBtnDisabled]}
              disabled={!canNext}
              onPress={() => setIndex((i) => Math.min(attachments.length - 1, i + 1))}
            >
              <Text style={styles.navBtnText}>Tiếp</Text>
              <Ionicons name="chevron-forward" size={18} color="#F8FAFC" />
            </TouchableOpacity>
          </View>
        )}
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0B1220' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.1)',
    backgroundColor: '#0F172A',
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  headerTitle: { color: '#F8FAFC', fontSize: 14, fontWeight: '700' },
  headerSubRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 },
  typePill: {
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 5,
    backgroundColor: 'rgba(56,189,248,0.2)',
  },
  typePillText: { color: '#7DD3FC', fontSize: 10.5, fontWeight: '700' },
  headerSubText: { color: '#94A3B8', fontSize: 11.5 },
  externalBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  externalBtnText: { color: '#F8FAFC', fontSize: 12, fontWeight: '700' },

  body: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  imageStage: { flex: 1, width: '100%', justifyContent: 'center', alignItems: 'center' },
  fullImage: { width: '100%', height: '100%' },
  centerOverlay: { position: 'absolute', zIndex: 2 },

  videoWrapper: { flex: 1, width: '100%', justifyContent: 'center', backgroundColor: '#000' },
  videoView: { width: '100%', height: '100%' },

  audioWrapper: {
    width: '90%',
    maxWidth: 400,
    alignItems: 'center',
    padding: 24,
    borderRadius: 20,
    backgroundColor: '#1E293B',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  audioArtwork: {
    width: 110,
    height: 110,
    borderRadius: 55,
    backgroundColor: 'rgba(56,189,248,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  audioTitle: { color: '#F8FAFC', fontSize: 15, fontWeight: '700', textAlign: 'center' },
  audioHint: { color: '#94A3B8', fontSize: 12, marginTop: 4, marginBottom: 16 },
  audioControlsBar: { width: '100%', height: 64, borderRadius: 10, backgroundColor: '#0F172A' },

  webWrap: { flex: 1, width: '100%', backgroundColor: '#FFFFFF' },
  webView: { flex: 1, backgroundColor: '#FFFFFF' },
  webLoadingOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  webLoadingText: { color: '#334155', fontSize: 13, fontWeight: '600' },

  fallbackCard: {
    width: '86%',
    maxWidth: 360,
    padding: 22,
    borderRadius: 18,
    backgroundColor: '#1E293B',
    alignItems: 'center',
    gap: 10,
  },
  fallbackTitle: { color: '#F8FAFC', fontSize: 15, fontWeight: '700', textAlign: 'center' },
  fallbackSub: { color: '#CBD5E1', fontSize: 12.5, textAlign: 'center', lineHeight: 18 },
  fallbackBtn: {
    marginTop: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
  },
  fallbackBtnText: { color: '#FFF', fontSize: 13, fontWeight: '700' },

  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.1)',
    backgroundColor: '#0F172A',
  },
  navBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  navBtnDisabled: { opacity: 0.35 },
  navBtnText: { color: '#F8FAFC', fontSize: 13, fontWeight: '700' },
  footerCounter: { color: '#CBD5E1', fontSize: 12.5, fontWeight: '600' },
});
