/**
 * The posters themselves, drawn here on the phone: four designs over the same
 * numbers. The backgrounds are our own, in `assets/wrapped`; the font is Geist
 * (OFL-1.1, see THIRD_PARTY_NOTICES.md).
 *
 * Laid out on a 1080×1920 canvas and drawn at `scale`, so the same view is the
 * preview on screen and, at full size, the PNG that is shared. So no text here
 * follows the app's or the phone's text size: every one has a fixed place on
 * that canvas, and a bigger one runs into the next.
 */
import { Image, type ImageProps } from 'expo-image';
import { useFonts } from 'expo-font';
import { LinearGradient } from 'expo-linear-gradient';
import { createContext, useContext, useRef, type ReactNode } from 'react';
import { StyleSheet, Text, View, type TextStyle } from 'react-native';

import { CACHED_COVER, coverArtUrl } from '@/api/data';
import { useT } from '@/i18n';
import { formatCount } from '@/lib/format';
import { fitSize, slantParts, twoLines } from '@/lib/posterFit';
import type { WrappedStats } from '@/lib/wrapped';
import { useSettings } from '@/store/settings';

export const POSTER_W = 1080;
export const POSTER_H = 1920;
const TOP = 5;

const INK = '#080808';
const ICE = '#d3fbfb';
const LILAC = '#b9b6ff';
const CORAL = '#ff7d6b';
const GREY = '#8a8a8a';

const TIDE = require('../../../assets/wrapped/tide.webp');
const GLOBE = require('../../../assets/wrapped/globe.webp');
const FIELD = require('../../../assets/wrapped/field.webp');
const STRIP = require('../../../assets/wrapped/strip.webp');
const LINES = require('../../../assets/wrapped/lines.webp');
const FONTS = {
  'Geist-700': require('../../../assets/wrapped/Geist-700.ttf'),
  'Geist-800': require('../../../assets/wrapped/Geist-800.ttf'),
};

export function usePosterFonts(): boolean {
  const [loaded, error] = useFonts(FONTS);
  return loaded || !!error;
}

/** The top artist's picture, else the top album's cover. */
export function posterArtwork(stats: WrappedStats): string | undefined {
  const url = stats.artists[0]?.image ?? coverArtUrl(stats.albums[0]?.coverArt, 1000);
  // Offline, only what is already in the image cache.
  return url?.startsWith(CACHED_COVER) ? url.slice(CACHED_COVER.length) : url;
}

/** What every piece of a poster needs: its scale, and who to tell it is drawn. */
const Canvas = createContext<{ scale: number; settled: () => void }>({
  scale: 1,
  settled: () => {},
});

type Box = { x: number; y: number; w?: number; h?: number };

function place({ x, y, w, h }: Box, scale: number) {
  return {
    position: 'absolute' as const,
    left: x * scale,
    top: y * scale,
    ...(w ? { width: w * scale } : null),
    ...(h ? { height: h * scale } : null),
  };
}

function Picture({
  source,
  round = 0,
  tilt,
  ...box
}: Box & { source: ImageProps['source']; round?: number; tilt?: string }) {
  const { scale, settled } = useContext(Canvas);
  return (
    <Image
      source={source}
      contentFit="cover"
      onLoad={settled}
      onError={settled}
      style={[
        place(box, scale),
        { borderRadius: round * scale },
        tilt ? { transform: [{ rotate: tilt }] } : null,
      ]}
    />
  );
}

function Words({
  children,
  size,
  color = ICE,
  weight = 800,
  spacing = -0.05,
  align,
  ...box
}: Box & {
  children: string;
  size: number;
  color?: string;
  weight?: 700 | 800;
  /** Between letters, as a share of the size. */
  spacing?: number;
  align?: TextStyle['textAlign'];
}) {
  const { scale } = useContext(Canvas);
  const fits = box.w ? fitSize(children, size, box.w, spacing) : size;
  return (
    <Text
      allowFontScaling={false}
      numberOfLines={1}
      style={[
        // Shrunk text keeps the middle of the line it was given.
        place({ ...box, y: box.y - size * 0.1 }, scale),
        {
          fontFamily: `Geist-${weight}`,
          fontSize: fits * scale,
          lineHeight: size * 1.2 * scale,
          letterSpacing: fits * spacing * scale,
          color,
          textAlign: align,
          includeFontPadding: false,
        },
      ]}
    >
      {children}
    </Text>
  );
}

