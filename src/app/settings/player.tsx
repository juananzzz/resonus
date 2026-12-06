/** Settings › Player: looks and extras for the playback screen. */
import type { AnimatedArtworkMode } from '@/lib/artworkLayout';
import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';

import { canBlurBars } from '@/components/BarBlur';
import { MiniPlayerPreview, PlayerScreenPreview } from '@/components/PlayerPreview';
import {
  SelectList,
  SettingRow,
  SettingsGroup,
  SettingsPage,
  SettingsScroll,
  settingsStyles,
  SwitchList,
  TextRow,
} from '@/components/SettingsUI';
import { useLocalProfile } from '@/hooks/useLocalProfile';
import { useT } from '@/i18n';
import { useAuthStore } from '@/store/auth';
import { spacing, themed, useTheme } from '@/theme';
import {
  type CoverDoubleTapAction,
  type CoverTapAction,
  type MiniPlayerButtons,
  type ScreenBackground,
  type PreviousButtonMode,
  useSettings,
} from '@/store/settings';

/**
 * The cover's actions, the same list for one tap and for two.
 *
 * Which of them belongs on which tap is the listener's call: play/pause on the
 * single and the lyrics on the double is as reasonable as the other way round.
 */
function coverTapOptions(t: ReturnType<typeof useT>): { value: CoverTapAction; label: string }[] {
  return [
    { value: 'none', label: t('Nothing') },
    { value: 'screen', label: t('Open lyrics screen') },
    { value: 'inline', label: t('Show lyrics on the cover') },
    { value: 'album', label: t('Go to album') },
    { value: 'playPause', label: t('Play or pause') },
    { value: 'favorite', label: t('Add to favorites') },
  ];
}

