/**
 * The year's Wrapped: the numbers come from the server (`lib/wrapped`), the
 * poster from make a wrapped, by DevMatei, which the screen credits under it.
 * The templates are a row of posters to swipe through, one in view and the
 * next ones peeking, as Spotify shows its own; each is drawn once it comes
 * near and kept, so swiping lands on one already drawn.
 */
import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { useLocalSearchParams } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Pressable,
  ScrollView,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import Icon from '@/components/Icon';
import { ScreenHeader, SettingsSafeArea } from '@/components/SettingsUI';
import { useAccent } from '@/hooks/useAccent';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { getItem, setItem } from '@/lib/storage';
import { profileScopeId } from '@/store/auth';
import {
  collectWrapped,
  sampleWrapped,
  renderWrapped,
  WRAPPED_REPO_URL,
  wrappedTemplates,
  wrappedYear,
} from '@/lib/wrapped';
import { colors, fontSize, radius, spacing, themed, useTheme } from '@/theme';

const DEFAULT_TEMPLATE = 'holo-2026';
/** The template last picked, so the poster opens the way it was shared. */
const TEMPLATE_KEY = 'resonus.wrappedTemplate';
/** How much of the posters either side shows, so the row reads as one to swipe. */
const PEEK = 36;
const GAP = 12;
/** How many templates either side of the one in view are drawn ahead. */
const NEAR = 2;
const RATIO = 1920 / 1080;

type Stats = Awaited<ReturnType<typeof collectWrapped>>;

/** One template's poster, drawn when its page is the one in view and kept after. */
function usePoster(
  stats: Stats | undefined,
  year: number,
  sample: number,
  slug: string,
  active: boolean,
) {
  return useQuery({
    queryKey: ['wrappedPoster', profileScopeId(), year, sample, slug],
    queryFn: () => renderWrapped(stats!, slug),
    enabled: !!stats && active,
    staleTime: Infinity,
    gcTime: 30 * 60_000,
    retry: 1,
  });
}

export default function WrappedScreen() {
  useTheme();
  const t = useT();
  const accent = useAccent();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const params = useLocalSearchParams<{ year?: string }>();
  const year = Number(params.year) || wrappedYear() || new Date().getFullYear();
  const [read, setRead] = useState(0);
  const [first, setFirst] = useState<string | null>(null);
  useEffect(() => {
    void getItem(TEMPLATE_KEY).then((v) => setFirst(v || DEFAULT_TEMPLATE));
  }, []);
  const [index, setIndex] = useState(0);
  const [areaH, setAreaH] = useState(0);

  // TEMPORARY: a random Wrapped for showing the feature; 0 is the real one.
  const [sample, setSample] = useState(0);
  const stats = useQuery({
    queryKey: ['wrappedStats', profileScopeId(), year, sample],
    queryFn: ({ signal }) => (sample ? sampleWrapped(year) : collectWrapped(year, setRead, signal)),
    staleTime: Infinity,
    gcTime: 30 * 60_000,
    retry: false,
  });
  const empty = !!stats.data && !stats.data.artists.length && !stats.data.tracks.length;
  const catalog = useQuery({
    queryKey: ['wrappedTemplates'],
    queryFn: wrappedTemplates,
    staleTime: 60 * 60_000,
  });
  // The one picked last time leads, so the screen opens on it.
  const templates = useMemo(
    () =>
      first && catalog.data
        ? [...catalog.data].sort((a, b) => Number(b.slug === first) - Number(a.slug === first))
        : [],
    [catalog.data, first],
  );
  const current = templates[index];
  const poster = usePoster(stats.data, year, sample, current?.slug ?? '', !!current && !empty);

  // Sized to the room there is: as tall as fits, never so wide the next one hides.
  const posterW = areaH ? Math.min(width - (PEEK + GAP) * 2, areaH / RATIO) : 0;
  const posterH = posterW * RATIO;
  const step = posterW + GAP;
  const side = (width - posterW) / 2;

  const onScrollEnd = (x: number) => {
    const i = Math.max(0, Math.min(templates.length - 1, Math.round(x / step)));
    if (i === index) return;
    setIndex(i);
    haptic('light');
    void setItem(TEMPLATE_KEY, templates[i].slug);
  };

  const share = async () => {
    if (!poster.data || !(await Sharing.isAvailableAsync())) return;
    await Sharing.shareAsync(poster.data, { mimeType: 'image/png', UTI: 'public.png' });
  };

  let body: React.ReactNode;
  if (stats.isPending) {
    body = (
      <Status
        text={
          read > 0
            ? t('Reading your plays… {count} songs', { count: read })
            : t('Reading your plays…')
        }
      />
    );
  } else if (stats.isError) {
    body = (
      <Status
        text={t("Couldn't read your plays from the server.")}
        onRetry={() => void stats.refetch()}
      />
    );
  } else if (empty) {
    body = <Status text={t('No plays in {year} yet.', { year })} />;
  } else if (posterW > 0 && templates.length) {
    body = (
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        snapToInterval={step}
        decelerationRate="fast"
        disableIntervalMomentum
        contentContainerStyle={{ paddingHorizontal: side, gap: GAP, alignItems: 'center' }}
        onMomentumScrollEnd={(e) => onScrollEnd(e.nativeEvent.contentOffset.x)}
      >
        {templates.map((tpl, i) => (
          <Page
            key={tpl.slug}
            stats={stats.data}
            year={year}
            sample={sample}
            slug={tpl.slug}
            preview={tpl.preview}
            // The one in view and the two either side, so a swipe lands on a
            // poster already drawn; each move asks for the next ones.
            active={Math.abs(i - index) <= NEAR}
            width={posterW}
            height={posterH}
          />
        ))}
      </ScrollView>
    );
  } else {
    body = <Status text={t('Making your poster…')} />;
  }

  const showFooter = !!stats.data && !empty && templates.length > 0;
  return (
    <SettingsSafeArea>
      <ScreenHeader title={t('Your {year} Wrapped', { year })} />
      <View style={styles.area} onLayout={(e) => setAreaH(e.nativeEvent.layout.height)}>
        {body}
      </View>
      <View style={[styles.footer, { paddingBottom: insets.bottom + spacing.md }]}>
        {showFooter ? (
          <>
            <Text style={styles.name} numberOfLines={1}>
              {current?.name}
            </Text>
            <View style={styles.dots}>
              {templates.map((tpl, i) => (
                <View
                  key={tpl.slug}
                  style={[styles.dot, i === index && [styles.dotOn, { backgroundColor: accent }]]}
                />
              ))}
            </View>
            <Pressable
              disabled={!poster.data}
              onPress={() => void share()}
              style={({ pressed }) => [
                styles.share,
                { backgroundColor: accent },
                (!poster.data || pressed) && { opacity: 0.6 },
              ]}
              accessibilityRole="button"
            >
              <Icon name="share-social-outline" size={22} color={colors.onAccent} />
              <Text style={styles.shareText}>{t('Share')}</Text>
            </Pressable>
          </>
        ) : null}
        <Pressable onPress={() => void Linking.openURL(WRAPPED_REPO_URL)} accessibilityRole="link">
          <Text style={styles.credit}>{t('Poster made with make a wrapped, by DevMatei')}</Text>
        </Pressable>
        {/* TEMPORARY, dev builds only: remove before release. */}
        {__DEV__ ? (
          <Pressable onPress={() => setSample((n) => n + 1)} style={styles.retry}>
            <Text style={styles.retryText}>Random sample (temporary)</Text>
          </Pressable>
        ) : null}
      </View>
    </SettingsSafeArea>
  );
}

