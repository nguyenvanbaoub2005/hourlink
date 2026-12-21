import React, { useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Platform,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Fonts, Spacing, Radius } from '@constants/Colors';
import { useTheme } from '@theme/ThemeContext';
import type { ColorScheme } from '@theme/colors';
import Logo from '@components/Logo';
import { StatusBar } from 'expo-status-bar';

const SLIDES = [
  {
    id: '1',
    title: 'Time Credit',
    subtitle: 'Mỗi giờ hỗ trợ = 1 Time Credit',
    description:
      'Không dùng tiền — bạn đổi thời gian và kỹ năng. Giúp người khác 1 giờ, nhận về 1 Time Credit để dùng khi bạn cần.',
  },
  {
    id: '2',
    title: 'Chia sẻ kỹ năng',
    subtitle: 'Ai cũng có điều gì đó để dạy',
    description:
      'Lập trình, nấu ăn, thiết kế, ngoại ngữ... Đăng ký kỹ năng của bạn và kết nối với người cần. AI sẽ gợi ý người phù hợp nhất.',
  },
  {
    id: '3',
    title: 'Cộng đồng tin cậy',
    subtitle: 'Được xây dựng trên sự tin tưởng',
    description:
      'Xác minh OTP và QR khi gặp mặt. Đánh giá đa chiều sau mỗi buổi. Huy hiệu và điểm uy tín giúp bạn nổi bật.',
  },
];

export default function OnboardingScreen() {
  const { colors, isDark } = useTheme();
  const { width } = useWindowDimensions();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const router = useRouter();
  const [currentIndex, setCurrentIndex] = useState(0);
  const flatListRef = useRef<FlatList>(null);
  const isWeb = Platform.OS === 'web';

  const onScroll = (event: any) => {
    if (isWeb || width <= 0) return;
    const raw = Math.round(event.nativeEvent.contentOffset.x / width);
    const clamped = Math.max(0, Math.min(SLIDES.length - 1, raw));
    if (clamped !== currentIndex) {
      setCurrentIndex(clamped);
    }
  };

  const goToSlide = (index: number) => {
    const clamped = Math.max(0, Math.min(SLIDES.length - 1, index));
    setCurrentIndex(clamped);
    if (!isWeb && width > 0) {
      flatListRef.current?.scrollToOffset({ offset: clamped * width, animated: true });
    }
  };

  const handleNext = () => {
    if (currentIndex < SLIDES.length - 1) {
      goToSlide(currentIndex + 1);
    } else {
      router.replace('/(auth)/login');
    }
  };

  const handleSkip = () => {
    router.replace('/(auth)/login');
  };

  const renderSlideContent = (item: (typeof SLIDES)[0]) => (
    <>
      <Logo size={100} style={{ marginBottom: 40 }} />
      <View style={styles.textContainer}>
        <Text style={styles.title}>{item.title}</Text>
        <Text
          style={[
            styles.subtitle,
            {
              color:
                item.id === '2'
                  ? colors.accent
                  : item.id === '3'
                    ? isDark
                      ? '#38BDF8'
                      : '#0284C7'
                    : colors.primary,
            },
          ]}
        >
          {item.subtitle}
        </Text>
        <Text style={styles.description}>{item.description}</Text>
      </View>
    </>
  );

  const renderItem = ({ item }: { item: (typeof SLIDES)[0] }) => (
    <View style={[styles.slide, { width }]}>{renderSlideContent(item)}</View>
  );

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style={isDark ? 'light' : 'dark'} />

      <View style={[styles.innerWrap, isWeb && styles.webShell]}>
        <View style={styles.header}>
          <TouchableOpacity onPress={handleSkip} hitSlop={10} activeOpacity={0.7}>
            <Text style={styles.skipText}>Bỏ qua</Text>
          </TouchableOpacity>
        </View>

        {isWeb ? (
          <View style={styles.webSlideArea}>{renderSlideContent(SLIDES[currentIndex])}</View>
        ) : (
          <FlatList
            ref={flatListRef}
            data={SLIDES}
            keyExtractor={(item) => item.id}
            renderItem={renderItem}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            onScroll={onScroll}
            onMomentumScrollEnd={onScroll}
            scrollEventThrottle={16}
            bounces={false}
            getItemLayout={(_, index) => ({
              length: width,
              offset: width * index,
              index,
            })}
          />
        )}

        <View style={styles.footer}>
          <View style={styles.pagination}>
            {SLIDES.map((slide, index) => (
              <TouchableOpacity
                key={slide.id}
                onPress={() => goToSlide(index)}
                hitSlop={8}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel={`Chuyển đến trang giới thiệu ${index + 1}`}
              >
                <View
                  style={[
                    styles.dot,
                    currentIndex === index && styles.dotActive,
                    currentIndex === index && index === 1 && { backgroundColor: colors.accent },
                  ]}
                />
              </TouchableOpacity>
            ))}
          </View>

          <TouchableOpacity style={styles.nextButton} onPress={handleNext} activeOpacity={0.85}>
            <Text style={styles.nextButtonText}>
              {currentIndex === SLIDES.length - 1 ? 'Bắt đầu ngay' : 'Tiếp theo'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </SafeAreaView>
  );
}

const createStyles = (colors: ColorScheme) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.bgScreen,
    },
    innerWrap: {
      flex: 1,
    },
    webShell: {
      width: '100%',
      maxWidth: 520,
      alignSelf: 'center',
    },
    header: {
      flexDirection: 'row',
      justifyContent: 'flex-end',
      paddingHorizontal: Spacing.xl,
      paddingTop: Spacing.lg,
    },
    skipText: {
      color: colors.textSecondary,
      fontSize: 16,
      fontFamily: Fonts.medium,
      fontWeight: '600',
    },
    slide: {
      paddingHorizontal: Spacing.xl,
      paddingTop: Spacing.xl,
    },
    webSlideArea: {
      flex: 1,
      justifyContent: 'center',
      paddingHorizontal: Spacing.xl,
      paddingVertical: Spacing.xl,
    },
    textContainer: {
      paddingRight: Spacing.md,
    },
    title: {
      fontSize: 32,
      fontWeight: 'bold',
      color: colors.textPrimary,
      fontFamily: Fonts.bold,
      marginBottom: Spacing.sm,
    },
    subtitle: {
      fontSize: 18,
      fontWeight: '600',
      fontFamily: Fonts.bold,
      marginBottom: Spacing.md,
    },
    description: {
      fontSize: 15,
      color: colors.textSecondary,
      fontFamily: Fonts.regular,
      lineHeight: 24,
    },
    footer: {
      paddingHorizontal: Spacing.xl,
      paddingBottom: Spacing.xl,
    },
    pagination: {
      flexDirection: 'row',
      justifyContent: 'center',
      alignItems: 'center',
      marginBottom: Spacing.xl,
    },
    dot: {
      width: 8,
      height: 8,
      borderRadius: 4,
      backgroundColor: colors.border,
      marginHorizontal: 5,
    },
    dotActive: {
      width: 24,
      backgroundColor: colors.primary,
    },
    nextButton: {
      backgroundColor: colors.primary,
      height: 56,
      borderRadius: Radius.lg,
      justifyContent: 'center',
      alignItems: 'center',
    },
    nextButtonText: {
      color: colors.onPrimary,
      fontSize: 18,
      fontWeight: 'bold',
      fontFamily: Fonts.bold,
    },
  });
