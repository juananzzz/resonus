/**
 * A preview that comes up close to the part a chip changes, instead of a whole
 * phone the size of a stamp: the phone is drawn at its own size, each `Zone`
 * says where it sits in it, and the stage scales and moves the phone so the
 * zone open fills the room, with a little of what is around it. Changing chip
 * glides from one part to the next. A zone as big as the page shows the page.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

import { radius } from '@/theme';

export interface ZoneRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface ZoomContextValue {
  /** The phone, what each zone measures itself against. */
  phone: React.RefObject<View | null>;
  report: (id: string, rect: ZoneRect) => void;
}

export const ZoomContext = createContext<ZoomContextValue | null>(null);

/** For a `Zone`: measures it against the phone whenever its layout moves. */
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

/** Room left around the zone, in the phone's points. */
const MARGIN = 20;
const DURATION = 320;

export function ZoomStage({
  stage,
  phone,
  focus,
  children,
}: {
  /** The room the preview has, in points. */
  stage: { width: number; height: number };
  /** The phone's own size, in points. */
  phone: { width: number; height: number };
  /** The zone to come up close to; none shows the whole phone. */
  focus?: string;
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

  const fit = Math.min(stage.width / phone.width, stage.height / phone.height);
  // A zone that runs on past the phone (a list cut by its bottom edge) counts
  // only as far as the phone shows it.
  const raw = focus ? rects[focus] : undefined;
  const rect = raw
    ? {
        x: Math.max(0, raw.x),
        y: Math.max(0, raw.y),
        width: Math.min(raw.width, phone.width - Math.max(0, raw.x)),
        height: Math.min(raw.height, phone.height - Math.max(0, raw.y)),
      }
    : undefined;
  let s = fit;
  let ox = (phone.width - stage.width / fit) / 2;
  let oy = (phone.height - stage.height / fit) / 2;
  if (rect) {
    s = Math.max(
      fit,
      Math.min(stage.width / (rect.width + MARGIN * 2), stage.height / (rect.height + MARGIN * 2)),
    );
    const vw = stage.width / s;
    const vh = stage.height / s;
    // Centred on the zone, but never past the phone's edges while it is
    // bigger than the room: no empty band beside a part at the edge.
    const clamp = (v: number, view: number, total: number) =>
      view >= total ? (total - view) / 2 : Math.min(Math.max(v, 0), total - view);
    ox = clamp(rect.x + rect.width / 2 - vw / 2, vw, phone.width);
    oy = clamp(rect.y + rect.height / 2 - vh / 2, vh, phone.height);
  }

  const reduce = useReducedMotion();
  const scale = useSharedValue(s);
  const tx = useSharedValue(-ox * s);
  const ty = useSharedValue(-oy * s);
  useEffect(() => {
    const go = (v: number) => (reduce ? v : withTiming(v, { duration: DURATION }));
    scale.value = go(s);
    tx.value = go(-ox * s);
    ty.value = go(-oy * s);
  }, [s, ox, oy, reduce, scale, tx, ty]);
  const moved = useAnimatedStyle(() => ({
    transform: [{ translateX: tx.value }, { translateY: ty.value }, { scale: scale.value }],
  }));

  const zoomed = s > fit + 0.001;
  return (
    <View
      style={{
        width: stage.width,
        height: stage.height,
        overflow: 'hidden',
        borderRadius: zoomed ? radius.xl : 0,
      }}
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
    </View>
  );
}
