/**
 * The year's Wrapped: the numbers come from the server (`lib/wrapped`), told
 * as stories (`components/wrapped`), and end on the poster drawn by make a
 * wrapped, by DevMatei, which that story credits.
 */
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { prefetchPosters, WrappedPosters } from '@/components/wrapped/WrappedPosters';
import { WrappedLoading } from '@/components/wrapped/WrappedLoading';
import { WrappedStories } from '@/components/wrapped/WrappedStories';
import { useT } from '@/i18n';
import { collectWrapped, wrappedYear } from '@/lib/wrapped';
import { profileScopeId } from '@/store/auth';

export default function WrappedScreen() {
  const t = useT();
  const router = useRouter();
  const params = useLocalSearchParams<{ year?: string }>();
  const year = Number(params.year) || wrappedYear();
  const [read, setRead] = useState(0);

  const stats = useQuery({
    queryKey: ['wrappedStats', profileScopeId(), year],
    queryFn: ({ signal }) => collectWrapped(year, setRead, signal),
    staleTime: Infinity,
    gcTime: 30 * 60_000,
    retry: false,
  });
  const data = stats.data;
  const empty = !!data && !data.played.length;
  // The poster is drawn while the stories play, ready by the last one.
  const client = useQueryClient();
  useEffect(() => {
    if (data?.played.length) void prefetchPosters(client, data).catch(() => {});
  }, [client, data]);
  const poster = useCallback(() => (data ? <WrappedPosters stats={data} /> : null), [data]);

  if (data && !empty) {
    return (
      <View style={styles.root}>
        <WrappedStories stats={data} poster={poster} />
      </View>
    );
  }

  const ended = stats.isError
    ? t("Couldn't read your plays from the server.")
    : empty
      ? t('No plays in {year} yet.', { year })
      : undefined;
  return (
    <WrappedLoading
      year={year}
      read={read}
      message={ended}
      onClose={() => router.back()}
      onRetry={stats.isError ? () => void stats.refetch() : undefined}
    />
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0b0b0b' },
});