export default function PlayerSettings() {
  // Repaints on a change of appearance or accent: a stack keeps this screen
  // mounted while you are on another one, out of reach of anything else.
  useTheme();
  const t = useT();
  const router = useRouter();
  // Rating is a Subsonic thing: needs a server account and doesn't apply to
  // Jellyfin. It does work offline (queued in the outbox and uploaded on
  // reconnect), so its toggle is also shown offline, same as in the player.
  const hasAccount = useAuthStore((s) => !!s.auth);
  const local = useLocalProfile();
  const serverType = useAuthStore((s) => s.auth?.serverType);
  const canRate = hasAccount && serverType !== 'jellyfin';
  const showAudioQuality = useSettings((s) => s.showAudioQuality);
  const setShowAudioQuality = useSettings((s) => s.setShowAudioQuality);
  const showRating = useSettings((s) => s.showRating);
  const setShowRating = useSettings((s) => s.setShowRating);
  const showAlbumInfo = useSettings((s) => s.showAlbumInfo);
  const setShowAlbumInfo = useSettings((s) => s.setShowAlbumInfo);
  const swapPlayerButtons = useSettings((s) => s.swapPlayerButtons);
  const setSwapPlayerButtons = useSettings((s) => s.setSwapPlayerButtons);
  const showPlayedInQueue = useSettings((s) => s.showPlayedInQueue);
  const setShowPlayedInQueue = useSettings((s) => s.setShowPlayedInQueue);
  const playerBackground = useSettings((s) => s.playerBackground);
  const setPlayerBackground = useSettings((s) => s.setPlayerBackground);
  const fitCoverArt = useSettings((s) => s.fitCoverArt);
  const setFitCoverArt = useSettings((s) => s.setFitCoverArt);
  const animatedArtworkMode = useSettings((s) => s.animatedArtworkMode);
  const setAnimatedArtworkMode = useSettings((s) => s.setAnimatedArtworkMode);
  const animatedCoverVideo = useSettings((s) => s.animatedCoverVideo);
  const setAnimatedCoverVideo = useSettings((s) => s.setAnimatedCoverVideo);
  const animatedArtworkFps = useSettings((s) => s.animatedArtworkFps);
  const setAnimatedArtworkFps = useSettings((s) => s.setAnimatedArtworkFps);
  const animatedArtworkEndpoint = useSettings((s) => s.animatedArtworkEndpoint);
  const motionArtworkWifiOnly = useSettings((s) => s.motionArtworkWifiOnly);
  const setMotionArtworkWifiOnly = useSettings((s) => s.setMotionArtworkWifiOnly);
  const animatedCovers = useSettings((s) => s.animatedCovers);
  const setAnimatedCovers = useSettings((s) => s.setAnimatedCovers);
  const setAnimatedArtworkEndpoint = useSettings((s) => s.setAnimatedArtworkEndpoint);
  const miniPlayerColorBackground = useSettings((s) => s.miniPlayerColorBackground);
  const playerFullBleed = useSettings((s) => s.playerFullBleed);
  const setPlayerFullBleed = useSettings((s) => s.setPlayerFullBleed);
  const miniPlayerPills = useSettings((s) => s.miniPlayerPills);
  const setMiniPlayerPills = useSettings((s) => s.setMiniPlayerPills);
  const blurMiniPlayer = useSettings((s) => s.blurMiniPlayer);
  const miniPlayerProgress = useSettings((s) => s.miniPlayerProgress);
  const setMiniPlayerProgress = useSettings((s) => s.setMiniPlayerProgress);
  const miniPlayerButtons = useSettings((s) => s.miniPlayerButtons);
  const setMiniPlayerButtons = useSettings((s) => s.setMiniPlayerButtons);
  const setBlurMiniPlayer = useSettings((s) => s.setBlurMiniPlayer);
  const setMiniPlayerColorBackground = useSettings((s) => s.setMiniPlayerColorBackground);
  const showArtistCard = useSettings((s) => s.showArtistCard);
  const setShowArtistCard = useSettings((s) => s.setShowArtistCard);
  const coverTapAction = useSettings((s) => s.coverTapAction);
  const coverDoubleTapAction = useSettings((s) => s.coverDoubleTapAction);
  const setCoverDoubleTapAction = useSettings((s) => s.setCoverDoubleTapAction);
  const setCoverTapAction = useSettings((s) => s.setCoverTapAction);
  const marqueeTitles = useSettings((s) => s.marqueeTitles);
  const setMarqueeTitles = useSettings((s) => s.setMarqueeTitles);
  const seekButtonsSec = useSettings((s) => s.seekButtonsSec);
  const setSeekButtonsSec = useSettings((s) => s.setSeekButtonsSec);
  const previousButtonMode = useSettings((s) => s.previousButtonMode);
  const setPreviousButtonMode = useSettings((s) => s.setPreviousButtonMode);
  const keepPausedOnSkip = useSettings((s) => s.keepPausedOnSkip);
  const setKeepPausedOnSkip = useSettings((s) => s.setKeepPausedOnSkip);

  /**
   * The preview heads the page, and most of what it shows is set further
   * down, where it has scrolled away. Past it, a small copy stays in a band
   * at the top, so a switch still shows what it does. Not over the rows: the
   * switches are at their right edge and a corner would cover them. The band
   * steps aside while the mini player's section is up, which has its own
   * preview right there, and a tap on it goes back to the big one.
   */
  const toTop = useRef<(() => void) | null>(null);
  const previewBottom = useRef(0);
  const mini = useRef({ top: 0, bottom: 0 });
  const viewH = useRef(0);
  const [pinned, setPinned] = useState(false);
  const onScroll = (y: number) => {
    const inMini = y + viewH.current / 2 > mini.current.top && y < mini.current.bottom;
    const show = previewBottom.current > 0 && y > previewBottom.current - 12 && !inMini;
    setPinned((was) => (was === show ? was : show));
  };

  return (
    <SettingsPage title={t('Player')}>
      <SettingsScroll
        toTopRef={toTop}
        scrollEventThrottle={32}
        onLayout={(e) => {
          viewH.current = e.nativeEvent.layout.height;
        }}
        onScroll={(e) => onScroll(e.nativeEvent.contentOffset.y)}
      >
        {/* What the switches below change, drawn as they set it: a switch
            shows what it does the moment it is turned (see `PlayerPreview`). */}
        <View
          style={[styles.preview, { marginTop: 0 }]}
          onLayout={(e) => {
            previewBottom.current = e.nativeEvent.layout.y + e.nativeEvent.layout.height;
          }}
        >
          <PlayerScreenPreview />
        </View>

        {/* How the screen looks, all in one card: the full-bleed cover first,
            since it replaces the background chosen under it. */}
        <Text style={settingsStyles.sectionTitle}>{t('Background')}</Text>
        <SettingsGroup>
          <SwitchList options={[
            {
              label: t('Full-bleed artwork'),
              description: t('Static covers in portrait. Replaces the background below; animated covers are set further down.'),
              value: playerFullBleed,
              onChange: setPlayerFullBleed,
            },
          ]} />
          <SelectList<ScreenBackground>
            label={t('Player background')}
            options={[
              { value: 'none', label: t('Plain') },
              { value: 'color', label: t('Cover color') },
              { value: 'cover', label: t('Blurred cover') },
            ]}
            value={playerBackground}
            onChange={setPlayerBackground}
          />
          <SwitchList
            options={[
              {
                label: t('Fit cover art'),
                description: t('Shows the whole cover even when it is not square.'),
                value: fitCoverArt,
                onChange: setFitCoverArt,
              },
            ]}
          />
        </SettingsGroup>

        <Text style={settingsStyles.sectionTitle}>{t('Elements')}</Text>
        <SwitchList
          options={[
            {
              label: t('Show album & year'),
              value: showAlbumInfo,
              onChange: setShowAlbumInfo,
            },
            {
              label: t('Show quality label'),
              value: showAudioQuality,
              onChange: setShowAudioQuality,
            },
            ...(canRate
              ? [
                  {
                    label: t('Show rating'),
                    value: showRating,
                    onChange: setShowRating,
                  },
                ]
              : []),
            {
              label: t('Scroll long titles'),
              value: marqueeTitles,
              onChange: setMarqueeTitles,
            },
            // The biography comes from the server, and the local profile has
            // none to come: the row goes rather than staying dead.
            ...(local
              ? []
              : [
                  {
                    label: t('Show artist card'),
                    value: showArtistCard,
                    onChange: setShowArtistCard,
                  },
                ]),
          ]}
        />

        <Text style={settingsStyles.sectionTitle}>{t('Buttons')}</Text>
        <SettingsGroup>
          <SettingRow
            label={t('Bottom row')}
            chevron
            onPress={() => router.push('/settings/player-buttons')}
          />
          <SwitchList
            options={[
              {
                label: t('Swap favorite and menu'),
                value: swapPlayerButtons,
                onChange: setSwapPlayerButtons,
              },
            ]}
          />
          <SelectList
            label={t('Skip buttons')}
            options={[
              { value: 0, label: t('No') },
              { value: 5, label: '5 s' },
              { value: 10, label: '10 s' },
              { value: 30, label: '30 s' },
            ]}
            value={seekButtonsSec}
            onChange={setSeekButtonsSec}
          />
          {/* With the skip buttons rather than with the queue: it is about what
              ⏭ and ⏮ do, and about the swipe across the cover, which is the same
              thing with a finger. */}
          <SwitchList
            options={[
              {
                label: t('Keep paused when skipping'),
                value: keepPausedOnSkip,
                onChange: setKeepPausedOnSkip,
              },
            ]}
          />
          <SelectList<PreviousButtonMode>
            label={t('Previous button')}
            options={[
              { value: 'restart', label: t('Restart, then previous track') },
              { value: 'always', label: t('Always previous track') },
            ]}
            value={previousButtonMode}
            onChange={setPreviousButtonMode}
          />
        </SettingsGroup>

        <Text style={settingsStyles.sectionTitle}>{t('Cover art')}</Text>
        <SettingsGroup>
          <SelectList<CoverTapAction>
            label={t('On cover tap')}
            options={coverTapOptions(t)}
            value={coverTapAction}
            onChange={setCoverTapAction}
          />
          <SelectList<CoverDoubleTapAction>
            label={t('On cover double tap')}
            options={coverTapOptions(t)}
            value={coverDoubleTapAction}
            onChange={setCoverDoubleTapAction}
          />
        </SettingsGroup>

        <View
          onLayout={(e) => {
            const { y, height } = e.nativeEvent.layout;
            mini.current = { top: y, bottom: y + height };
          }}
        >
          <Text style={settingsStyles.sectionTitle}>{t('Mini player')}</Text>
          <View style={styles.preview}>
            <MiniPlayerPreview />
          </View>
          <SettingsGroup>
            <SwitchList
              options={[
                {
                  label: t('Colored mini player'),
                  value: miniPlayerColorBackground,
                  onChange: setMiniPlayerColorBackground,
                },
                // Android draws the blur from Android 12 on (see `BarBlur`).
                ...(canBlurBars
                  ? [
                      {
                        label: t('Mini player blur'),
                        value: blurMiniPlayer,
                        onChange: setBlurMiniPlayer,
                      },
                    ]
                  : []),
                {
                  label: t('Pill-shaped mini player'),
                  value: miniPlayerPills,
                  onChange: setMiniPlayerPills,
                },
                {
                  label: t('Show progress bar'),
                  value: miniPlayerProgress,
                  onChange: setMiniPlayerProgress,
                },
              ]}
            />
            <SelectList<MiniPlayerButtons>
              label={t('Buttons next to play')}
              options={[
                { value: 'favorite', label: t('Favorite') },
                { value: 'next', label: t('Next') },
                { value: 'previousNext', label: t('Previous and next') },
                { value: 'none', label: t('None') },
              ]}
              value={miniPlayerButtons}
              onChange={setMiniPlayerButtons}
            />
          </SettingsGroup>
        </View>

        {/* Their own section, the source first: what decides whether there is
            a clip at all comes before where it is shown (#263). */}
        <Text style={settingsStyles.sectionTitle}>{t('Animated covers')}</Text>
        <SettingsGroup>
          {/* The one switch for all of it. Off, the rest is hidden and kept: the
              server's address is not something to type again. */}
          <SwitchList
            options={[
              {
                label: t('Show animated covers'),
                value: animatedCovers,
                onChange: setAnimatedCovers,
              },
              ...(animatedCovers
                ? [
                    {
                      label: t('No animated covers on mobile data'),
                      value: motionArtworkWifiOnly,
                      onChange: setMotionArtworkWifiOnly,
                    },
                  ]
                : []),
            ]}
          />
          {animatedCovers ? (
          <>
          <TextRow
            label={t('Animated covers server')}
            value={animatedArtworkEndpoint}
            placeholder="https://artwork.example.com"
            maxLength={200}
            keyboardType="url"
            autoCapitalize="none"
            // Stored raw: trimming trailing slashes here would eat the `//`
            // of `https://` while typing. The fetch normalizes before asking.
            onChange={setAnimatedArtworkEndpoint}
          />
          {/* Where, not whether: it also places a GIF or WebP cover from the
              server, with no endpoint at all. */}
          <SelectList<AnimatedArtworkMode>
            label={t('Where animated covers play')}
            options={[
              { value: 'cover', label: t('In the cover') },
              { value: 'background', label: t('As the background') },
              { value: 'fullBleed', label: t('Full bleed') },
            ]}
            value={animatedArtworkMode}
            onChange={setAnimatedArtworkMode}
          />
          {/* iOS only: there the lock screen has a clip of its own, so the one
              in the app can go while that one stays. On Android an empty
              server is the same thing. */}
          {Platform.OS === 'ios' && animatedArtworkEndpoint ? (
            <>
              <SwitchList
                options={[
                  {
                    label: t('Clips in the app too'),
                    description: t('Plays the clip inside the app, not only on the lock screen.'),
                    value: animatedCoverVideo,
                    onChange: setAnimatedCoverVideo,
                  },
                ]}
              />
              <SelectList<number>
                label={t('Animated cover frame rate')}
                options={[
                  { value: 30, label: t('30 fps') },
                  { value: 60, label: t('60 fps') },
                ]}
                value={animatedArtworkFps}
                onChange={setAnimatedArtworkFps}
              />
            </>
          ) : null}
          </>
          ) : null}
        </SettingsGroup>

        <Text style={settingsStyles.sectionTitle}>{t('Queue')}</Text>
        <SwitchList
          options={[
            {
              label: t('Show previous tracks'),
              value: showPlayedInQueue,
              onChange: setShowPlayedInQueue,
            },
          ]}
        />

        {/* Its own screen: eight settings about one view. */}
        <SettingRow label={t('Lyrics')} chevron onPress={() => router.push('/settings/lyrics')} />
      </SettingsScroll>
      {pinned ? (
        <Animated.View entering={FadeIn.duration(150)} exiting={FadeOut.duration(150)} style={styles.band}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('Back to the preview')}
            onPress={() => toTop.current?.()}
          >
            <PlayerScreenPreview scale={0.42} />
          </Pressable>
        </Animated.View>
      ) : null}
    </SettingsPage>
  );
}

const styles = themed((colors) => ({
  preview: { marginTop: spacing.sm, marginBottom: spacing.md },
  band: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    alignItems: 'center',
    paddingVertical: spacing.sm,
    backgroundColor: colors.background,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
}));
