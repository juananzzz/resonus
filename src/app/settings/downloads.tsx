/**
 * Settings › Downloads: quality, Wi-Fi only, used space (with visual
 * disk bar, Spotify-style) and full clear. Brings together what previously
 * lived split between "Quality & playback" and "Library". Offline, everything
 * about downloading is greyed out rather than taken away (#114): it needs a
 * server, but it is still where you left it. Used space and delete keep
 * working, since freeing space needs no network.
 */
import { Paths } from 'expo-file-system';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';

import { Dialog } from '@/components/Dialog';
import {
  SelectList,
  SettingRow,
  SettingsGroup,
  SettingsPage,
  SettingsScroll,
  settingsStyles,
  SwitchList,
} from '@/components/SettingsUI';
import { albumsLabel, playlistsLabel, songsLabel, downloadsLabel, useT } from '@/i18n';
import { appStorageParts, appStorageTotal, type StorageParts } from '@/lib/appStorage';
import { clearTemporaryData } from '@/lib/clearCache';
import { formatBytes } from '@/lib/format';
import { getAllSongs } from '@/api/data';
import { isManualOffline } from '@/api/netGate';
import type { Song } from '@/api/subsonic';
import { useDownloadMessage } from '@/hooks/useDownloadMessage';
import { useAuthStore } from '@/store/auth';
import { useMyDownloadJobs } from '@/store/downloadJobs';
import { fetchMissingCovers, LIBRARY_GROUP, useDownloads } from '@/store/downloads';
import { useLibraryMirror, type MirrorStats } from '@/store/libraryMirror';
import {
  BITRATE_OPTIONS,
  DOWNLOAD_CONCURRENCY_OPTIONS,
  SONG_CACHE_LIMITS_GB,
  TRANSCODE_FORMATS,
  useSettings,
} from '@/store/settings';
import { cacheBytes, useSongCache } from '@/store/songCache';
import { useToast } from '@/store/toast';
import { colors, fontSize, radius, spacing, themed, useTheme } from '@/theme';

/** Disk space (total and free), or null if the system doesn't expose it. */
function diskSpace(): { total: number; free: number } | null {
  try {
    const total = Paths.totalDiskSpace;
    const free = Paths.availableDiskSpace;
    if (total > 0 && free >= 0) return { total, free };
  } catch {
    // a platform that does not support it, say
  }
  return null;
}

/** One line of the breakdown under the bar: what it is, and what it weighs. */
function PartLine({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.partLine}>
      <Text style={styles.partLabel}>{label}</Text>
      <Text style={styles.legendText}>{value}</Text>
    </View>
  );
}

/** Color dot + label with size, for the bar legend. */
function LegendItem({ color, label, value }: { color: string; label: string; value: string }) {
  return (
    <View style={styles.legendItem}>
      <View style={[styles.legendDot, { backgroundColor: color }]} />
      <Text style={styles.legendText}>
        {label} · {value}
      </Text>
    </View>
  );
}

/** Color of the "other" segment (what the rest of the device occupies). */
const OTHER_COLOR = '#7a7a7a';
/** The offline copy's share of the bar. Not the accent, which is the music
 *  itself, and not the grey of what belongs to other apps. */
const OFFLINE_COLOR = '#4a6fa5';
/** The song cache's share: music too, but none of it kept on purpose. */
const CACHE_COLOR = '#8a6bb0';
/** Below this, naming a folder says less than the line costs to read. It is
 *  still counted in the bar; it just isn't worth a line of its own. */
const LISTED_MIN = 100 * 1024;

const NO_SONGS: Song[] = [];

