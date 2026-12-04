import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PropsWithChildren,
  } from 'react';
import { Pressable,
  StyleSheet,
  View,
  useWindowDimensions
} from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText as Text } from '@/components/app-text';
import { CheckCircleBadge } from '@/components/CheckCircleBadge';
import { GradientFill } from '@/components/GradientFill';
import { AppColors, Radius } from '@/constants/app-theme';
import { AppIcon } from '@/components/AppIcon';
import { Spacing } from '@/constants/theme';
import type { FeedbackType } from '@/components/FeedbackBanner';

interface FeedbackContent {
  type: FeedbackType;
  title: string;
  message: string;
  testID?: string;
  onClose?: () => void;
}

interface ActiveFeedback extends FeedbackContent {
  id: string;
  revision: number;
  phase: 'visible' | 'closing';
  notifyOnClose: boolean;
}

interface FeedbackToastContextValue {
  feedback: ActiveFeedback | null;
  present: (id: string, content: FeedbackContent) => void;
  update: (id: string, content: FeedbackContent) => void;
  dismiss: (id: string, notifyOnClose?: boolean) => void;
  finishDismiss: (id: string) => void;
}

const FeedbackToastContext = createContext<FeedbackToastContextValue | null>(null);

const META: Record<FeedbackType, { icon: string; color: string; background: string }> = {
  success: { icon: 'success', color: AppColors.success, background: AppColors.successSoft },
  error: { icon: 'error', color: AppColors.danger, background: AppColors.dangerSoft },
  warning: { icon: 'warning', color: AppColors.warning, background: AppColors.warningSoft },
  info: { icon: 'info', color: AppColors.info, background: AppColors.infoSoft },
};

const FEEDBACK_DURATION_MS = 5000;
const ENTER_DURATION_MS = 320;
const EXIT_DURATION_MS = 280;

export function useFeedbackToast(): FeedbackToastContextValue {
  const value = useContext(FeedbackToastContext);
  if (!value) {
    throw new Error('FeedbackBanner harus berada di dalam FeedbackToastProvider.');
  }
  return value;
}

export function FeedbackToastProvider({ children }: PropsWithChildren) {
  const [activeFeedback, setActiveFeedback] = useState<ActiveFeedback | null>(null);
  const activeFeedbackRef = useRef(activeFeedback);
  useEffect(() => {
    activeFeedbackRef.current = activeFeedback;
  }, [activeFeedback]);

  const present = useCallback((id: string, content: FeedbackContent) => {
    setActiveFeedback({ ...content, id, revision: 0, phase: 'visible', notifyOnClose: false });
  }, []);

  const update = useCallback((id: string, content: FeedbackContent) => {
    setActiveFeedback((current) => {
      if (!current || current.id !== id) return current;
      return {
        ...current,
        ...content,
        revision: current.revision + 1,
        phase: 'visible',
        notifyOnClose: false,
      };
    });
  }, []);

  const dismiss = useCallback((id: string, notifyOnClose = true) => {
    setActiveFeedback((current) => {
      if (!current || current.id !== id || current.phase === 'closing') return current;
      return { ...current, phase: 'closing', notifyOnClose };
    });
  }, []);

  const finishDismiss = useCallback((id: string) => {
    const current = activeFeedbackRef.current;
    if (!current || current.id !== id || current.phase !== 'closing') return;
    setActiveFeedback(null);
    if (current.notifyOnClose) current.onClose?.();
  }, []);

  const value = useMemo(
    () => ({ feedback: activeFeedback, present, update, dismiss, finishDismiss }),
    [activeFeedback, dismiss, finishDismiss, present, update],
  );

  return (
    <FeedbackToastContext.Provider value={value}>
      <View style={styles.providerRoot}>
        {children}
        <FeedbackToastHost feedback={activeFeedback} dismiss={dismiss} finishDismiss={finishDismiss} />
      </View>
    </FeedbackToastContext.Provider>
  );
}

export function FeedbackToastLayer({ safeAreaTop = true }: { safeAreaTop?: boolean } = {}) {
  const { feedback, dismiss, finishDismiss } = useFeedbackToast();
  return (
    <FeedbackToastHost
      feedback={feedback}
      dismiss={dismiss}
      finishDismiss={finishDismiss}
      manageLifecycle={false}
      safeAreaTop={safeAreaTop}
    />
  );
}

interface FeedbackToastHostProps {
  feedback: ActiveFeedback | null;
  dismiss: (id: string, notifyOnClose?: boolean) => void;
  finishDismiss: (id: string) => void;
  manageLifecycle?: boolean;
  safeAreaTop?: boolean;
}

