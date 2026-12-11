/**
 * Settings › Connected services: where what you play is told to someone else
 * — Last.fm and ListenBrainz through scrobbling, and your Discord profile.
 * They used to close the playback screen, between autoplay and the system
 * switches, where nobody looking for "Discord" would think to scroll.
 */
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';

import {
  Field,
  SelectList,
  SettingRow,
  SettingsGroup,
  SettingsPage,
  SettingsScroll,
  SwitchList,
  settingsStyles,
} from '@/components/SettingsUI';
import { useT } from '@/i18n';
import {
  discordPresenceSupported,
  discordStatus,
  watchDiscordStatus,
  type DiscordStatus,
} from '@/lib/discordPresence';
import { DISCORD_DELAY_OPTIONS, useSettings } from '@/store/settings';
import { useTheme } from '@/theme';

/**
 * The connection state in words. Every branch calls `t` with a literal, not a
 * key looked up in a table: the i18n check reads the source for what the app
 * asks for, and a key built at runtime is a string nothing can find.
 */
function discordLine(status: DiscordStatus, t: ReturnType<typeof useT>): string {
  switch (status) {
    case 'noDiscord':
      return t('No Discord app found on this phone.');
    case 'connecting':
      return t('Connecting…');
    case 'connected':
      return t('Connected.');
    case 'noAnswer':
      return t("Discord didn't answer.");
    default:
      return t('Waiting for something to play.');
  }
}

export default function ServicesSettings() {
  // Repaints on a change of appearance or accent: a stack keeps this screen
  // mounted while you are on another one, out of reach of anything else.
  useTheme();
  const t = useT();
  const router = useRouter();
  const discordPresence = useSettings((s) => s.discordPresence);
  const setDiscordPresence = useSettings((s) => s.setDiscordPresence);
  const discordShowPaused = useSettings((s) => s.discordShowPaused);
  const setDiscordShowPaused = useSettings((s) => s.setDiscordShowPaused);
  const discordStatusDisplay = useSettings((s) => s.discordStatusDisplay);
  const setDiscordStatusDisplay = useSettings((s) => s.setDiscordStatusDisplay);
  const discordCardTitle = useSettings((s) => s.discordCardTitle);
  const setDiscordCardTitle = useSettings((s) => s.setDiscordCardTitle);
  const discordShowPodcasts = useSettings((s) => s.discordShowPodcasts);
  const setDiscordShowPodcasts = useSettings((s) => s.setDiscordShowPodcasts);
  const discordShowCover = useSettings((s) => s.discordShowCover);
  const setDiscordShowCover = useSettings((s) => s.setDiscordShowCover);
  const discordDelaySec = useSettings((s) => s.discordDelaySec);
  const setDiscordDelaySec = useSettings((s) => s.setDiscordDelaySec);
  // What the connection is doing, while this screen is open. Read on mount as
  // well as watched: the status is usually already settled by then.
  const [discordState, setDiscordState] = useState<DiscordStatus>(discordStatus);
  useEffect(() => watchDiscordStatus(setDiscordState), []);

  return (
    <SettingsPage title={t('Connected services')}>
      <SettingsScroll>
        {/* Its own screen: two sliders and a line of explanation. */}
        <Text style={[settingsStyles.sectionTitle, { marginTop: 0 }]}>{t('Scrobbling')}</Text>
        <SettingsGroup>
          <SettingRow
            label={t('When a song counts as played')}
            chevron
            onPress={() => router.push('/settings/scrobbling')}
          />
        </SettingsGroup>
        {discordPresenceSupported() ? (
          <Text style={settingsStyles.sectionTitle}>Discord</Text>
        ) : null}
        {discordPresenceSupported() ? (
          <SettingsGroup>
            <SwitchList
              options={[
                {
                  label: t('Show on Discord'),
                  description: t('Needs the Discord app on this phone.'),
                  value: discordPresence,
                  onChange: setDiscordPresence,
                },
              ]}
            />
            {/* Only once it is on. The connection line comes straight after the
                switch: for somebody who turned it on and sees nothing on their
                profile, it is the reason - the silence #369 was reported as -
                and at the bottom it sat under a column of switches that all
                looked like they were working. */}
            {discordPresence ? (
              <Field label={t('Connection')} value={discordLine(discordState, t)} />
            ) : null}
            {discordPresence ? (
              // With no Discord app there is nothing for these to change yet:
              // dimmed, still there to set up beforehand.
              <View style={discordState === 'noDiscord' ? { opacity: 0.5 } : null}>
                <SwitchList
                  options={[
                    {
                      label: t('Show while paused'),
                      description: t(
                        'The song stays on your profile, marked as paused.',
                      ),
                      value: discordShowPaused,
                      onChange: setDiscordShowPaused,
                    },
                    {
                      label: t('Show podcasts and radio'),
                      description: t('Off, only music goes on your profile.'),
                      value: discordShowPodcasts,
                      onChange: setDiscordShowPodcasts,
                    },
                    {
                      label: t('Show the cover'),
                      description: t("Off, your profile shows the Resonus icon instead of the album's cover."),
                      value: discordShowCover,
                      onChange: setDiscordShowCover,
                    },
                  ]}
                />
                <SelectList
                  label={t('Wait before showing')}
                  description={t('So skipping through songs doesn\'t show each one.')}
                  options={DISCORD_DELAY_OPTIONS.map((sec) => ({
                    value: sec,
                    label: sec === 0 ? t('Off') : `${sec} s`,
                  }))}
                  value={discordDelaySec}
                  onChange={setDiscordDelaySec}
                />
                <SelectList
                  label={t('Beside your name')}
                  description={t('Shown next to your name in member lists.')}
                  options={[
                    { value: 'song', label: t('Song') },
                    { value: 'artist', label: t('Artist') },
                    { value: 'app', label: 'Resonus' },
                  ]}
                  value={discordStatusDisplay}
                  onChange={setDiscordStatusDisplay}
                />
                <SelectList
                  label={t('Card title')}
                  description={t('What comes after “Listening to” on top of your profile card.')}
                  options={[
                    { value: 'app', label: 'Resonus' },
                    { value: 'artist', label: t('Artist') },
                    { value: 'song', label: t('Song') },
                  ]}
                  value={discordCardTitle}
                  onChange={setDiscordCardTitle}
                />
              </View>
            ) : null}
          </SettingsGroup>
        ) : null}
      </SettingsScroll>
    </SettingsPage>
  );
}
