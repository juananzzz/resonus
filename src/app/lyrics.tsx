/**
 * Full-screen lyrics page (expanded from the player card), Spotify-style:
 * background from the cover's dominant color, karaoke with tap-line-to-seek
 * and basic controls (progress and play/pause) at the bottom.
 */
import Icon from '@/components/Icon';
import MaskedView from '@react-native-masked-view/masked-view';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { COVER, songCoverUrl } from '@/api/data';
import { SyncedLyricsView, useLyricsLineStyle } from '@/components/LyricsCard';
import { SeekBar } from '@/components/SeekBar';
import { useCoverWash, useDominantColor } from '@/hooks/useDominantColor';
import { useLyrics } from '@/hooks/useLyrics';
import { useT } from '@/i18n';
import { usePlaying } from '@/store/jam';
import { currentSong, usePlayerStore } from '@/store/player';
import { useSettings } from '@/store/settings';
import { ThemeGround } from '@/components/Backdrop';
import { colors, fontSize, look, radius, spacing, themed, useTheme } from '@/theme';
import { centredPadding, useScreenSize } from '@/hooks/useScreenSize';

export default function LyricsScreen() {
  // Repaints on a change of appearance or accent: a stack keeps this screen
  // mounted while you are on another one, out of reach of anything else.
  useTheme();
  const router = useRouter();
  const t = useT();
  const { width } = useScreenSize();
  const song = usePlayerStore(currentSong);
  const isPlaying = usePlaying();
  const durationSec = usePlayerStore((s) => s.durationSec);
  const toggle = usePlayerStore((s) => s.toggle);
  const previous = usePlayerStore((s) => s.previous);
  const next = usePlayerStore((s) => s.next);
  const { data, isLoading } = useLyrics(song ?? undefined);
  const plainLineStyle = useLyricsLineStyle(true);
  // Same iOS rule as the lyrics rows: a custom font file and an explicit
  // weight do not mix, so the title drops its weight with one set.
  const appFont = useSettings((s) => s.appFont);
  const customFontFamily = useSettings((s) => s.customFontFamily);
  const customFont = appFont === 'custom' && !!customFontFamily;
  const lyricsBackground = useSettings((s) => s.lyricsBackground);
  // The page of the theme that is on, when it wants the player on it too.
  const onTheme = look().playerBack === 'theme';
  const background = onTheme ? 'none' : lyricsBackground;
  const cover = song ? songCoverUrl(song, COVER.card) : undefined;
  const wash = useCoverWash(cover);
  // Only extract the palette when it's actually going to be used.
  const dominant = useDominantColor(background === 'color' ? cover : undefined);
  const bg = background === 'color' ? dominant : colors.background;
  // A solid-colour overlay cannot fade into artwork without painting a visible
  // band over it. Cover mode instead masks the lyrics themselves below, so the
  // real blurred artwork remains continuous behind the soft top edge.
  const drawnBehind = background === 'cover' || onTheme;
  const fadeColor = drawnBehind ? undefined : bg;
  // On Android the scroll fades its own edge. A mask there turns into a solid
  // black panel as soon as the screen starts to close.
  const fadingEdge = drawnBehind && Platform.OS === 'android' ? MASK_FADE : undefined;
  const masked = drawnBehind && Platform.OS !== 'android';
  const duration = durationSec || song?.duration || 0;
  const insets = useSafeAreaInsets();
  // Inside a full-screen modal iOS reports no top inset, and the close
  // button would sit against the edge.
  const topPad = insets.top > 0 ? insets.top : 12;
  const lyricsContent = (
    <View style={[styles.bodyContent, { paddingHorizontal: centredPadding(width, spacing.xl) }]}>
      {isLoading ? (
        <ActivityIndicator style={{ marginTop: spacing.xxl }} color={colors.text} />
      ) : data?.synced ? (
        <SyncedLyricsView lines={data.lines} large fadeColor={fadeColor} fadingEdge={fadingEdge} />
      ) : data ? (
        <ScrollView
          contentContainerStyle={styles.plainContent}
          showsVerticalScrollIndicator={false}
          fadingEdgeLength={fadingEdge ? { start: fadingEdge, end: 0 } : undefined}
        >
          {/* One text, so the system's own selection reaches across it, and
              brings its Share with it (#315). Lyrics with timings pick lines
              their own way, since each line is a separate row that seeks. */}
          <Text style={plainLineStyle} selectable>
            {data.lines.map((l) => l.value).join('\n')}
          </Text>
        </ScrollView>
      ) : (
        <Text style={[styles.empty, background === 'cover' && [styles.onCover, styles.emptyOnCover]]}>{t('No lyrics available for this song.')}</Text>
      )}
    </View>
  );

  return (
    <View style={[styles.root, { backgroundColor: bg }]}>
      {onTheme ? <ThemeGround /> : null}
      {background === 'cover' && cover ? (
        <>
          {/* Same as the player: no `recyclingKey`, or the change of song
              blanks this to black before the next cover arrives. */}
          <Image
            source={{ uri: cover }}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            blurRadius={60}
            transition={600}
          />
          {/* Same wash as the player: blur alone doesn't guarantee the lyrics
              stay readable over a bright cover, and which way it washes
              follows the appearance. */}
          <View style={[styles.coverScrim, { backgroundColor: wash }]} />
        </>
      ) : null}
      <View style={[styles.safe, { paddingTop: topPad, paddingBottom: insets.bottom }]}>
      <View style={styles.header}>
        <Pressable hitSlop={12} accessibilityRole="button" accessibilityLabel={t('Close')} onPress={() => router.back()}>
          <Icon name="close" size={26} color={colors.text} />
        </Pressable>
        <View style={styles.titleBox}>
          <Text style={[styles.title, customFont && styles.titleCustomFont]} numberOfLines={1}>
            {song?.title ?? t('Lyrics')}
          </Text>
          {song?.artist ? (
            <Text style={[styles.artist, background === 'cover' && styles.onCover]} numberOfLines={1}>
              {song.artist}
            </Text>
          ) : null}
        </View>
        <View style={{ width: 26 }} />
      </View>

      {/* Lyrics are a column of text: across a tablet a line runs the whole
          width and the eye loses the next one on the way back (#131). Cover
          mode fades the content's alpha rather than painting over the art. */}
      {masked ? (
        <MaskedView
          style={styles.body}
          maskElement={(
            <View style={styles.lyricsMask}>
              <LinearGradient
                colors={['transparent', '#000']}
                style={styles.lyricsMaskFade}
              />
              <View style={styles.lyricsMaskSolid} />
            </View>
          )}
        >
          {lyricsContent}
        </MaskedView>
      ) : (
        <View style={styles.body}>{lyricsContent}</View>
      )}

      <View style={styles.controls}>
        <SeekBar duration={duration} />
        <View style={styles.buttons}>
          <Pressable
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel={t('Previous')}
            onPress={previous}
          >
            <Icon name="play-skip-back" size={32} color={colors.text} />
          </Pressable>
          <Pressable
            style={styles.playButton}
            accessibilityRole="button"
            accessibilityLabel={isPlaying ? t('Pause') : t('Play')}
            onPress={toggle}
          >
            <Icon
              name={isPlaying ? 'pause' : 'play'}
              size={30}
              color={colors.onInverse}
            />
          </Pressable>
          <Pressable
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel={t('Next')}
            onPress={next}
          >
            <Icon name="play-skip-forward" size={32} color={colors.text} />
          </Pressable>
        </View>
      </View>
      </View>
    </View>
  );
}

