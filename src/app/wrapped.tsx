/**
 * The year's Wrapped: the numbers come from the server (`lib/wrapped`), told
 * as stories (`components/wrapped`), and end on the poster drawn by make a
 * wrapped, by DevMatei, which that story credits.
 */
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import Icon from '@/components/Icon';
import { prefetchPosters, WrappedPosters } from '@/components/wrapped/WrappedPosters';
import { WrappedStories } from '@/components/wrapped/WrappedStories';
import { songsLabel, useT } from '@/i18n';
import { collectWrapped, sampleWrapped, wrappedYear } from '@/lib/wrapped';
import { profileScopeId } from '@/store/auth';
import { useSettings } from '@/store/settings';

export default function WrappedScreen() {
  const t = useT();
  const lang = useSettings((s) => s.language);
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ year?: string }>();
  const year = Number(params.year) || wrappedYear();
  const [read, setRead] = useState(0);

  // TEMPORARY: a random Wrapped for showing the feature; 0 is the real one.
  const [sample, setSample] = useState(0);
  const stats = useQuery({
    queryKey: ['wrappedStats', profileScopeId(), year, sample],
    queryFn: ({ signal }) => (sample ? sampleWrapped(year) : collectWrapped(year, setRead, signal)),
    staleTime: Infinity,
    gcTime: 30 * 60_000,
    retry: false,
  });
  const data = stats.data;
  const empty = !!data && !data.played.length;
  // The poster is drawn while the stories play, ready by the last one.
  const client = useQueryClient();
  useEffect(() => {
    if (data?.played.length) void prefetchPosters(client, data, sample).catch(() => {});
  }, [client, data, sample]);
  const poster = useCallback(
    () => (data ? <WrappedPosters stats={data} sample={sample} /> : null),
    [data, sample],
  );

  if (data && !empty) {
    return (
      <View style={styles.root}>
        <WrappedStories key={sample} stats={data} poster={poster} />
        {/* TEMPORARY, dev builds only: remove before release. */}
        {__DEV__ ? (
          <Pressable
            onPress={() => setSample((n) => n + 1)}
            style={[styles.sample, { top: insets.top + 96 }]}
          >
            <Text style={styles.sampleText}>Random sample</Text>
          </Pressable>
        ) : null}
      </View>
    );
  }

  let text: string;
  if (stats.isError) text = t("Couldn't read your plays from the server.");
  else if (empty) text = t('No plays in {year} yet.', { year });
  else
    text =
      read > 0
        ? t('Reading your plays… {count}', { count: songsLabel(read, lang) })
        : t('Reading your plays…');

  return (
    <View style={[styles.root, styles.center]}>
      <Pressable
        hitSlop={10}
        style={[styles.close, { top: insets.top + 12 }]}
        onPress={() => router.back()}
        accessibilityRole="button"
        accessibilityLabel={t('Close')}
      >
        <Icon name="close" size={26} color="#fff" />
      </Pressable>
      {stats.isPending ? <ActivityIndicator color="#c6f432" size="large" /> : null}
      <Text style={styles.status}>{text}</Text>
      {stats.isError ? (
        <Pressable
          onPress={() => void stats.refetch()}
          style={styles.retry}
          accessibilityRole="button"
        >
          <Text style={styles.retryText}>{t('Retry')}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0b0b0b' },
  center: { alignItems: 'center', justifyContent: 'center', gap: 16, padding: 32 },
  close: { position: 'absolute', right: 16 },
  status: { color: 'rgba(255,255,255,0.85)', fontSize: 16, textAlign: 'center' },
  retry: {
    paddingHorizontal: 24,
    height: 42,
    borderRadius: 21,
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.15)',
  },
  retryText: { color: '#fff', fontSize: 15, fontWeight: '600' },
  sample: {
    position: 'absolute',
    right: 12,
    zIndex: 20,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.18)',
  },
  sampleText: { color: '#fff', fontSize: 11, fontWeight: '700' },
});
