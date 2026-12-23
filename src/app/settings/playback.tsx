/**
 * Settings › Quality & playback: streaming bitrate, sound and autoplay.
 * Scrobbling and Discord are in Connected services, and the screen and
 * battery switches in General.
 *
 * Offline, what is server-side stays where it is and is greyed out instead of
 * being taken away, so looking for a setting never ends in an empty screen
 * (#114). In the local profile it is taken away: there is no server that will
 * come back to make it work, and half a screen of permanent grey is not a
 * promise, it is furniture (see `useLocalProfile`). What is left is what the
 * phone can do on its own, which is the whole Sound section and the switches
 * that have nothing to do with a server.
 *
 * Download-related settings live in Settings › Downloads, and lyrics options in
 * Settings › Player.
 */
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Platform, Text } from 'react-native';

import {
  SelectList,
  SettingRow,
  SettingsGroup,
  SettingsPage,
  SettingsScroll,
  settingsStyles,
  SliderRow,
  SegmentedTabs,
  SwitchList,
} from '@/components/SettingsUI';
import { useLocalProfile } from '@/hooks/useLocalProfile';
import { useT } from '@/i18n';
import { useAuthStore } from '@/store/auth';
import { useTheme } from '@/theme';
import {
  BITRATE_OPTIONS,
  clampReplayGainPreamp,
  HIDE_RATED_OPTIONS,
  PAUSE_FADE_OPTIONS,
  REPLAY_GAIN_PREAMP_LIMIT,
  TRANSCODE_FORMATS,
  useSettings,
} from '@/store/settings';

