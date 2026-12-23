/**
 * Share as image: a song as a picture for stories (`ShareCardArt`), with up to
 * four lines of its lyrics if any are picked, handed to the system share sheet
 * as a 1080×1920 PNG.
 *
 * Opened from the song menu, which sets the song first (`useShareCard`). Works
 * offline and with no server that mints links: it shares a picture, not the
 * song, so it needs nothing from anyone.
 */
import Icon from '@/components/Icon';
import * as Sharing from 'expo-sharing';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  PixelRatio,
  Pressable,
  ScrollView,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { captureRef } from 'react-native-view-shot';

import { CACHED_COVER, COVER, songCoverUrl } from '@/api/data';
import { CARD_H, CARD_W, ShareCardArt, type CardBackground } from '@/components/ShareCardArt';
import { useAccent } from '@/hooks/useAccent';
import { useDominantColor } from '@/hooks/useDominantColor';
import { useLyrics } from '@/hooks/useLyrics';
import { useT } from '@/i18n';
import { useShareCard } from '@/store/shareCard';
import { useToast } from '@/store/toast';
import { colors, fontSize, radius, spacing, themed, useTheme } from '@/theme';

/** More than this and the lines push the cover off a story-sized picture. */
const MAX_LINES = 4;

export default function ShareCardScreen() {
  useTheme();
  const router = useRouter();
  const t = useT();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const accent = useAccent();
  const toast = useToast((s) => s.show);
  const song = useShareCard((s) => s.song);

  // Reopened from history with nothing set (a restored stack): nothing to draw.
  useEffect(() => {
    if (!song) router.back();
  }, [song, router]);

  const rawCover = song ? songCoverUrl(song, COVER.full) : undefined;
  // Offline, a cover comes marked as cache-only: the image cache knows it by
  // the plain address, so that is the one to ask for (as the Wrapped does).
  const cover = rawCover?.startsWith(CACHED_COVER) ? rawCover.slice(CACHED_COVER.length) : rawCover;
  const color = useDominantColor(rawCover);
  const { data: lyrics, isLoading } = useLyrics(song ?? undefined);
  // Only lines with words in them: an instrumental gap is an empty line or a
  // note symbol, and neither is anything to quote.
  const lyricLines = useMemo(
    () => (lyrics?.lines ?? []).map((l) => l.value.trim()).filter((v) => /\p{L}/u.test(v)),
    [lyrics],
  );
  const [picked, setPicked] = useState<number[]>([]);
  const [background, setBackground] = useState<CardBackground>('color');
  const lines = picked.map((i) => lyricLines[i]).filter(Boolean);
  const toggle = (i: number) => {
    if (picked.includes(i)) setPicked(picked.filter((x) => x !== i));
    // A fifth tap did nothing before, which reads as the app not listening.
    else if (picked.length >= MAX_LINES) toast(t('Four lines at most: tap one to take it off'));
    else setPicked([...picked, i].sort((a, b) => a - b));
  };

  const full = useRef<View>(null);
  /**
   * Whether the pictures in the card being captured are drawn. Asked again
   * whenever its layout changes: quoting lines or not moves the cover to
   * another place, and another background brings its own picture, and both
   * are new images that the capture would otherwise take before they drew.
   */
  // Each picture is asked about again only when it is a new one: the cover
  // when the layout moves it, the backdrop when another background is picked.
  // Asking for one that stayed mounted would wait for a load that never comes.
  const layout = lines.length > 0 ? 'quote' : 'plain';
  const [drawn, setDrawn] = useState({ layout, background, cover: !cover, backdrop: false });
  if (drawn.layout !== layout || drawn.background !== background) {
    setDrawn({
      layout,
      background,
      cover: drawn.layout === layout ? drawn.cover : !cover,
      backdrop: drawn.background === background ? drawn.backdrop : false,
    });
  }
  const coverDone = drawn.cover && (background !== 'blur' || !cover || drawn.backdrop);
  const [sharing, setSharing] = useState(false);

  if (!song) return null;

  const hasLyrics = lyricLines.length > 0;
  // The picture takes the room the lyrics list does not need.
  const roomH =
    height - insets.top - insets.bottom - 56 - 96 - 52 - (hasLyrics || isLoading ? height * 0.32 : 0);
  const previewW = Math.min(width - spacing.xl * 2, (roomH * CARD_W) / CARD_H);
  const artProps = {
    cover,
    color,
    title: song.title,
    artist: song.artist,
    lines,
    background,
  };

  const share = async () => {
    if (sharing) return;
    setSharing(true);
    try {
      if (!(await Sharing.isAvailableAsync())) throw new Error('no share sheet');
      const uri = await captureRef(full, {
        format: 'png',
        result: 'tmpfile',
        width: CARD_W,
        height: CARD_H,
      });
      await Sharing.shareAsync(uri, { mimeType: 'image/png', UTI: 'public.png' });
    } catch {
      toast(t("Couldn't make the image"));
    } finally {
      setSharing(false);
    }
  };

  return (
    <View style={[styles.root, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
      {/* Drawn at full size, so it can be captured, but nowhere on screen. */}
      <View ref={full} collapsable={false} style={styles.offscreen} pointerEvents="none">
        <ShareCardArt {...artProps} scale={1 / PixelRatio.get()} onCover={() => setDrawn((d) => ({ ...d, cover: true }))}
          onBackdrop={() => setDrawn((d) => ({ ...d, backdrop: true }))}
        />
      </View>

      <View style={styles.header}>
        <Pressable
          onPress={() => router.back()}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel={t('Close')}
          style={styles.headerButton}
        >
          <Icon name="close" size={26} color={colors.text} />
        </Pressable>
        <Text style={styles.headerTitle} numberOfLines={1}>
          {t('Share as image')}
        </Text>
        <View style={styles.headerButton} />
      </View>

      <View style={[styles.preview, { width: previewW, height: (previewW * CARD_H) / CARD_W }]}>
        <ShareCardArt {...artProps} scale={previewW / CARD_W} />
      </View>

      <View style={styles.chips} accessibilityRole="radiogroup">
        {(
          [
            ['color', t('Cover color')],
            ['blur', t('Blurred cover')],
            ['dark', t('Dark::background')],
          ] as const
        ).map(([value, label]) => {
          const on = background === value;
          return (
            <Pressable
              key={value}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              onPress={() => setBackground(value)}
              style={[styles.chip, on && { backgroundColor: accent, borderColor: accent }]}
            >
              <Text style={[styles.chipText, on && { color: colors.onAccent }]}>{label}</Text>
            </Pressable>
          );
        })}
      </View>

      {isLoading ? (
        <ActivityIndicator style={styles.lyricsArea} color={colors.textSecondary} />
      ) : hasLyrics ? (
        <View style={styles.lyricsArea}>
          <Text style={styles.hint}>
            {picked.length
              ? t('{n} of 4 lines on the image', { n: picked.length })
              : t('Tap up to four lines to put them on the image.')}
          </Text>
          <ScrollView contentContainerStyle={styles.lyricsList} showsVerticalScrollIndicator={false}>
            {lyricLines.map((line, i) => {
              const on = picked.includes(i);
              return (
                <Pressable
                  key={i}
                  onPress={() => toggle(i)}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on }}
                  style={[styles.lyricRow, on && { backgroundColor: accent }]}
                >
                  <Text style={[styles.lyricText, on && { color: colors.onAccent }]}>{line}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      ) : (
        <View style={styles.spacer} />
      )}

      <Pressable
        disabled={!coverDone || sharing}
        onPress={() => void share()}
        accessibilityRole="button"
        style={({ pressed }) => [
          styles.share,
          { backgroundColor: accent },
          (!coverDone || sharing || pressed) && { opacity: 0.6 },
        ]}
      >
        {sharing ? (
          <ActivityIndicator color={colors.onAccent} />
        ) : (
          <>
            <Icon name="share-social-outline" size={22} color={colors.onAccent} />
            <Text style={[styles.shareText, { color: colors.onAccent }]}>{t('Share')}</Text>
          </>
        )}
      </Pressable>
    </View>
  );
}

const styles = themed((colors) => ({
  root: { flex: 1, backgroundColor: colors.background },
  offscreen: { position: 'absolute', left: -10000, top: 0 },
  header: {
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
  },
  headerButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  headerTitle: {
    flex: 1,
    textAlign: 'center',
    color: colors.text,
    fontSize: fontSize.md,
    fontWeight: '600',
  },
  preview: {
    alignSelf: 'center',
    borderRadius: radius.md,
    overflow: 'hidden',
    marginTop: spacing.sm,
  },
  chips: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: spacing.sm,
    marginTop: spacing.md,
    paddingHorizontal: spacing.lg,
  },
  chip: {
    height: 36,
    paddingHorizontal: spacing.md,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipText: { color: colors.text, fontSize: fontSize.sm, fontWeight: '600' },
  lyricsArea: { flex: 1, marginTop: spacing.sm },
  spacer: { flex: 1 },
  hint: {
    color: colors.textSecondary,
    fontSize: fontSize.sm,
    textAlign: 'center',
    paddingHorizontal: spacing.xl,
    marginBottom: spacing.sm,
  },
  lyricsList: { paddingHorizontal: spacing.lg, paddingBottom: spacing.md, gap: 2 },
  lyricRow: {
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
  },
  lyricText: { color: colors.text, fontSize: fontSize.md },
  share: {
    height: 54,
    borderRadius: 27,
    marginHorizontal: spacing.xl,
    marginTop: spacing.sm,
    marginBottom: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  shareText: { fontSize: fontSize.md, fontWeight: '700' },
}));