/** Height of the fade at the top of the lyrics over the cover. */
const MASK_FADE = 72;

const styles = themed((colors) => ({
  root: { flex: 1, backgroundColor: colors.background },
  safe: { flex: 1 },
  coverScrim: { ...StyleSheet.absoluteFill, backgroundColor: colors.coverWash },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    gap: spacing.md,
  },
  titleBox: { flex: 1, alignItems: 'center' },
  title: { color: colors.text, fontSize: fontSize.md, fontWeight: '500' },
  // With a custom font the weight is left out entirely (see above): an
  // `undefined` would lose against the base style, so this is the whole
  // style without the key. The family comes from the global injection.
  titleCustomFont: { color: colors.text, fontSize: fontSize.md },
  artist: { color: colors.textSecondary, fontSize: fontSize.xs },
  body: { flex: 1 },
  bodyContent: { flex: 1 },
  lyricsMask: { flex: 1 },
  lyricsMaskFade: { height: MASK_FADE },
  lyricsMaskSolid: { flex: 1, backgroundColor: '#000' },
  plainContent: { paddingVertical: spacing.lg, paddingBottom: spacing.xxl },
  // Over the blurred cover the page's grey is too close to the cover's own
  // greys: the text colour, only softened.
  onCover: { color: colors.text, opacity: 0.8 },
  // Below the mask's fade, which otherwise left the message half see-through.
  emptyOnCover: { marginTop: MASK_FADE + spacing.md },
  empty: {
    color: colors.textSecondary,
    fontSize: fontSize.md,
    textAlign: 'center',
    marginTop: spacing.xxl,
    paddingHorizontal: spacing.xl,
  },
  controls: { paddingHorizontal: spacing.xl, paddingBottom: spacing.md },
  buttons: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xxl,
    marginTop: spacing.sm,
  },
  playButton: {
    width: 60,
    height: 60,
    borderRadius: radius.pill,
    backgroundColor: colors.text,
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
