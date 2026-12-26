/**
 * The navigation bar, for the whole app (#96).
 *
 * A stack can get deep: an artist, one of its albums, another artist off a
 * track, a genre from there, and Home is five taps back. With "Always show the
 * navigation bar" on, this puts every tab within one tap of anywhere, and that
 * tap also clears the stack it was covering.
 *
 * It is the only bar there is. The tabs navigator draws none of its own
 * (`tabBar={() => null}` in the tabs layout) and this is rendered next to the
 * Stack, like `GlobalMiniPlayer`: one bar that never unmounts, rather than two
 * that hand over to each other. Two would have to be kept looking identical by
 * hand, and the handover showed as a blink of empty space in the middle of
 * every back animation.
 *
 * Icons of 25 in a 31×28 box, 5 of padding around each tab, labels of 10.
 */
import Icon from '@/components/Icon';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter, useSegments } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { BarBlur, useBarBlur, withAlpha } from '@/components/BarBlur';

import { NO_MINI_PLAYER, useCompactTabBar, useTabBarHeight, useTabBarShown } from '@/hooks/useTabBar';
import { motion } from '@/theme/motion';
import { useT } from '@/i18n';
import { themeTabs, type BarTab } from '@/lib/themeTabs';
import { rememberTab, reselectTab, tabOrigin, TABS } from '@/lib/tabOrigin';
import { usePlayerLeaving } from '@/store/playerLeaving';
import { useSettings } from '@/store/settings';
import { cardEdge, look, partLook, MINI_PLAYER_GAP, MINI_PLAYER_HEIGHT, PILL_MARGIN, PILL_RADIUS, radius, themed, useTheme, useThemeMode } from '@/theme';


/**
 * The gradient fill (Settings › Navigation › Navigation bar style: Gradient).
 *
 * The shape the first draft was after, taken off a Figma ramp: clear at the
 * bar's top edge, a scrim by 19%, most of the ink in by the middle, solid a
 * hair before the bottom. Stops are wherever they were laid out rather than
 * evenly spaced, so each one lands where the last colour was left and the
 * ramp never changes rate enough to be seen as a line.
 *
 * Same ramp twice over, only the ink differs: black under the dark theme,
 * white under the light one, where a black fade would be the one dark thing
 * on a pale screen. The alpha on each stop is the same in both.
 */
const GRADIENT_DARK = [
  'rgba(0,0,0,0)',
  'rgba(0,0,0,0.45)',
  'rgba(0,0,0,0.82)',
  'rgba(0,0,0,0.97)',
  'rgba(0,0,0,1)',
] as const;
const GRADIENT_AT = [0, 0.19, 0.46, 0.69, 0.97] as const;
/**
 * How far above the bar's own edge the fill reaches: the gap under the mini
 * player plus half of it, so the ramp starts in the middle of that card
 * instead of on the bar's line. The mini player is drawn after this bar, so
 * it stays on top of the fill and only the room around it is darkened.
 */
const GRADIENT_REACH = MINI_PLAYER_GAP + MINI_PLAYER_HEIGHT / 2;

/** A theme names its own icons, and not all come in two weights. */
const hasOutline = (icon: string) => `${icon}-outline` in Icon.glyphMap;

