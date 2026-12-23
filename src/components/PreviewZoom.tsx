/**
 * A preview that shows the part a chip changes, cut out of the screen as a
 * card, instead of a whole phone the size of a stamp: the screen is drawn at a
 * phone's size with no frame and no status bar, each `Zone` says where it sits
 * in it, and the stage scales and moves it so the zone open fills the room,
 * with a little of what is around it. Changing chip glides from one part to the
 * next. With no zone (or one as big as the page) the whole page is the card.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

import { colors, radius, spacing } from '@/theme';

export interface ZoneRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface ZoomContextValue {
  /** The screen, what each zone measures itself against. */
  phone: React.RefObject<View | null>;
  report: (id: string, rect: ZoneRect) => void;
}

export const ZoomContext = createContext<ZoomContextValue | null>(null);

/** Inside a stage: the zone open is the only thing shown, so it needs no outline. */
export function useInZoom(): boolean {
  return useContext(ZoomContext) !== null;
}

/**
 * The screen's own box without the phone around it: no bezel, no rounded
 * corners (the card has them) and only a little air where the status bar was.
 */
export function useFrameless() {
  return useInZoom() ? FRAMELESS : null;
}
export const FRAMELESS = { borderWidth: 0, borderRadius: 0, paddingTop: spacing.md } as const;

/** For a `Zone`: measures it against the screen whenever its layout moves. */
export function useZoneReport(id: string) {
  const ctx = useContext(ZoomContext);
  const ref = useRef<View>(null);
  const onLayout = useCallback(() => {
    if (!ctx) return;
    const phone = ctx.phone.current;
    const self = ref.current;
    if (!phone || !self) return;
    self.measureLayout(phone, (x, y, width, height) => ctx.report(id, { x, y, width, height }));
  }, [ctx, id]);
  return { ref, onLayout: ctx ? onLayout : undefined };
}

/** Room left around the zone, in the screen's points. */
const MARGIN = 16;
/** How far the card's edge fades where it cuts through the page, in points. */
const EDGE_FADE = 48;
export const ZOOM_MS = 320;