/** Words leaning to the right and stretched from their top edge (see `slantParts`). */
function Slanted({
  x,
  y,
  degrees,
  tall,
  ...words
}: { x: number; y: number; degrees: number; tall: number } & Omit<
  Parameters<typeof Words>[0],
  'x' | 'y' | 'w' | 'h'
>) {
  const { scale } = useContext(Canvas);
  const { outer, scaleX, scaleY, inner } = slantParts(degrees, tall);
  return (
    <View
      style={[
        place({ x, y, w: POSTER_W, h: words.size * 1.2 }, scale),
        {
          transformOrigin: 'left top',
          transform: [{ rotate: `${outer}rad` }, { scaleX }, { scaleY }],
        },
      ]}
    >
      <View
        style={[
          StyleSheet.absoluteFill,
          { transformOrigin: 'left top', transform: [{ rotate: `${inner}rad` }] },
        ]}
      >
        <Words x={0} y={0} {...words} />
      </View>
    </View>
  );
}

/** A genre on one line, or on two when that would make it small. */
function Genre({ x, y, w, size, children }: { x: number; y: number; w: number; size: number; children: string }) {
  if (fitSize(children, size, w, -0.05) > size * 0.6) {
    return (
      <Words x={x} y={y} w={w} size={size}>
        {children}
      </Words>
    );
  }
  const lines = twoLines(children);
  const fits = Math.min(...lines.map((l) => fitSize(l, size, w, -0.05)));
  return lines.map((l, i) => (
    <Words key={i} x={x} y={y + i * fits * 1.05} w={w} size={fits}>
      {l}
    </Words>
  ));
}

const Label = (p: Box & { children: string; color?: string; size?: number; align?: TextStyle['textAlign'] }) => (
  <Words size={32} color={LILAC} {...p} weight={700} spacing={0} />
);

function List({
  names,
  size,
  line,
  number,
  gap = 46,
  x,
  y,
  w,
}: {
  names: string[];
  size: number;
  line: number;
  /** Colour of the numbers; without one the names are centred and unnumbered. */
  number?: string;
  gap?: number;
  x: number;
  y: number;
  w: number;
}) {
  return names.slice(0, TOP).map((name, i) => {
    const top = y + i * line;
    return number ? (
      <View key={i} style={StyleSheet.absoluteFill}>
        <Words x={x} y={top} size={size} weight={700} spacing={-0.02} color={number}>
          {String(i + 1)}
        </Words>
        <ListName x={x + gap} y={top} w={w - gap} size={size}>
          {name}
        </ListName>
      </View>
    ) : (
      <ListName key={i} x={x} y={top} w={w} size={size} align="center">
        {name}
      </ListName>
    );
  });
}

/** Names of a list share one size and are cut, instead of each shrinking to its own. */
function ListName({ children, size, align, ...box }: Box & { children: string; size: number; align?: TextStyle['textAlign'] }) {
  const { scale } = useContext(Canvas);
  return (
    <Text
      allowFontScaling={false}
      numberOfLines={1}
      style={[
        place({ ...box, y: box.y - size * 0.1 }, scale),
        {
          fontFamily: 'Geist-700',
          fontSize: size * scale,
          lineHeight: size * 1.2 * scale,
          letterSpacing: -0.02 * size * scale,
          color: ICE,
          textAlign: align,
          includeFontPadding: false,
        },
      ]}
    >
      {children}
    </Text>
  );
}

interface Facts {
  year: string;
  minutes: string;
  genre?: string;
  artists: string[];
  songs: string[];
  art?: { uri: string };
}