export function GlobalTabBar() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const t = useT();
  const segments = useSegments() as string[];
  const wanted = useTabBarShown();
  // Back while the player is still sliding away, if it was there before it.
  const leaving = usePlayerLeaving((s) => s.leaving);
  const before = useRef(wanted);
  const covered = NO_MINI_PLAYER.includes(segments[0] as string);
  if (!covered) before.current = wanted;
  const shown = wanted || (covered && leaving && before.current);
  // It is also the bar of the tab screens (the tabs navigator draws none):
  // the blur only works from out here (`BarBlur`). The setting only decides
  // where else it shows.
  const theme = look();
  const own = theme.nav === 'app';
  const part = partLook('nav');
  const sizes = theme.advanced.sizes;
  const blurSet = useBarBlur('tabs');
  const blur = blurSet && own;
  const pillsSet = useSettings((s) => s.navbarPills);
  const pills = own ? pillsSet : theme.nav === 'floating';
  // The style that is on wins over the blur, and over the solid colour too:
  // they fill the same pixels and only one of them is ever drawn.
  const navSet = useSettings((s) => s.navBarStyle);
  const navStyle = own ? navSet : 'solid';
  // Which ink the gradient fill is drawn in: black on the dark theme, white
  // on the light one. Also what makes this bar repaint when the appearance
  // changes underneath it.
  const colors = useTheme();
  const mode = useThemeMode();
  const bottomTabs = useSettings((s) => s.bottomTabs);
  // The user's order, and only the ones they kept (Settings › Navigation ›
  // Navigation bar), or the ones of the theme that is on when it brings its
  // own. `TABS` stays the catalogue: it is what says where each one goes and
  // what it is called.
  const tabs: BarTab[] =
    themeTabs(t) ??
    bottomTabs
      .filter((tb) => tb.enabled)
      .map(({ key }) => TABS.find((x) => x.segment === key))
      .filter((tab): tab is (typeof TABS)[number] => !!tab)
      .map((tab) => ({ ...tab, label: tab.bar ?? tab.label }));
  // Past five tabs a name no longer fits under its icon and gets cut in two:
  // icons alone read better than half-words.
  const showLabels = useSettings((s) => s.showTabLabels) && theme.navLabels && tabs.length <= 5;
  const compact = useCompactTabBar();
  const barHeight = useTabBarHeight();
  const root = segments[0];
  const inTabs = root === '(tabs)' || root === undefined;
  // Where a stack opened from here would belong; the back arrow reads the same
  // thing to know where to let you out (see `tabOrigin`).
  if (inTabs) rememberTab(segments[1]);
  const origin = tabOrigin();
  const current = inTabs ? origin : null;
  /**
   * Going, rather than gone.
   *
   * This bar is drawn after the Stack, so it is over everything, the player
   * included — which is why it has to take itself off screen for the screens
   * that cover the app. It used to do that the instant the route changed,
   * while the modal still had its ~165 ms of animation to run: the strip it
   * had been covering was left showing the list rows underneath, and the way
   * into the player began with a hole.
   *
   * Fading rather than timing the disappearance to the animation. A fixed wait
   * is wrong in both directions and only one of them is recoverable: too short
   * leaves the hole again, too long puts the navigation bar on top of the
   * player. Fading, being early or late by a few frames costs a little more or
   * a little less of something already almost transparent.
   */
  const fade = useSharedValue(1);
  // The blur redraws every frame it is on screen, invisible or not, so it goes
  // once the bar has faded out.
  const [blurOn, setBlurOn] = useState(shown);
  if (shown && !blurOn) setBlurOn(true);
  useEffect(() => {
    // Straight back on the way in: coming out of the player the bar was there
    // before and belongs there again, and until the modal finishes dismissing
    // nobody can see it anyway.
    //
    // And back to 1 once it is gone too, so it never mounts at 0. A view
    // mounts with whatever the value is right then, and React keeps that:
    // Reanimated only hands it the later 1 from a timer, one to two seconds
    // on. With the JS thread busy just then the 1 was dropped, and the next
    // render of the bar left it invisible until the player was opened again.
    fade.value =
      shown || !blurOn
        ? 1
        : withTiming(0, { duration: motion.duration.exit }, (done) => {
            if (done) scheduleOnRN(setBlurOn, false);
          });
  }, [shown, blurOn, fade]);
  const fadeStyle = useAnimatedStyle(() => ({ opacity: fade.value }));

  /** Leaves for a tab, dropping the screens piled on top of it. */
  const go = (href: string) => {
    // `canDismiss`, not `canGoBack`: inside the tabs there is history to go
    // back to but no stack to pop, and asking for it anyway is the navigator
    // warning about POP_TO_TOP going unhandled.
    if (router.canDismiss()) router.dismissAll();
    router.navigate(href);
  };

  // Faded out, it goes. Left at opacity 0 it came back over the queue opened
  // from the player on Android, where the opacity did not reach the redrawn
  // bar, and it sat there over the list with nothing to press.
  if (!shown && !blurOn) return null;
  const lit = (alpha: number) => withAlpha(colors.bar, alpha);
  const gradientLight = [lit(0), lit(0.45), lit(0.82), lit(0.97), lit(1)] as const;

  return (
    <Animated.View
      // Nothing to press once it is on its way out, so a tap meant for the
      // screen taking over does not land on a bar that is no longer there.
      pointerEvents={shown ? 'auto' : 'none'}
      style={[
        styles.bar,
        { height: barHeight + insets.bottom, paddingBottom: insets.bottom },
        compact && styles.barCompact,
        navStyle === 'gradient' ? null : blur ? null : styles.solid,
        fadeStyle,
        pills && { left: insets.left + PILL_MARGIN, right: insets.right + PILL_MARGIN, bottom: Math.max(insets.bottom, PILL_MARGIN), height: barHeight, paddingBottom: 0, borderRadius: own ? PILL_RADIUS : Math.min(PILL_RADIUS, radius.xxl), overflow: 'hidden' },
        !own && [styles.themed, pills ? [cardEdge(), styles.themedFloating] : styles.themedEdge],
        part,
      ]}
    >
      {blur && blurOn && !part?.backgroundColor ? <BarBlur tint={colors.bar} alpha={mode === 'light' ? 0.88 : undefined} /> : null}
      {/* The fill, under everything else in here. */}
      {navStyle === 'gradient' && !part?.backgroundColor ? (
        <LinearGradient
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, { top: -GRADIENT_REACH }]}
          colors={mode === 'light' ? gradientLight : GRADIENT_DARK}
          locations={GRADIENT_AT}
        />
      ) : null}
      {/* Where the glass starts, when something bright passes under it. */}
      {blur && !pills ? <View pointerEvents="none" style={styles.edge} /> : null}
      {tabs.map((tab) => {
        // On a tab screen the bar says which one you are on. Off the tabs
        // nothing is current, and the tab the stack came from is only marked
        // enough to keep the bar from looking dead.
        const here = current === tab.segment;
        const from = !inTabs && origin === tab.segment;
        const on = here || from;
        const mark = on ? theme.navMark : null;
        const rest = theme.colors.navText ?? colors.textSecondary;
        const color = !on ? rest : mark === 'accent' ? colors.accent : mark === 'pill' ? colors.onAccent : (theme.colors.navText ?? colors.text);
        const labelColor = mark === 'pill' ? (theme.colors.navText ?? colors.text) : color;
        return (
          <Pressable
            key={tab.href}
            // Same height without the names, so nothing else has to move: the
            // icons just sit in the middle of it.
            style={[
              styles.item,
              compact ? styles.itemCompact : !showLabels && styles.itemIconOnly,
            ]}
            accessibilityRole="button"
            accessibilityState={{ selected: here }}
            accessibilityLabel={tab.own ?? t(tab.label)}
            onPress={() => {
              // Already here: this is the second press, which is a screen's to
              // answer (Search puts the cursor in its box). Still navigates,
              // since there may be a stack on top to drop.
              if (here) reselectTab(tab.segment);
              go(tab.href);
            }}
          >
            <View style={[styles.iconBox, mark === 'pill' && styles.markPill]}>
              <Icon
                name={(on || !hasOutline(tab.icon) ? tab.icon : `${tab.icon}-outline`) as keyof typeof Icon.glyphMap}
                size={sizes?.navIcon ?? 25}
                color={color}
              />
              {mark === 'dot' ? <View style={styles.markDot} /> : null}
            </View>
            {showLabels ? (
              // Five tabs leave a name little room: it shrinks before it is cut.
              <Text
                style={[styles.label, compact && styles.labelCompact, { color: labelColor }, sizes?.navText !== undefined && { fontSize: sizes.navText, lineHeight: undefined }]}
                numberOfLines={1}
                maxFontSizeMultiplier={1.3}
                adjustsFontSizeToFit
                minimumFontScale={0.75}
              >
                {tab.own ?? t(tab.label)}
              </Text>
            ) : null}
          </Pressable>
          );
        })}
      {pills && own ? <View pointerEvents="none" style={styles.pillOutline} /> : null}
    </Animated.View>
  );
}

