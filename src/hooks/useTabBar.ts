/**
 * Where the navigation bar is, for everything that has to sit above it.
 *
 * The tabs own that bar on their own three screens. With "Always show the
 * navigation bar" on, `GlobalTabBar` draws the same thing everywhere else, and
 * then the MiniPlayer, the lists and their padding all have to move up by the
 * same amount they already do inside the tabs (#96).
 *
 * Full-screen modals are the exception: the player, the queue and the lyrics
 * cover everything, and the song picker keeps its own search bar down there.
 */
import { useSegments } from 'expo-router';
import { useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { currentSong, usePlayerStore } from '@/store/player';
import { useSettings } from '@/store/settings';
import { look, PILL_MARGIN, TAB_BAR_HEIGHT, TAB_BAR_HEIGHT_COMPACT, useTheme } from '@/theme';

/** Screens that never take the bar, whatever the setting says. */
const NO_BAR = ['player', 'queue', 'lyrics', 'share-card', 'favorites-add', 'login'];

/** Screens that cover the MiniPlayer. `GlobalMiniPlayer` fades it out on these. */
export const NO_MINI_PLAYER = ['player', 'queue', 'lyrics', 'share-card', 'favorites-add'];

/**
 * Screens below the root that take neither, named by their whole path: the
 * lists above go by the first segment, and these share theirs with screens
 * that keep both. Player draws a player and a mini player of its own,
 * and the real ones over its switches only took the room they need.
 */
const BARE_PATHS = [
  'settings/player',
  'settings/personalization',
  'settings/home-navigation',
  // The Wrapped: the poster alone, nothing over it.
  'wrapped',
];

/** Whether this route is one of `BARE_PATHS`. */
export function isBareScreen(segments: readonly string[]): boolean {
  return BARE_PATHS.includes(segments.join('/'));
}

export function useTabBarShown(): boolean {
  const always = useSettings((s) => s.alwaysShowTabs);
  const segments = useSegments();
  const root = segments[0];
  // `undefined` is the root route resolving to the tabs on the first frame.
  const inTabs = root === '(tabs)' || root === undefined;
  if (inTabs) return true;
  return always && !NO_BAR.includes(root as string) && !isBareScreen(segments);
}

/**
 * Whether the MiniPlayer is on screen right now: something has to be playing
 * (`MiniPlayer` draws nothing without a song) and the screen has to be one
 * that doesn't cover it. Two conditions, and the bar it draws is 60 px that
 * anything floating at the bottom has to clear only while they both hold.
 */
export function useMiniPlayerShown(): boolean {
  const segments = useSegments();
  const hasSong = usePlayerStore((s) => currentSong(s) !== null);
  return hasSong && !NO_MINI_PLAYER.includes(segments[0] as string) && !isBareScreen(segments);
}

/**
 * A phone on its side has about 400 points of height, and a bar with each
 * name under its icon took a fifth of it, the MiniPlayer another, and a list
 * was left one row (#131). Below this height the names go beside the icons
 * and the bar is shorter; upright phones, tablets and car screens never get
 * here.
 */
const COMPACT_BELOW = 500;

/** Whether the navigation bar is the short one (see `COMPACT_BELOW`). */
export function useCompactTabBar(): boolean {
  return useWindowDimensions().height < COMPACT_BELOW;
}

/** The navigation bar's height, not counting the bottom safe area. */
export function useTabBarHeight(): number {
  useTheme();
  const own = look().advanced.sizes?.navHeight;
  return useCompactTabBar() ? TAB_BAR_HEIGHT_COMPACT : (own ?? TAB_BAR_HEIGHT);
}

/** What is below the bar: the safe area, and at least the margin of a pill. */
export function useTabBarBottom(): number {
  const insets = useSafeAreaInsets();
  useTheme();
  const pillsSet = useSettings((s) => s.navbarPills);
  const { nav } = look();
  const pills = nav === 'app' ? pillsSet : nav === 'floating';
  return pills ? Math.max(insets.bottom, PILL_MARGIN) : insets.bottom;
}
