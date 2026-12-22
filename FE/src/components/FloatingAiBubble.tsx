import { Platform, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useRouter, useSegments } from 'expo-router';
import { PressableScale, useTheme } from '@theme';

export default function FloatingAiBubble() {
  const router = useRouter();
  const segments = useSegments();
  const { isDark } = useTheme();

  const rootSegment = String(segments[0] ?? '');
  const tabSegment = String(segments[1] ?? '');
  if (rootSegment !== '(tabs)' || tabSegment === 'post') {
    return null;
  }

  return (
    <View style={styles.wrapper} pointerEvents="box-none">
      <PressableScale
        style={styles.button}
        onPress={() => router.push('/profile/ai-assistant' as any)}
        accessibilityRole="button"
        accessibilityLabel="Mở Trợ lý AI HourLink"
      >
        <LinearGradient
          colors={isDark ? ['#14B8A6', '#2563EB'] : ['#0D9488', '#1D4ED8']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.gradient}
        >
          <Ionicons name="sparkles" size={24} color="#FFFFFF" />
        </LinearGradient>
        <View style={[styles.badge, { borderColor: isDark ? '#0F172A' : '#FFFFFF' }]}>
          <Text style={styles.badgeText}>AI</Text>
        </View>
      </PressableScale>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    right: 16,
    bottom: 74,
    zIndex: 50,
  },
  button: {
    width: 54,
    height: 54,
    borderRadius: 27,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.28,
    shadowRadius: 10,
    elevation: 8,
    ...(Platform.OS === 'web' ? { cursor: 'pointer' as any } : {}),
  },
  gradient: {
    width: 54,
    height: 54,
    borderRadius: 27,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    position: 'absolute',
    top: -3,
    right: -3,
    backgroundColor: '#F59E0B',
    borderWidth: 2,
    borderRadius: 9,
    paddingHorizontal: 4,
    paddingVertical: 1,
    minWidth: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
});