export function ZoomStage({
  stage,
  phone,
  focus,
  edge = colors.background,
  children,
}: {
  /** The page's own colour, which a cut edge fades into (a hex colour). */
  edge?: string;
  /** The room the preview has, in points. */
  stage: { width: number; height: number };
  /** The screen's own size, in points. */
  phone: { width: number; height: number };
  /** The zone, or zones, to come up close to; none shows the whole page. */
  focus?: string | readonly string[];
  children: React.ReactNode;
}) {
  const phoneRef = useRef<View>(null);
  const [rects, setRects] = useState<Record<string, ZoneRect>>({});
  const report = useCallback((id: string, r: ZoneRect) => {
    setRects((prev) => {
      const p = prev[id];
      if (p && p.x === r.x && p.y === r.y && p.width === r.width && p.height === r.height) return prev;
      return { ...prev, [id]: r };
    });
  }, []);
  const ctx = useMemo(() => ({ phone: phoneRef, report }), [report]);

  // Several zones (the controls and the row under them) are one box around all.
  const ids = focus == null ? [] : typeof focus === 'string' ? [focus] : focus;
  let rect: ZoneRect | undefined;
  for (const id of ids) {
    const r = rects[id];
    if (!r) continue;
    // A zone that runs on past the screen (a list cut by its bottom edge)
    // counts only as far as the screen shows it.
    const x0 = Math.max(0, r.x);
    const y0 = Math.max(0, r.y);
    const x1 = Math.min(phone.width, r.x + r.width);
    const y1 = Math.min(phone.height, r.y + r.height);
    rect = rect
      ? (() => {
          const ax = Math.min(rect.x, x0);
          const ay = Math.min(rect.y, y0);
          return {
            x: ax,
            y: ay,
            width: Math.max(rect.x + rect.width, x1) - ax,
            height: Math.max(rect.y + rect.height, y1) - ay,
          };
        })()
      : { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
  }

  const fit = Math.min(stage.width / phone.width, stage.height / phone.height);
  const s = rect
    ? Math.max(fit, Math.min(stage.width / (rect.width + MARGIN * 2), stage.height / (rect.height + MARGIN * 2)))
    : fit;
  // The card fills the room: around a small part, more of the page shows
  // rather than empty space, and the card keeps one size from chip to chip.
  const boxW = Math.min(stage.width, phone.width * s);
  const boxH = Math.min(stage.height, phone.height * s);
  const vw = boxW / s;
  const vh = boxH / s;
  // Centred on the zone, but never past the screen's edges.
  const clamp = (v: number, view: number, total: number) => Math.min(Math.max(v, 0), Math.max(0, total - view));
  const ox = rect ? clamp(rect.x + rect.width / 2 - vw / 2, vw, phone.width) : 0;
  const oy = rect ? clamp(rect.y + rect.height / 2 - vh / 2, vh, phone.height) : 0;

  const reduce = useReducedMotion();
  const scale = useSharedValue(s);
  const tx = useSharedValue(-ox * s);
  const ty = useSharedValue(-oy * s);
  const w = useSharedValue(boxW);
  const h = useSharedValue(boxH);
  useEffect(() => {
    const go = (v: number) => (reduce ? v : withTiming(v, { duration: ZOOM_MS }));
    scale.value = go(s);
    tx.value = go(-ox * s);
    ty.value = go(-oy * s);
    w.value = go(boxW);
    h.value = go(boxH);
  }, [s, ox, oy, boxW, boxH, reduce, scale, tx, ty, w, h]);
  // Where the card's edge cuts through the page (a cover's lower rim, half a
  // button), that edge fades into the page instead: what is cut reads as the
  // page going on, not as a part sliced in two.
  // Only over what lies outside the zone: the room between the card's edge
  // and the zone, never the zone itself (a title under a fade read as
  // greyed out). With the page's own edge there, nothing is cut: no fade.
  const topRoom = oy > 0.5 ? (rect ? Math.max(0, (rect.y - oy) * s) : EDGE_FADE) : 0;
  const bottomRoom =
    oy + vh < phone.height - 0.5 ? (rect ? Math.max(0, (oy + vh - (rect.y + rect.height)) * s) : EDGE_FADE) : 0;
  const topH = useSharedValue(Math.min(EDGE_FADE, topRoom));
  const bottomH = useSharedValue(Math.min(EDGE_FADE, bottomRoom));
  useEffect(() => {
    const go = (v: number) => (reduce ? v : withTiming(v, { duration: ZOOM_MS }));
    topH.value = go(Math.min(EDGE_FADE, topRoom));
    bottomH.value = go(Math.min(EDGE_FADE, bottomRoom));
  }, [topRoom, bottomRoom, reduce, topH, bottomH]);
  const topFade = useAnimatedStyle(() => ({ height: topH.value }));
  const bottomFade = useAnimatedStyle(() => ({ height: bottomH.value }));
  const box = useAnimatedStyle(() => ({ width: w.value, height: h.value }));
  const moved = useAnimatedStyle(() => ({
    transform: [{ translateX: tx.value }, { translateY: ty.value }, { scale: scale.value }],
  }));

  return (
    // A hairline round the card: the page in it is the colour of the page
    // around it, and without one the cut has no edge to read.
    <Animated.View
      style={[
        { overflow: 'hidden', borderRadius: radius.xl, borderWidth: 1, borderColor: colors.surfaceHighlight },
        box,
      ]}
    >
      <ZoomContext.Provider value={ctx}>
        <Animated.View
          ref={phoneRef}
          collapsable={false}
          style={[{ width: phone.width, height: phone.height, transformOrigin: 'top left' }, moved]}
        >
          {children}
        </Animated.View>
      </ZoomContext.Provider>
      <Animated.View pointerEvents="none" style={[styles.fade, { top: 0 }, topFade]}>
        <LinearGradient colors={[edge, edge, edge + '00']} locations={[0, 0.35, 1]} style={StyleSheet.absoluteFill} />
      </Animated.View>
      <Animated.View pointerEvents="none" style={[styles.fade, { bottom: 0 }, bottomFade]}>
        <LinearGradient colors={[edge + '00', edge, edge]} locations={[0, 0.65, 1]} style={StyleSheet.absoluteFill} />
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  fade: { position: 'absolute', left: 0, right: 0 },
});
