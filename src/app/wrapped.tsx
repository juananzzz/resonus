/**
 * The year's Wrapped: the numbers come from the server (`lib/wrapped`), the
 * poster from make a wrapped, by DevMatei, which the screen credits under it.
 * Each template is drawn once and kept, so going back to one is instant.
 */
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { useLocalSearchParams } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, ScrollView, Text, View } from 'react-native';

import Icon from '@/components/Icon';
import { ScreenHeader, SettingsSafeArea } from '@/components/SettingsUI';
import { useAccent } from '@/hooks/useAccent';
import { useScreenBottomPadding } from '@/hooks/useScreenBottomPadding';
import { useT } from '@/i18n';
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
const THUMB_W = 72;

export default function WrappedScreen() {
  useTheme();
  const t = useT();
  const accent = useAccent();
  const bottom = useScreenBottomPadding();
  const params = useLocalSearchParams<{ year?: string }>();
  const year = Number(params.year) || wrappedYear() || new Date().getFullYear();
  const [read, setRead] = useState(0);
  const [template, setTemplate] = useState<string | null>(null);
  useEffect(() => {
    void getItem(TEMPLATE_KEY).then((v) => setTemplate((cur) => cur ?? v ?? DEFAULT_TEMPLATE));
  }, []);
  const pick = (slug: string) => {
    setTemplate(slug);
    void setItem(TEMPLATE_KEY, slug);
  };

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
  const poster = useQuery({
    queryKey: ['wrappedPoster', profileScopeId(), year, sample, template],
    queryFn: () => renderWrapped(stats.data!, template!),
    enabled: !!stats.data && !empty && !!template,
    // The poster of before stays up, dimmed, while the next one is drawn.
    placeholderData: keepPreviousData,
    staleTime: Infinity,
    gcTime: 30 * 60_000,
    retry: 1,
  });
  const templates = useQuery({
    queryKey: ['wrappedTemplates'],
    queryFn: wrappedTemplates,
    staleTime: 60 * 60_000,
  });

  const ready = !!poster.data && !poster.isPlaceholderData;
  const share = async () => {
    if (!ready || !poster.data || !(await Sharing.isAvailableAsync())) return;
    await Sharing.shareAsync(poster.data, {
      mimeType: 'image/png',
      UTI: 'public.png',
    });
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
  } else {
    body = (
      <>
        <View style={styles.poster}>
          {poster.isError ? (
            <Status text={t("Couldn't make the poster.")} onRetry={() => void poster.refetch()} />
          ) : poster.data ? (
            <>
              <Image
                source={{ uri: poster.data }}
                style={[styles.posterImage, poster.isPlaceholderData && { opacity: 0.4 }]}
                contentFit="contain"
                transition={200}
              />
              {poster.isPlaceholderData ? (
                <ActivityIndicator style={styles.redrawing} size="large" color={colors.text} />
              ) : null}
            </>
          ) : (
            <Status text={t('Making your poster…')} />
          )}
        </View>
        {templates.data?.length ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.templates}
          >
            {/* The default first, where it is seen picked. */}
            {[...templates.data]
              .sort(
                (a, b) => Number(b.slug === DEFAULT_TEMPLATE) - Number(a.slug === DEFAULT_TEMPLATE),
              )
              .map((tpl) => {
                const on = tpl.slug === template;
                return (
                  <Pressable
                    key={tpl.slug}
                    onPress={() => pick(tpl.slug)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                    accessibilityLabel={tpl.name}
                    style={styles.template}
                  >
                    <Image
                      source={{ uri: tpl.preview }}
                      style={[styles.thumb, on && { borderColor: accent }]}
                      contentFit="cover"
                    />
                    <Text
                      style={[styles.thumbName, on && { color: colors.text }]}
                      numberOfLines={1}
                    >
                      {tpl.name}
                    </Text>
                  </Pressable>
                );
              })}
          </ScrollView>
        ) : null}
        <Pressable
          disabled={!ready}
          onPress={() => void share()}
          style={({ pressed }) => [
            styles.share,
            { backgroundColor: accent },
            (!ready || pressed) && { opacity: 0.6 },
          ]}
          accessibilityRole="button"
        >
          <Icon name="share-social-outline" size={22} color={colors.onAccent} />
          <Text style={styles.shareText}>{t('Share')}</Text>
        </Pressable>
      </>
    );
  }

  return (
    <SettingsSafeArea>
      <ScreenHeader title={t('Your {year} Wrapped', { year })} />
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: bottom + spacing.xl }]}>
        {body}
        <Pressable onPress={() => void Linking.openURL(WRAPPED_REPO_URL)} accessibilityRole="link">
          <Text style={styles.credit}>{t('Poster made with make a wrapped, by DevMatei')}</Text>
        </Pressable>
        {/* TEMPORARY, dev builds only: remove before release. */}
        {__DEV__ ? (
          <Pressable onPress={() => setSample((n) => n + 1)} style={styles.retry}>
            <Text style={styles.retryText}>Random sample (temporary)</Text>
          </Pressable>
        ) : null}
      </ScrollView>
    </SettingsSafeArea>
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
  content: { paddingHorizontal: spacing.lg, gap: spacing.lg },
  poster: {
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
    aspectRatio: 1080 / 1920,
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: colors.surface,
    justifyContent: 'center',
  },
  posterImage: { width: '100%', height: '100%' },
  redrawing: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 },
  templates: { gap: spacing.md, paddingVertical: spacing.xs },
  template: { width: THUMB_W, gap: spacing.xs },
  thumb: {
    width: THUMB_W,
    height: (THUMB_W * 16) / 9,
    borderRadius: radius.sm,
    borderWidth: 2,
    borderColor: 'transparent',
    backgroundColor: colors.surface,
  },
  thumbName: {
    color: colors.textSecondary,
    fontSize: fontSize.xs,
    textAlign: 'center',
  },
  share: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    height: 56,
    borderRadius: radius.pill,
  },
  shareText: {
    color: colors.onAccent,
    fontSize: fontSize.md,
    fontWeight: '700',
  },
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
    minHeight: 240,
    justifyContent: 'center',
  },
  statusText: {
    color: colors.textSecondary,
    fontSize: fontSize.md,
    textAlign: 'center',
  },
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