const styles = themed((colors) => ({
  bar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    // What the tabs layout used to pass as `tabBarStyle`.
    paddingTop: 6,
  },
  solid: { backgroundColor: colors.bar },
  // The bar of a theme somebody made.
  themed: { backgroundColor: look().colors.nav ?? colors.surface },
  themedFloating: { overflow: 'hidden' },
  themedEdge: {
    borderTopWidth: Math.max(look().border, StyleSheet.hairlineWidth),
    borderTopColor: look().border > 0 ? cardEdge().borderColor : colors.border,
  },
  markPill: { backgroundColor: colors.accent, borderRadius: Math.min(radius.pill, 14), width: 48 },
  markDot: { position: 'absolute', bottom: -3, width: 5, height: 5, borderRadius: 3, backgroundColor: colors.accent },
  pillOutline: {
    ...StyleSheet.absoluteFill,
    borderRadius: PILL_RADIUS,
    borderWidth: 0.5,
    borderColor: colors.highlight,
  },
  edge: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.highlight,
  },
  item: { flex: 1, alignItems: 'center', justifyContent: 'flex-start', paddingVertical: 5, paddingHorizontal: 2 },
  itemIconOnly: { justifyContent: 'center', paddingBottom: 11 },
  // A short screen (#131): the name beside the icon, the row centred in the
  // shorter bar.
  barCompact: { paddingTop: 0 },
  itemCompact: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6 },
  labelCompact: { fontSize: 12 },
  iconBox: { width: 31, height: 28, alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: 10 },
}));
