/**
 * Pressing the tab you are already on brings its list back to the top, the
 * way every other app with tabs does. Until now that tap did nothing outside
 * Search, so the only way back up a long library was scrolling.
 *
 * Both bars can say it (see `onTabReselect`): the navigator's raises
 * `tabPress`, the global one goes through `reselectTab`. Only a screen already
 * on screen scrolls: a press that brings a tab in from elsewhere leaves it
 * where it was left, which is what coming back to a tab should do.
 */
import { useNavigation } from 'expo-router';
import { useEffect, type RefObject } from 'react';

import { onTabReselect, type TabSegment } from '@/lib/tabOrigin';

/** Anything that scrolls: a ScrollView, or a FlatList and its relatives. */
interface Scrollable {
  scrollTo?: (o: { y: number; animated?: boolean }) => void;
  scrollToOffset?: (o: { offset: number; animated?: boolean }) => void;
}

export function scrollToTop(node: Scrollable | null | undefined): void {
  if (!node) return;
  if (node.scrollToOffset) node.scrollToOffset({ offset: 0, animated: true });
  else node.scrollTo?.({ y: 0, animated: true });
}

/** `segment` undefined: not a tab here (the same screen opened as a page). */
export function useScrollTopOnReselect(
  segment: TabSegment | undefined,
  ref: RefObject<Scrollable | null>,
): void {
  // Typed by what is used, as Search does: expo-router's navigation object
  // carries no tab navigator types of its own.
  const navigation = useNavigation<{
    addListener: (event: 'tabPress', callback: () => void) => () => void;
    isFocused: () => boolean;
  }>();
  useEffect(() => {
    if (!segment) return;
    const top = () => {
      if (navigation.isFocused()) scrollToTop(ref.current);
    };
    const stopTabPress = navigation.addListener('tabPress', top);
    const stopReselect = onTabReselect(segment, top);
    return () => {
      stopTabPress();
      stopReselect();
    };
  }, [navigation, segment, ref]);
}