function FeedbackToastHost({
  feedback,
  dismiss,
  finishDismiss,
  manageLifecycle = true,
  safeAreaTop = true,
}: FeedbackToastHostProps) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const translateX = useSharedValue(-width);
  const progress = useSharedValue(1);

  useEffect(() => {
    if (!feedback) {
      cancelAnimation(translateX);
      cancelAnimation(progress);
      return;
    }

    if (feedback.phase === 'closing') {
      cancelAnimation(progress);
      translateX.value = withTiming(
        -width,
        { duration: EXIT_DURATION_MS, easing: Easing.in(Easing.cubic) },
        (finished) => {
          if (finished && manageLifecycle) runOnJS(finishDismiss)(feedback.id);
        },
      );
      return;
    }

    cancelAnimation(translateX);
    cancelAnimation(progress);
    translateX.value = -width;
    progress.value = 1;

    translateX.value = withTiming(0, {
      duration: ENTER_DURATION_MS,
      easing: Easing.out(Easing.cubic),
    });
    if (manageLifecycle) {
      progress.value = withDelay(
        ENTER_DURATION_MS,
        withTiming(
          0,
          { duration: FEEDBACK_DURATION_MS, easing: Easing.linear },
          (finished) => {
            if (finished) runOnJS(dismiss)(feedback.id, true);
          },
        ),
      );
    }
  }, [dismiss, feedback, finishDismiss, manageLifecycle, progress, translateX, width]);

  const toastStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.value }],
  }));
  const progressStyle = useAnimatedStyle(() => ({ width: `${progress.value * 100}%` }));

  if (!feedback) return null;

  const meta = META[feedback.type];
  const isSuccess = feedback.type === 'success';
  return (
    <View pointerEvents="box-none" style={styles.overlay}>
      <Animated.View
        pointerEvents="box-none"
        style={[styles.positioner, { top: (safeAreaTop ? insets.top : 0) + Spacing.two }, toastStyle]}>
        <View
          testID={feedback.testID}
          accessibilityRole="alert"
          pointerEvents="box-none"
          style={[styles.banner, { backgroundColor: meta.background, borderColor: meta.color }]}>
          <View pointerEvents="none">
            {isSuccess ? (
              <CheckCircleBadge size={22} />
            ) : (
              <AppIcon name={meta.icon} size={20} color={meta.color} />
            )}
          </View>
          <View style={styles.content} pointerEvents="none">
            <Text style={[styles.title, { color: meta.color }]}>{feedback.title}</Text>
            <Text style={styles.message}>{feedback.message}</Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Tutup notifikasi"
            hitSlop={8}
            onPress={() => dismiss(feedback.id, true)}
            style={({ pressed }) => [styles.closeButton, pressed && styles.closeButtonPressed]}>
            <AppIcon name="close" size={18} color={meta.color} />
          </Pressable>
          <View pointerEvents="none" style={styles.progressTrack}>
            <Animated.View style={[styles.progressFill, { backgroundColor: meta.color }, progressStyle]}>
              {feedback.type === 'success' ? <GradientFill variant="success" /> : null}
              {feedback.type === 'warning' ? <GradientFill variant="warning" /> : null}
              {feedback.type === 'error' ? <GradientFill variant="danger" /> : null}
              {feedback.type === 'info' ? <GradientFill variant="primary" /> : null}
            </Animated.View>
          </View>
        </View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  providerRoot: { flex: 1 },
  overlay: {
    ...StyleSheet.absoluteFill,
    zIndex: 10000,
    elevation: 10000,
  },
  positioner: {
    position: 'absolute',
    left: Spacing.three,
    right: Spacing.three,
  },
  banner: {
    position: 'relative',
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.two + 4,
    padding: Spacing.three,
    paddingBottom: Spacing.three + 4,
    borderRadius: Radius.md,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.18,
    shadowRadius: 12,
  },
  closeButton: {
    width: 32,
    height: 32,
    marginTop: -Spacing.one,
    marginRight: -Spacing.one,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.sm,
  },
  closeButtonPressed: {
    backgroundColor: 'rgba(0, 0, 0, 0.08)',
  },
  content: { flex: 1, gap: 2 },
  title: { fontSize: 14, fontWeight: '700' },
  message: { fontSize: 13, lineHeight: 19, color: AppColors.text },
  progressTrack: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 3,
    backgroundColor: 'rgba(0, 0, 0, 0.08)',
  },
  progressFill: { height: '100%', alignSelf: 'flex-start', overflow: 'hidden' },
});