/**
 * One template in the row: its catalog preview, dimmed, until the poster with
 * this person's numbers is drawn, which happens once the page is within two of the one in view.
 */
function Page({
  stats,
  year,
  sample,
  slug,
  preview,
  active,
  width,
  height,
}: {
  stats: Stats | undefined;
  year: number;
  sample: number;
  slug: string;
  preview: string;
  active: boolean;
  width: number;
  height: number;
}) {
  const t = useT();
  const poster = usePoster(stats, year, sample, slug, active);
  return (
    <View style={[styles.page, { width, height }]}>
      {poster.data ? (
        <Image
          source={{ uri: poster.data }}
          style={styles.fill}
          contentFit="contain"
          transition={250}
        />
      ) : (
        <>
          <Image
            source={{ uri: preview }}
            style={[styles.fill, { opacity: 0.35 }]}
            contentFit="cover"
          />
          <View style={styles.overlay}>
            {poster.isError ? (
              <Pressable
                onPress={() => void poster.refetch()}
                style={styles.retry}
                accessibilityRole="button"
              >
                <Text style={styles.retryText}>{t('Retry')}</Text>
              </Pressable>
            ) : poster.isFetching ? (
              <ActivityIndicator size="large" color={colors.text} />
            ) : null}
          </View>
        </>
      )}
    </View>
  );
}

function Status({ text, onRetry }: { text: string; onRetry?: () => void }) {
  const t = useT();
  return (
    <View style={styles.status}>
      {onRetry ? null : <ActivityIndicator color={colors.textSecondary} />}
      <Text style={styles.statusText}>{text}</Text>
      {onRetry ? (
        <Pressable onPress={onRetry} style={styles.retry} accessibilityRole="button">
          <Text style={styles.retryText}>{t('Retry')}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = themed((colors) => ({
  area: { flex: 1, justifyContent: 'center' },
  page: {
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: colors.surface,
  },
  fill: { width: '100%', height: '100%' },
  overlay: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footer: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, gap: spacing.md },
  name: { color: colors.text, fontSize: fontSize.md, fontWeight: '600', textAlign: 'center' },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6, marginTop: -spacing.xs },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.surfaceHighlight },
  dotOn: { width: 18 },
  share: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    height: 56,
    borderRadius: radius.pill,
  },
  shareText: { color: colors.onAccent, fontSize: fontSize.md, fontWeight: '700' },
  credit: {
    color: colors.textSecondary,
    fontSize: fontSize.xs,
    textAlign: 'center',
    textDecorationLine: 'underline',
  },
  status: {
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.xl,
    justifyContent: 'center',
  },
  statusText: { color: colors.textSecondary, fontSize: fontSize.md, textAlign: 'center' },
  retry: {
    alignSelf: 'center',
    paddingHorizontal: spacing.xl,
    height: 40,
    borderRadius: radius.pill,
    justifyContent: 'center',
    backgroundColor: colors.surfaceHighlight,
  },
  retryText: { color: colors.text, fontSize: fontSize.sm, fontWeight: '600' },
}));