export default function DownloadsSettings() {
  // Repaints on a change of appearance or accent: a stack keeps this screen
  // mounted while you are on another one, out of reach of anything else.
  useTheme();
  const t = useT();
  const router = useRouter();
  const toast = useToast((s) => s.show);
  // The Downloading group stays alive in automatic offline: a podcast
  // download never asks the server, so its concurrency and Wi-Fi rules
  // still steer transfers while the server is merely not answering.
  const downloadsLive = !isManualOffline();
  const offlineNow = useAuthStore((s) => s.offline);
  const hasServer = useAuthStore((s) => !!s.auth);
  const profileCount = useAuthStore((s) => s.profiles.length);
  const [fetchingCovers, setFetchingCovers] = useState(false);
  const lang = useSettings((s) => s.language);
  // From the store, not `colors.accent`: without subscription the space bar
  // would keep the previous accent while the screen stays mounted.
  const { accent } = useTheme();
  const downloadBitRate = useSettings((s) => s.downloadBitRate);
  const setDownloadBitRate = useSettings((s) => s.setDownloadBitRate);
  const downloadFormat = useSettings((s) => s.downloadFormat);
  const setDownloadFormat = useSettings((s) => s.setDownloadFormat);
  const downloadLosslessOnly = useSettings((s) => s.downloadLosslessOnly);
  const setDownloadLosslessOnly = useSettings((s) => s.setDownloadLosslessOnly);
  const downloadConcurrency = useSettings((s) => s.downloadConcurrency);
  const setDownloadConcurrency = useSettings((s) => s.setDownloadConcurrency);
  const downloadWifiOnly = useSettings((s) => s.downloadWifiOnly);
  const setDownloadWifiOnly = useSettings((s) => s.setDownloadWifiOnly);
  const autoOfflineSwitch = useSettings((s) => s.autoOfflineSwitch);
  const setAutoOfflineSwitch = useSettings((s) => s.setAutoOfflineSwitch);
  const hideUnavailableOffline = useSettings((s) => s.hideUnavailableOffline);
  const setHideUnavailableOffline = useSettings((s) => s.setHideUnavailableOffline);
  const songCache = useSettings((s) => s.songCache);
  const setSongCache = useSettings((s) => s.setSongCache);
  const songCacheLimitGb = useSettings((s) => s.songCacheLimitGb);
  const setSongCacheLimitGb = useSettings((s) => s.setSongCacheLimitGb);
  const cacheEntries = useSongCache((s) => s.entries);
  const cacheCount = Object.keys(cacheEntries).length;
  const cacheUsed = cacheBytes(cacheEntries);
  const files = useDownloads((s) => s.files);
  const usageBytes = useDownloads((s) => s.usageBytes);
  const jobCount = Object.keys(useMyDownloadJobs()).length;
  const clearAll = useDownloads((s) => s.clearAll);

  const downloadLibrary = useDownloads((s) => s.downloadLibrary);
  const libraryRunning = useDownloads((s) => !!s.active[LIBRARY_GROUP]);
  /** Songs of the library read so far, while it is being read. */
  const [counting, setCounting] = useState<number | null>(null);
  const [librarySongs, setLibrarySongs] = useState<Song[]>(NO_SONGS);
  const [confirmLibrary, setConfirmLibrary] = useState(false);
  const libraryMsg = useDownloadMessage(librarySongs);
  const here = useRef(true);
  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
    };
  }, []);

  async function onDownloadLibrary() {
    if (libraryRunning) {
      router.push('/settings/active-downloads');
      return;
    }
    if (counting != null) return;
    setCounting(0);
    try {
      const songs = await getAllSongs((n) => {
        if (here.current) setCounting(n);
        return here.current;
      });
      if (!songs || !here.current) return;
      const got = useDownloads.getState().files;
      if (songs.length === 0) toast(t('No songs yet'));
      else if (songs.every((s) => got[s.id])) toast(t('Your whole library is already downloaded'));
      else {
        setLibrarySongs(songs);
        setConfirmLibrary(true);
      }
    } catch {
      if (here.current) toast(t("Couldn't load songs."));
    } finally {
      if (here.current) setCounting(null);
    }
  }

  const [usage, setUsage] = useState<number | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const count = Object.keys(files).length;
  // The other thing kept for offline use, and the one nobody can see: the copy
  // of the library. Reported rather than managed — it is what turns "the app
  // feels slow" into a number someone can put in an issue (#50).
  const [mirror, setMirror] = useState<MirrorStats | null>(null);
  // Everything else the app keeps that is neither the music nor the mirror.
  const [parts, setParts] = useState<StorageParts | null>(null);

  // Measured on entering the screen and after deleting, not on every change of
  // `count`: while something downloads that changes with each song, and it used
  // to restart the whole measurement each time, so with auto-download on it
  // never finished (#50).
  useEffect(() => {
    let active = true;
    // The mirror first, on purpose. File system calls are served by one native
    // queue, so asking for it after the downloads meant this line waiting
    // behind them, and it is the cheap one.
    void useLibraryMirror
      .getState()
      .stats()
      .then((s) => {
        if (!active) return;
        setMirror(s);
        // After the first numbers are on screen, not before: measuring those
        // folders is a walk over every file in them, and it holds the JS
        // thread while it runs (#50).
        setParts(appStorageParts());
      });
    usageBytes().then((n) => {
      if (active) setUsage(n);
    });
    return () => {
      active = false;
    };
  }, [usageBytes]);

  return (
    <SettingsPage title={t('Downloads & offline')}>
      <SettingsScroll>
        {jobCount > 0 ? (
          <View style={{ marginBottom: spacing.md }}>
            <SettingRow
              icon="arrow-down-circle-outline"
              label={t('Downloads in progress')}
              right={String(jobCount)}
              chevron
              onPress={() => router.push('/settings/active-downloads')}
            />
          </View>
        ) : null}
        {/* The first title sticks to the header (no section margin). */}
        <Text style={[settingsStyles.sectionTitle, { marginTop: 0 }]}>{t('Downloading')}</Text>
        {/* Nothing can be downloaded without a server, so a manual "use no
            network" greys these out rather than taking them away: what they
            say still holds for the next download, and a setting that moves
            house is one you hunt for through every other screen (#114).
            Automatic offline leaves them alive: a podcast download never
            asks the server, and these rules steer that transfer too. */}
        {/* Quality first and the codec under it, as in Quality & playback:
            at "Original" the original file is downloaded and the codec has
            nothing to do, so it reads as a pair and is greyed out (#72). */}
        <SettingsGroup>
          <SelectList
            label={t('Download quality')}
            description={t('Applies to new downloads only.')}
            // Only "Original" is a word; the rest are a number and a unit.
            options={BITRATE_OPTIONS.map((opt) => ({
              value: opt.value,
              label: opt.value === 0 ? t('Original') : opt.label,
            }))}
            value={downloadBitRate}
            onChange={setDownloadBitRate}
            disabled={!downloadsLive}
          />
          <SelectList
            label={t('Download codec')}
            description={
              downloadBitRate > 0
                ? t('Your server must support it.')
                : t('At “Original” quality nothing is converted.')
            }
            options={TRANSCODE_FORMATS.map((v) => ({
              value: v,
              label: v === '' ? t('Server default') : v.toUpperCase(),
            }))}
            value={downloadFormat}
            onChange={setDownloadFormat}
            disabled={!downloadsLive || downloadBitRate === 0}
            disabledLabel={downloadBitRate === 0 ? t('Not used') : undefined}
          />
          <SwitchList
            options={[
              {
                label: t('Convert lossless files only (downloads)'),
                description: t(
                  'Only lossless files like FLAC are converted. MP3, AAC and Opus are downloaded as they are.',
                ),
                value: downloadLosslessOnly,
                onChange: setDownloadLosslessOnly,
                disabled: !downloadsLive || downloadBitRate === 0,
              },
            ]}
          />
          <SelectList
            label={t('Simultaneous downloads')}
            options={DOWNLOAD_CONCURRENCY_OPTIONS.map((n) => ({ value: n, label: String(n) }))}
            value={downloadConcurrency}
            onChange={setDownloadConcurrency}
            disabled={!downloadsLive}
          />
          <SwitchList
            options={[
              {
                label: t('Download over Wi-Fi only'),
                value: downloadWifiOnly,
                onChange: setDownloadWifiOnly,
                disabled: !downloadsLive,
              },
            ]}
          />
        </SettingsGroup>
        {hasServer ? (
          <View style={{ marginTop: spacing.md }}>
            <SettingRow
              icon="cloud-download-outline"
              label={t('Download the whole library')}
              right={counting != null ? songsLabel(counting, lang) : undefined}
              chevron={libraryRunning}
              disabled={offlineNow}
              onPress={() => void onDownloadLibrary()}
            />
          </View>
        ) : null}
        <Text style={settingsStyles.sectionTitle}>{t('Song cache')}</Text>
        <SettingsGroup>
          <SwitchList
            options={[
              {
                label: t('Cache songs you play'),
                description: t(
                  'Songs you play are saved on this phone and play from there next time, even offline. When it\'s full, the ones played longest ago make room.',
                ),
                value: songCache,
                onChange: setSongCache,
              },
            ]}
          />
          <SelectList
            label={t('Cache size')}
            options={SONG_CACHE_LIMITS_GB.map((gb) => ({ value: gb, label: `${gb} GB` }))}
            value={songCacheLimitGb}
            onChange={(gb) => {
              setSongCacheLimitGb(gb);
              void useSongCache.getState().trim();
            }}
            disabled={!songCache}
          />
          {/* Also with the cache off, while it still holds something: that is
              where it is emptied. */}
          {songCache || cacheCount > 0 ? (
            <SettingRow
              label={t('Cached songs')}
              right={`${formatBytes(cacheUsed)} · ${songsLabel(cacheCount, lang)}`}
              chevron
              onPress={() => router.push('/settings/cache')}
            />
          ) : null}
        </SettingsGroup>
        <Text style={settingsStyles.sectionTitle}>{t('Offline')}</Text>
        <SwitchList
          options={[
            {
              label: t('Automatic offline mode'),
              value: autoOfflineSwitch,
              onChange: setAutoOfflineSwitch,
            },
            {
              label: t('Hide unavailable songs'),
              value: hideUnavailableOffline,
              onChange: setHideUnavailableOffline,
            },
          ]}
        />
        <Text style={settingsStyles.sectionTitle}>{t('Storage used')}</Text>
        {(() => {
          const disk = diskSpace();
          if (!disk || usage == null) {
            return <Text style={styles.legendText}>{usage == null ? '…' : `${formatBytes(usage)} · ${downloadsLabel(count, lang)}`}</Text>;
          }
          // What the app keeps to work without a connection, which is not the
          // music: the copy of the library and the covers saved with it. It has
          // its own share of the bar because it grows on its own as you browse,
          // and until it was drawn nobody could see it at all.
          const offline =
            (mirror ? mirror.bytes + mirror.coverBytes : 0) +
            (parts ? appStorageTotal(parts) : 0);
          const other = Math.max(0, disk.total - disk.free - usage - offline - cacheUsed);
          // Fractions with a visible minimum: small downloads on a large disk
          // should appear as a sliver, not disappear.
          const frac = (n: number) => Math.max(n > 0 ? 0.012 : 0, n / disk.total);
          return (
            <>
              <View style={styles.bar}>
                <View style={{ flex: frac(other), backgroundColor: OTHER_COLOR }} />
                <View style={{ flex: frac(usage), backgroundColor: accent }} />
                <View style={{ flex: frac(cacheUsed), backgroundColor: CACHE_COLOR }} />
                <View style={{ flex: frac(offline), backgroundColor: OFFLINE_COLOR }} />
                <View style={{ flex: frac(disk.free), backgroundColor: colors.surfaceHighlight }} />
              </View>
              <View style={styles.legend}>
                <LegendItem color={OTHER_COLOR} label={t('Other')} value={formatBytes(other)} />
                <LegendItem
                  color={accent}
                  label={t('Downloads')}
                  value={`${formatBytes(usage)} (${downloadsLabel(count, lang)})`}
                />
                {cacheUsed > 0 ? (
                  <LegendItem
                    color={CACHE_COLOR}
                    label={t('Song cache')}
                    value={formatBytes(cacheUsed)}
                  />
                ) : null}
                <LegendItem
                  color={OFFLINE_COLOR}
                  label={t('Offline library')}
                  value={mirror ? formatBytes(offline) : '…'}
                />
                <LegendItem
                  color={colors.surfaceHighlight}
                  label={t('Free')}
                  value={formatBytes(disk.free)}
                />
              </View>
            </>
          );
        })()}
        {/* What that share of the bar is made of, item by item. They grow for
            different reasons and at different rates, so one number for all of
            them would say where the space went without saying why. What weighs
            nothing is left out rather than listed as zero. */}
        <View style={[settingsStyles.cardBox, styles.parts]}>
          <PartLine
            label={t('Library metadata copy')}
            value={
              mirror
                ? `${formatBytes(mirror.bytes)} · ${albumsLabel(mirror.albums, lang)} · ${playlistsLabel(mirror.playlists, lang)}`
                : '…'
            }
          />
          {mirror && mirror.coverBytes > 0 ? (
            <PartLine label={t('Cover art')} value={formatBytes(mirror.coverBytes)} />
          ) : null}
          {parts
            ? (
                [
                  ['lyrics', t('Lyrics')],
                  ['localLibrary', t('Local library index')],
                  ['playlistCovers', t('Playlist covers')],
                  ['legacyRadioCovers', t('Radio station art')],
                  ['outbox', t('Pending changes')],
                  ['podcasts', t('Podcast subscriptions')],
                ] as [keyof StorageParts, string][]
              )
                .filter(([key]) => parts[key] >= LISTED_MIN)
                .map(([key, label]) => (
                  <PartLine key={key} label={label} value={formatBytes(parts[key])} />
                ))
            : null}
        </View>
        {/* Greyed offline: what it drops can only be fetched again from the server. */}
        <SettingRow
          icon="trash-outline"
          label={t('Clear temporary data')}
          disabled={offlineNow}
          onPress={async () => {
            await clearTemporaryData();
            toast(t('Temporary data cleared'));
          }}
        />
        {/* Covers of downloads can go missing from disk and nothing brings
            them back by itself (#386): this fetches only the missing ones,
            into the files the downloads already point at. */}
        {count > 0 && hasServer ? (
          <SettingRow
            icon="image-outline"
            label={t('Fetch missing covers')}
            disabled={offlineNow || fetchingCovers}
            onPress={async () => {
              setFetchingCovers(true);
              try {
                const n = await fetchMissingCovers();
                toast(n > 0 ? t('Covers fetched: {n}', { n }) : t('No covers were missing'));
              } finally {
                setFetchingCovers(false);
              }
            }}
          />
        ) : null}
        {count > 0 ? (
          <SettingRow
            icon="trash-outline"
            label={t('Delete all downloads')}
            destructive
            onPress={() => setConfirmDelete(true)}
          />
        ) : null}
      </SettingsScroll>

      <Dialog
        visible={confirmLibrary}
        title={t('Download the whole library?')}
        message={libraryMsg.message}
        confirmLabel={t('Download')}
        onCancel={() => setConfirmLibrary(false)}
        onConfirm={() => {
          setConfirmLibrary(false);
          void downloadLibrary(librarySongs);
        }}
      />
      <Dialog
        visible={confirmDelete}
        title={t('Delete all downloads?')}
        message={
          profileCount > 1
            ? t('All downloaded music will be removed from this device, for every profile, not only this one.')
            : t('All downloaded music will be removed from this device.')
        }
        confirmLabel={t('Delete')}
        destructive
        onCancel={() => setConfirmDelete(false)}
        onConfirm={async () => {
          setConfirmDelete(false);
          await clearAll();
          setUsage(0);
          toast(t('Downloads deleted'));
        }}
      />
    </SettingsPage>
  );
}

const styles = themed((colors) => ({
  bar: {
    flexDirection: 'row',
    height: 10,
    borderRadius: radius.pill,
    overflow: 'hidden',
    marginTop: spacing.xs,
  },
  legend: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: spacing.lg,
    rowGap: spacing.xs,
    marginTop: spacing.sm,
    marginBottom: spacing.md,
  },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  parts: { paddingVertical: spacing.sm, paddingHorizontal: spacing.lg, marginBottom: spacing.sm },
  partLine: { flexDirection: 'row', gap: spacing.md, paddingVertical: spacing.xs },
  partLabel: { color: colors.textSecondary, fontSize: fontSize.xs, flex: 1 },
  legendDot: { width: 8, height: 8, borderRadius: radius.pill },
  legendText: { color: colors.textSecondary, fontSize: fontSize.xs },
}));