/** The picture on top, the year's title across and the numbers under it. */
function Tide({ year, minutes, genre, artists, songs, art }: Facts) {
  const t = useT();
  return (
    <>
      <Picture x={0} y={0} w={POSTER_W} h={POSTER_H} source={TIDE} />
      {art ? <Picture x={190} y={150} w={700} h={700} round={44} source={art} /> : null}
      <Slanted x={98} y={905} size={126} spacing={-0.063} degrees={-10} tall={1.32}>
        {`${year} WRAPPED`}
      </Slanted>
      <Label x={80} y={1130} w={460}>{t('Minutes listened')}</Label>
      <Words x={80} y={1180} w={450} size={104}>{minutes}</Words>
      {genre ? (
        <>
          <Label x={572} y={1130} w={430}>{t('Top genre')}</Label>
          <Genre x={572} y={1180} w={430} size={104}>{genre}</Genre>
        </>
      ) : null}
      <Label x={80} y={1390} w={460}>{t('Top artists')}</Label>
      <List x={80} y={1456} w={460} names={artists} size={42} line={62} number={CORAL} />
      <Label x={572} y={1390} w={440}>{t('Top songs')}</Label>
      <List x={572} y={1456} w={440} names={songs} size={42} line={62} number={CORAL} />
      <Label x={80} y={1810} size={28} color={GREY}>Resonus</Label>
    </>
  );
}

/** The picture inside a planet of contour lines, everything centred. */
function Globe({ year, minutes, genre, artists, songs, art }: Facts) {
  const t = useT();
  return (
    <>
      <Picture x={0} y={0} w={POSTER_W} h={POSTER_H} source={GLOBE} />
      {art ? (
        <>
          <Disc x={256} y={316} size={568} />
          <Picture x={270} y={330} w={540} h={540} round={270} source={art} />
        </>
      ) : null}
      <Label x={0} y={62} w={POSTER_W} size={34} align="center">{`${year} Wrapped`}</Label>
      <Words x={60} y={1125} w={960} size={190} align="center" spacing={-0.058}>{minutes}</Words>
      <Label x={60} y={1332} w={960} size={38} align="center">
        {genre ? t('minutes, mostly {genre}', { genre }) : t('minutes listened')}
      </Label>
      <Label x={60} y={1444} w={460} align="center" color={CORAL}>{t('Top artists')}</Label>
      <List x={60} y={1502} w={460} names={artists} size={40} line={60} />
      <Label x={560} y={1444} w={460} align="center" color={CORAL}>{t('Top songs')}</Label>
      <List x={560} y={1502} w={460} names={songs} size={40} line={60} />
    </>
  );
}

function Disc({ x, y, size }: { x: number; y: number; size: number }) {
  const { scale } = useContext(Canvas);
  return (
    <View
      style={[
        place({ x, y, w: size, h: size }, scale),
        { borderRadius: (size / 2) * scale, backgroundColor: INK },
      ]}
    />
  );
}

/** A trading card of the year's top artist, over the whole field of colour. */
function Card({ year, minutes, genre, artists, songs, art }: Facts) {
  const t = useT();
  const { scale } = useContext(Canvas);
  return (
    <>
      <Picture x={0} y={0} w={POSTER_W} h={POSTER_H} source={FIELD} />
      <View
        style={[
          place({ x: 90, y: 130, w: 900, h: 1660 }, scale),
          { borderRadius: 56 * scale, backgroundColor: INK, overflow: 'hidden' },
        ]}
      >
        {art ? <Picture x={0} y={0} w={900} h={830} source={art} /> : null}
        <LinearGradient
          colors={['rgba(8,8,8,0)', INK]}
          style={place({ x: 0, y: 480, w: 900, h: 351 }, scale)}
        />
        <View
          style={[
            place({ x: 52, y: 44, w: 290, h: 62 }, scale),
            { borderRadius: 31 * scale, backgroundColor: ICE },
          ]}
        />
        <Words x={52} y={59} w={290} size={32} color={INK} align="center" spacing={-0.01}>
          {`${year} Wrapped`}
        </Words>
        <Label x={52} y={716} w={800}>{t('Top artist')}</Label>
        <Words x={48} y={762} w={800} size={124} color="#fff" spacing={-0.056}>
          {artists[0] ?? ''}
        </Words>
        <Picture x={52} y={930} w={796} h={176} round={32} source={STRIP} />
        <Label x={88} y={954} w={380} size={28} color={INK}>{t('Minutes')}</Label>
        <Words x={86} y={996} w={380} size={84} color={INK}>{minutes}</Words>
        {genre ? (
          <>
            <Label x={500} y={954} w={326} size={28} color={INK}>{t('Top genre')}</Label>
            <Words x={498} y={996} w={326} size={84} color={INK}>{genre}</Words>
          </>
        ) : null}
        <Label x={52} y={1172} w={390}>{t('Artists')}</Label>
        <List x={52} y={1232} w={390} names={artists} size={39} line={58} gap={44} number={GREY} />
        <Label x={470} y={1172} w={390}>{t('Songs')}</Label>
        <List x={470} y={1232} w={390} names={songs} size={39} line={58} gap={44} number={GREY} />
        <Label x={52} y={1572} size={26} color={GREY}>Resonus</Label>
      </View>
    </>
  );
}

