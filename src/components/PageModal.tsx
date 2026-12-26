/**
 * A whole page over the app, for forms: up and down with the timing of the
 * app's own sheets. iOS keeps its native page sheet, which is what people
 * there expect and drags away by itself.
 */
import { type ReactNode, useEffect, useState } from 'react';
import { Modal, Platform, StyleSheet, useWindowDimensions } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { themed } from '@/theme';
import { SHEET_IN, SHEET_OUT } from '@/theme/motion';

interface Props {
  visible: boolean;
  onRequestClose: () => void;
  onShow?: () => void;
  /** iOS: the whole screen rather than the native page sheet. */
  fullScreen?: boolean;
  children: ReactNode;
}

export function PageModal({ fullScreen, ...props }: Props) {
  if (Platform.OS === 'ios') {
    return <Modal {...props} animationType="slide" presentationStyle={fullScreen ? undefined : 'pageSheet'} />;
  }
  return <SlidingPage {...props} />;
}

function SlidingPage({ visible, onRequestClose, onShow, children }: Omit<Props, 'fullScreen'>) {
  const { height } = useWindowDimensions();
  // Kept up until it has slid away.
  const [mounted, setMounted] = useState(visible);
  if (visible && !mounted) setMounted(true);
  const progress = useSharedValue(0);
  useEffect(() => {
    if (!mounted) return;
    progress.value = visible
      ? withTiming(1, SHEET_IN)
      : withTiming(0, SHEET_OUT, (done) => {
          if (done) scheduleOnRN(setMounted, false);
        });
  }, [visible, mounted, progress]);
  const backdrop = useAnimatedStyle(() => ({ opacity: progress.value }));
  const page = useAnimatedStyle(() => ({
    transform: [{ translateY: (1 - progress.value) * height }],
  }));
  return (
    <Modal
      transparent
      statusBarTranslucent
      animationType="none"
      visible={mounted}
      onRequestClose={onRequestClose}
      onShow={onShow}
    >
      <Animated.View style={[styles.backdrop, backdrop]} />
      <Animated.View style={[StyleSheet.absoluteFill, page]}>{children}</Animated.View>
    </Modal>
  );
}

const styles = themed((colors) => ({
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: colors.backdrop },
}));