export default function PlaybackSettings() {
  // Repaints on a change of appearance or accent: a stack keeps this screen
  // mounted while you are on another one, out of reach of anything else.
  useTheme();
  const t = useT();
  const router = useRouter();
  const offline = useAuthStore((s) => s.offline);
  const serverType = useAuthStore((s) => s.auth?.serverType);
  const local = useLocalProfile();
  const maxBitRate = useSettings((s) => s.maxBitRate);
  const setMaxBitRate = useSettings((s) => s.setMaxBitRate);
  const maxBitRateCellular = useSettings((s) => s.maxBitRateCellular);
  const setMaxBitRateCellular = useSettings((s) => s.setMaxBitRateCellular);
  const streamFormat = useSettings((s) => s.streamFormat);
  const setStreamFormat = useSettings((s) => s.setStreamFormat);
  const streamFormatCellular = useSettings((s) => s.streamFormatCellular);
  const setStreamFormatCellular = useSettings((s) => s.setStreamFormatCellular);
  const streamLosslessOnly = useSettings((s) => s.streamLosslessOnly);
  const setStreamLosslessOnly = useSettings((s) => s.setStreamLosslessOnly);
  const radiosEnabled = useSettings((s) => s.radiosEnabled);
  const radioEndless = useSettings((s) => s.radioEndless);
  const setRadioEndless = useSettings((s) => s.setRadioEndless);
  const autoplaySimilar = useSettings((s) => s.autoplaySimilar);
  const hideRatedUpTo = useSettings((s) => s.hideRatedUpTo);
  const setHideRatedUpTo = useSettings((s) => s.setHideRatedUpTo);
  const syncQueueFromServer = useSettings((s) => s.syncQueueFromServer);
  const setSyncQueueFromServer = useSettings((s) => s.setSyncQueueFromServer);
  const setAutoplaySimilar = useSettings((s) => s.setAutoplaySimilar);
  const crossfadeSec = useSettings((s) => s.crossfadeSec);
  const setCrossfadeSec = useSettings((s) => s.setCrossfadeSec);
  const pauseFadeMs = useSettings((s) => s.pauseFadeMs);
  const setPauseFadeMs = useSettings((s) => s.setPauseFadeMs);
  const preloadUpcoming = useSettings((s) => s.preloadUpcoming);
  const preferDownloads = useSettings((s) => s.preferDownloads);
  const setPreferDownloads = useSettings((s) => s.setPreferDownloads);
  const setPreloadUpcoming = useSettings((s) => s.setPreloadUpcoming);
  const preferPreciseTiming = useSettings((s) => s.preferPreciseTiming);
  const setPreferPreciseTiming = useSettings((s) => s.setPreferPreciseTiming);
  const replayGain = useSettings((s) => s.replayGain);
  const setReplayGain = useSettings((s) => s.setReplayGain);
  const replayGainPreampDb = useSettings((s) => s.replayGainPreampDb);
  const setReplayGainPreampDb = useSettings((s) => s.setReplayGainPreampDb);
  // Which network's quality is on show. A search result for the mobile data
  // pair opens on its tab.
  const { focus } = useLocalSearchParams<{ focus?: string }>();
  const [network, setNetwork] = useState<'wifi' | 'mobile'>(() =>
    focus === t('Streaming quality (mobile data)') || focus === t('Streaming codec (mobile data)') ? 'mobile' : 'wifi',
  );

  // Only "Original" is a word; the rest are a number and a unit that read the
  // same in every language.
  const bitrateOptions = BITRATE_OPTIONS.map((opt) => ({
    value: opt.value,
    label: opt.value === 0 ? t('Original') : opt.label,
  }));
  const codecOptions = TRANSCODE_FORMATS.map((v) => ({
    value: v,
    label: v === '' ? t('Server default') : v.toUpperCase(),
  }));

  return (
    <SettingsPage title={t('Quality & playback')}>
      <SettingsScroll>
        {/* Nothing here exists without a server to stream from, so the local
            profile does not get the section at all: it is the one profile where
            these will never do anything (see `useLocalProfile`). Everything
            below it stands on its own and stays. */}
        {local ? null : (
          <>
            {/* The first title sticks to the header (no section margin). */}
            <Text style={[settingsStyles.sectionTitle, { marginTop: 0 }]}>{t('Streaming')}</Text>
            {/* Offline there is no stream, so none of this does anything. It is
                greyed out rather than taken away: a setting that is not where you
                left it sends you hunting through every other screen before you work
                out it was never there (#114). What each one says still holds for
                when the connection is back. A line saying as much used to stand
                here; a whole section in grey already says it, and being told twice
                reads like being talked down to (raised by @ztx-lyghters). */}
            {/* First, because it is the question of whether any of the quality
                settings below apply to a song at all. It used to sit under them,
                which read fine while they were four plain rows; under a heading it
                would have looked like one more mobile data setting. */}
            <SettingsGroup>
              <SelectList
                label={t('Play downloaded songs from the phone')}
                description={t(
                  'Uses no data. Choose otherwise if your downloads are smaller copies. Offline they always play from the phone.',
                )}
                options={[
                  { value: 'always', label: t('Always') },
                  { value: 'cellular', label: t('On mobile data only') },
                  { value: 'original', label: t('Only if it is the original file') },
                  { value: 'never', label: t('Never') },
                ]}
                value={preferDownloads}
                onChange={setPreferDownloads}
                disabled={offline}
              />
              <SwitchList
                options={[
                  {
                    label: t('Preload upcoming tracks'),
                    description: t(
                      'For slow servers. Nothing is saved on the phone.',
                    ),
                    value: preloadUpcoming,
                    onChange: setPreloadUpcoming,
                    disabled: offline,
                  },
                  // AVFoundation's key: Android has no such switch to throw.
                  ...(Platform.OS === 'ios'
                    ? [
                        {
                          label: t('Precise timing'),
                          description: t(
                            'Exact seeking, but some tracks take a moment to start. Off, they start at once and a seek may land slightly off.',
                          ),
                          value: preferPreciseTiming,
                          onChange: setPreferPreciseTiming,
                          disabled: offline,
                        },
                      ]
                    : []),
                  {
                    label: t('Convert lossless files only (streaming)'),
                    description: t(
                      'Only lossless files like FLAC are converted. MP3, AAC and Opus stream as they are.',
                    ),
                    value: streamLosslessOnly,
                    onChange: setStreamLosslessOnly,
                    // Nothing to skip when neither network transcodes.
                    disabled: offline || (maxBitRate === 0 && maxBitRateCellular === 0),
                  },
                ]}
              />
            </SettingsGroup>
            {/* One card per network, picked with the tabs above it, instead of
                the same two rows twice in a row telling them apart by what is
                in brackets. The brackets stay in the labels: read on its own,
                as a search result, a row still has to say which network. Each
                codec sits right under its own quality: it only applies where a
                bitrate is set, and at "Original" nothing is transcoded, so it is
                greyed out rather than silently ignored (#72). */}
            <SegmentedTabs
              options={[
                { value: 'wifi', label: 'Wi-Fi' },
                { value: 'mobile', label: t('Mobile data') },
              ]}
              value={network}
              onChange={setNetwork}
            />
            {network === 'wifi' ? (
              <SettingsGroup>
                <SelectList
                  label={t('Streaming quality (Wi-Fi)')}
                  options={bitrateOptions}
                  value={maxBitRate}
                  onChange={setMaxBitRate}
                  disabled={offline}
                />
                <SelectList
                  label={t('Streaming codec (Wi-Fi)')}
                  description={
                    maxBitRate > 0
                      ? t('Your server must support it.')
                      : t('At “Original” quality nothing is converted.')
                  }
                  options={codecOptions}
                  value={streamFormat}
                  onChange={setStreamFormat}
                  disabled={offline || maxBitRate === 0}
                  disabledLabel={maxBitRate === 0 ? t('Not used') : undefined}
                />
              </SettingsGroup>
            ) : (
              <SettingsGroup>
                <SelectList
                  label={t('Streaming quality (mobile data)')}
                  options={bitrateOptions}
                  value={maxBitRateCellular}
                  onChange={setMaxBitRateCellular}
                  disabled={offline}
                />
                <SelectList
                  label={t('Streaming codec (mobile data)')}
                  description={
                    maxBitRateCellular > 0
                      ? t('Your server must support it.')
                      : t('At “Original” quality nothing is converted.')
                  }
                  options={codecOptions}
                  value={streamFormatCellular}
                  onChange={setStreamFormatCellular}
                  disabled={offline || maxBitRateCellular === 0}
                  disabledLabel={maxBitRateCellular === 0 ? t('Not used') : undefined}
                />
              </SettingsGroup>
            )}
          </>
        )}

        {/* First on the screen when the streaming section is gone, and a
            heading that sticks to the header wants no margin above it. */}
        <Text style={[settingsStyles.sectionTitle, local && { marginTop: 0 }]}>{t('Sound')}</Text>
        <SettingsGroup>
          <SettingRow
            label={t('Equalizer')}
            chevron
            onPress={() => router.push('/settings/equalizer')}
          />
          <SliderRow
            label={t('Crossfade')}
            value={crossfadeSec}
            max={12}
            formatValue={(v) => (v === 0 ? t('Off') : `${v} s`)}
            onChange={setCrossfadeSec}
          />
          <SelectList
            label={t('Fade on pause and resume')}
            description={t('Only from the app: the notification and headphones stay instant.')}
            options={PAUSE_FADE_OPTIONS.map((ms) => ({
              value: ms as number,
              label: ms === 0 ? t('Off') : `${ms} ms`,
            }))}
            value={pauseFadeMs}
            onChange={setPauseFadeMs}
          />
          <SelectList
            label={t('Normalize volume')}
            description={t("Uses your files' ReplayGain tags.")}
            options={[
              { value: 'off', label: t('Off') },
              { value: 'auto', label: t('Automatic') },
              { value: 'track', label: t('By track') },
              { value: 'album', label: t('By album') },
            ]}
            value={replayGain}
            onChange={setReplayGain}
          />
          {/* Only with normalization on: with nothing normalizing, there is no
              level to move and the slider would do nothing at all. No description
              either: it sits right under the one that explains normalizing, and a
              paragraph that tall makes the row jump while the slider moves. */}
          {replayGain === 'off' ? null : (
            <SliderRow
              label={t('Pre-amp')}
              value={replayGainPreampDb}
              min={-REPLAY_GAIN_PREAMP_LIMIT}
              max={REPLAY_GAIN_PREAMP_LIMIT}
              step={0.5}
              formatValue={(v) => `${v > 0 ? '+' : ''}${clampReplayGainPreamp(v).toFixed(1)} dB`}
              // The slider covers the whole range in half dB steps; the tenths
              // that a finger can't land on are what the pad is for.
              fineTune={{ step: 0.1, doneLabel: t('Done') }}
              onChange={setReplayGainPreampDb}
            />
          )}
        </SettingsGroup>

        <Text style={settingsStyles.sectionTitle}>{t('Playback')}</Text>
        {/* Both server only: what comes next is the server's idea of similar,
            and the queue on the server is the server's. In the local profile
            there is nobody to ask, and an empty SwitchList still draws its card. */}
        <SettingsGroup>
          {local ? null : (
            <SwitchList
              options={[
                {
                  label: t('Autoplay'),
                  description: t('Play similar songs when the queue ends. Mixes always do.'),
                  value: autoplaySimilar,
                  onChange: setAutoplaySimilar,
                  disabled: offline,
                },
                // Jellyfin keeps no queue on the server.
                ...(serverType === 'jellyfin'
                  ? []
                  : [
                      {
                        label: t('Pick up the queue from other players'),
                        description: t(
                          'On opening with nothing playing, continue where another player left off.',
                        ),
                        value: syncQueueFromServer,
                        onChange: setSyncQueueFromServer,
                        disabled: offline,
                      },
                    ]),
              ]}
            />
          )}
          {radiosEnabled ? (
            <SwitchList
              options={[
                {
                  label: t('Keep playing when a radio ends'),
                  description: t('When its songs run out, another round from the same artists.'),
                  value: radioEndless,
                  onChange: setRadioEndless,
                },
              ]}
            />
          ) : null}
          {/* Ratings are the server's, and Jellyfin has none of one's own. */}
          {local || serverType === 'jellyfin' ? null : (
            <SelectList
              label={t('Skip low-rated music')}
              description={t(
                'Artists, albums and songs with this rating or lower stay out of shuffle, mixes, radios and Home. You can still play them yourself.',
              )}
              options={HIDE_RATED_OPTIONS.map((n) => ({
                value: n,
                label:
                  n === 0 ? t('Off') : n === 1 ? t('1 star') : t('{n} stars or fewer', { n }),
              }))}
              value={hideRatedUpTo}
              onChange={setHideRatedUpTo}
            />
          )}
        </SettingsGroup>
      </SettingsScroll>
    </SettingsPage>
  );
}