/** The year in huge figures over neon contour lines, the lists in large type. */
function Contours({ year, minutes, genre, artists, songs, art }: Facts) {
  const t = useT();
  return (
    <>
      <Picture x={0} y={0} w={POSTER_W} h={POSTER_H} source={LINES} />
      <Slanted x={126} y={110} size={356} color={CORAL} spacing={-0.073} degrees={-8} tall={1.2}>
        {year}
      </Slanted>
      {art ? <Picture x={690} y={440} w={310} h={310} round={32} tilt="6deg" source={art} /> : null}
      <Label x={80} y={600} w={580}>{t('Minutes listened')}</Label>
      <Words x={76} y={646} w={580} size={150} spacing={-0.06}>{minutes}</Words>
      {genre ? (
        <>
          <Label x={700} y={894} w={330}>{t('Top genre')}</Label>
          <Genre x={698} y={944} w={330} size={110}>{genre}</Genre>
        </>
      ) : null}
      <Label x={80} y={894} w={600}>{t('Top artists')}</Label>
      <List x={80} y={954} w={600} names={artists} size={56} line={76} gap={66} number="#9a8cff" />
      <Label x={80} y={1380} w={920}>{t('Top songs')}</Label>
      <List x={80} y={1440} w={920} names={songs} size={56} line={76} gap={66} number="#9a8cff" />
    </>
  );
}

/** How many pictures each design draws besides the artist's. */
const DESIGNS = {
  tide: { Draw: Tide, pictures: 1 },
  globe: { Draw: Globe, pictures: 1 },
  card: { Draw: Card, pictures: 2 },
  contours: { Draw: Contours, pictures: 1 },
} as const;

export type PosterDesign = keyof typeof DESIGNS;
export const POSTER_DESIGNS = Object.keys(DESIGNS) as PosterDesign[];

export function PosterArt({
  design,
  stats,
  scale,
  onReady,
}: {
  design: PosterDesign;
  stats: WrappedStats;
  scale: number;
  /** Once every picture is in, or has failed: the poster is complete. */
  onReady?: () => void;
}): ReactNode {
  const { Draw, pictures } = DESIGNS[design];
  const uri = posterArtwork(stats);
  const missing = useRef(pictures + (uri ? 1 : 0));
  const lang = useSettings((st) => st.language);
  const settled = () => {
    missing.current -= 1;
    if (missing.current === 0) onReady?.();
  };
  return (
    <Canvas.Provider value={{ scale, settled }}>
      <View
        style={{
          width: POSTER_W * scale,
          height: POSTER_H * scale,
          overflow: 'hidden',
          backgroundColor: INK,
        }}
      >
        <Draw
          year={String(stats.year)}
          minutes={formatCount(stats.minutes, lang)}
          genre={stats.genre}
          artists={stats.artists.map((a) => a.name)}
          songs={stats.tracks.map((s) => s.title)}
          art={uri ? { uri } : undefined}
        />
      </View>
    </Canvas.Provider>
  );
}
