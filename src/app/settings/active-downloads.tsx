/**
 * Downloads under way, waiting to go on, or with songs that would not come:
 * all of them in one place, each with its way to stop or try again. Reached
 * from the Library's header and from Settings › Downloads while there are any.
 */
import { type Href, useRouter } from 'expo-router';
import { FlatList, Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { COVER, coverArtUrl } from '@/api/data';
import { BackChevron } from '@/components/BackChevron';
import { Cover } from '@/components/Cover';
import { DownloadSub } from '@/components/DownloadSub';
import { EmptyState, emptyListStyle } from '@/components/EmptyState';
import { FavoritesArt } from '@/components/FavoritesArt';
import Icon from '@/components/Icon';
import { useScreenBottomPadding } from '@/hooks/useScreenBottomPadding';
import { useListPadding } from '@/hooks/useScreenSize';
import { songsLabel, useT } from '@/i18n';
import type { DownloadJob } from '@/lib/downloadJobs';
import { useAuthStore } from '@/store/auth';
import { useMyDownloadJobs } from '@/store/downloadJobs';
import { LIBRARY_GROUP, useDownloads } from '@/store/downloads';
import { useNetworkType } from '@/store/networkType';
import { useSettings } from '@/store/settings';
import { colors, fontSize, spacing, themed, tracking, useTheme } from '@/theme';

/** Names shown of what failed; past this the list says how many more. */
const NAMES = 5;

/** The screen it was downloaded from, for the ones that have one. */
function hrefOf(key: string): Href | null {
  if (key === 'favorites') return '/favorites';
  const at = key.indexOf(':');
  const kind = key.slice(0, at);
  const id = encodeURIComponent(key.slice(at + 1));
  return ['album', 'playlist', 'artist', 'genre', 'podcast'].includes(kind)
    ? (`/${kind}/${id}` as Href)
    : null;
}

function JobRow({ job }: { job: DownloadJob }) {
  const t = useT();
  const router = useRouter();
  const lang = useSettings((s) => s.language);
  const { accent } = useTheme();
  const wifiOnly = useSettings((s) => s.downloadWifiOnly);
  const cellular = useNetworkType((s) => s.cellular);
  const offline = useAuthStore((s) => s.offline);
  const running = useDownloads((s) => !!s.active[job.key]);
  const cancel = useDownloads((s) => s.cancelDownload);
  const retry = useDownloads((s) => s.retryDownload);

  const items: { id: string; title?: string }[] = job.episodes ?? job.songs;
  const title =
    job.title ??
    (job.key === 'favorites'
      ? t('Favorites')
      : job.key === LIBRARY_GROUP
        ? t('Your library')
        : songsLabel(job.total ?? items.length, lang));
  const href = hrefOf(job.key);
  const onData = cellular && (wifiOnly || !!job.wifiOnly);
  const status = job.failed
    ? job.episodes
      ? t("{n} episodes couldn't be downloaded", { n: items.length })
      : t("{n} songs couldn't be downloaded", { n: items.length })
    : onData
      ? t('Waiting for Wi-Fi')
      : t('Waiting for connection');
  // Nothing to wait for that a tap could not try now.
  const canStart = !running && !onData && (!offline || !!job.episodes);

  return (
    <View style={styles.row}>
      <Pressable
        style={({ pressed }) => [styles.main, pressed && href && { opacity: 0.6 }]}
        disabled={!href}
        onPress={() => href && router.push(href)}
      >
        {job.key === 'favorites' ? (
          <FavoritesArt size={48} />
        ) : (
          <Cover uri={job.cover ? coverArtUrl(job.cover, COVER.thumb) : undefined} size={48} />
        )}
        <View style={styles.info}>
          <Text style={styles.title} numberOfLines={1}>
            {title}
          </Text>
          <View style={styles.subLine}>
            <DownloadSub groupKey={job.key} style={styles.sub} short={!!job.episodes}>
              <Text style={[styles.sub, job.failed && { color: colors.danger }]} numberOfLines={1}>
                {status}
              </Text>
            </DownloadSub>
          </View>
          {job.failed && !running ? (
            <Text style={styles.names} numberOfLines={3}>
              {items
                .slice(0, NAMES)
                .map((i) => i.title)
                .filter(Boolean)
                .join(', ')}
              {items.length > NAMES ? ` +${items.length - NAMES}` : ''}
            </Text>
          ) : null}
        </View>
      </Pressable>
      {canStart ? (
        <Pressable
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel={t('Retry')}
          onPress={() => void retry(job.key)}
        >
          <Icon name="refresh-outline" size={22} color={accent} />
        </Pressable>
      ) : null}
      <Pressable
        hitSlop={10}
        accessibilityRole="button"
        accessibilityLabel={running ? t('Stop') : t('Remove')}
        onPress={() => cancel(job.key)}
      >
        <Icon name="close" size={22} color={colors.textSecondary} />
      </Pressable>
    </View>
  );
}

export default function ActiveDownloadsScreen() {
  useTheme();
  const t = useT();
  const bottomPad = useScreenBottomPadding();
  const listPad = useListPadding(spacing.lg);
  const jobs = Object.values(useMyDownloadJobs());

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.bar}>
        <BackChevron size={28} label={t('Close')} />
        <Text style={styles.barTitle}>{t('Downloads in progress')}</Text>
        <View style={{ width: 28 }} />
      </View>
      <FlatList
        data={jobs}
        keyExtractor={(j) => j.key}
        contentContainerStyle={[
          { paddingBottom: bottomPad, paddingHorizontal: listPad },
          jobs.length === 0 && emptyListStyle,
        ]}
        renderItem={({ item }) => <JobRow job={item} />}
        ListEmptyComponent={
          <EmptyState
            icon="arrow-down-circle-outline"
            title={t('Nothing downloading')}
            subtitle={t('What you download shows up here until it finishes.')}
          />
        }
      />
    </SafeAreaView>
  );
}

const styles = themed((colors) => ({
  safe: { flex: 1, backgroundColor: colors.page },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  barTitle: {
    flex: 1,
    textAlign: 'center',
    color: colors.text,
    fontSize: fontSize.lg,
    letterSpacing: tracking.heading,
    fontWeight: '500',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
    paddingVertical: spacing.md,
  },
  main: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  info: { flex: 1, minWidth: 0 },
  title: { color: colors.text, fontSize: fontSize.md, fontWeight: '500' },
  subLine: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },
  sub: { color: colors.textSecondary, fontSize: fontSize.sm, flexShrink: 1 },
  names: { color: colors.textMuted, fontSize: fontSize.xs, marginTop: 2 },
}));
