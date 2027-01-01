/**
 * The Player's settings, one component per part of the player, shared by the
 * two screens that show them: the list (Settings › Player) and Customize,
 * which puts each part under a chip beside a live preview.
 *
 * One copy of each row, so the two screens cannot drift apart: a setting
 * added here is on both, with the same words, order and notes, and the search
 * in Settings finds it through the list (see `scripts/settings-index.mjs`,
 * which reads a `…Sections` file as part of the screen that imports it).
 *
 * The bottom row's own rows (arrangement, the device's name, the draggable
 * list) are in `PlayerButtonsSections`: they belong to the Bottom row screen
 * in the search, not to this one.
 */
import type { AnimatedArtworkMode } from '@/lib/artworkLayout';
import { useRouter } from 'expo-router';
import { Platform } from 'react-native';

import { canBlurBars } from '@/components/BarBlur';
import { SelectList, SettingRow, SettingsGroup, SwitchList, TextRow } from '@/components/SettingsUI';
import { useLocalProfile } from '@/hooks/useLocalProfile';
import { useT } from '@/i18n';
import { useAuthStore } from '@/store/auth';
import {
  type CardBackground,
  type CoverDoubleTapAction,
  type CoverTapAction,
  LYRICS_PROVIDER_NAMES,
  type LyricsAlign,
  type LyricsSize,
  type LyricsSource,
  type LyricsWeight,
  type CoverStyle,
  type MiniPlayerButtons,
  type PreviousButtonMode,
  type ScreenBackground,
  type SeekBarStyle,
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

/** How the screen looks, the full-bleed cover first: it replaces the background under it. */
export function BackgroundSettings() {
  const t = useT();
  const playerFullBleed = useSettings((s) => s.playerFullBleed);
  const setPlayerFullBleed = useSettings((s) => s.setPlayerFullBleed);
  const playerBackground = useSettings((s) => s.playerBackground);
  const setPlayerBackground = useSettings((s) => s.setPlayerBackground);
  const fitCoverArt = useSettings((s) => s.fitCoverArt);
  const setFitCoverArt = useSettings((s) => s.setFitCoverArt);
  return (
    <SettingsGroup>
      <SwitchList
        options={[
          { label: t('Full-bleed artwork'), value: playerFullBleed, onChange: setPlayerFullBleed },
        ]}
      />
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
  );
}

/** What the screen shows besides the cover and the controls. */
export function ElementsSettings() {
  const t = useT();
  // Rating is a Subsonic thing: needs a server account and doesn't apply to
  // Jellyfin. It does work offline (queued in the outbox and uploaded on
  // reconnect), so its toggle is also shown offline, same as in the player.
  const canRate = useAuthStore((s) => !!s.auth && s.auth.serverType !== 'jellyfin');
  const local = useLocalProfile();
  const s = {
    seekBarStyle: useSettings((st) => st.seekBarStyle),
    setSeekBarStyle: useSettings((st) => st.setSeekBarStyle),
    showAlbumInfo: useSettings((st) => st.showAlbumInfo),
    setShowAlbumInfo: useSettings((st) => st.setShowAlbumInfo),
    showAudioQuality: useSettings((st) => st.showAudioQuality),
    setShowAudioQuality: useSettings((st) => st.setShowAudioQuality),
    showRating: useSettings((st) => st.showRating),
    setShowRating: useSettings((st) => st.setShowRating),
    marqueeTitles: useSettings((st) => st.marqueeTitles),
    setMarqueeTitles: useSettings((st) => st.setMarqueeTitles),
    showArtistCard: useSettings((st) => st.showArtistCard),
    setShowArtistCard: useSettings((st) => st.setShowArtistCard),
  };
  return (
    <SettingsGroup>
      <SelectList<SeekBarStyle>
        label={t('Progress bar')}
        options={[
          { value: 'normal', label: t('Normal') },
          { value: 'thin', label: t('Thin') },
          { value: 'thick', label: t('Thick') },
          { value: 'wavy', label: t('Wavy') },
          { value: 'dots', label: t('Dots') },
          { value: 'gap', label: t('With a gap') },
          { value: 'segments', label: t('Segments') },
          { value: 'inside', label: t('Times inside') },
        ]}
        value={s.seekBarStyle}
        onChange={s.setSeekBarStyle}
      />
      <SwitchList
        options={[
          { label: t('Show album & year'), value: s.showAlbumInfo, onChange: s.setShowAlbumInfo },
          { label: t('Show quality label'), value: s.showAudioQuality, onChange: s.setShowAudioQuality },
          ...(canRate ? [{ label: t('Show rating'), value: s.showRating, onChange: s.setShowRating }] : []),
          { label: t('Scroll long titles'), value: s.marqueeTitles, onChange: s.setMarqueeTitles },
          // The biography comes from the server, and the local profile has
          // none to come: the row goes rather than staying dead.
          ...(local
            ? []
            : [{ label: t('Show artist card'), value: s.showArtistCard, onChange: s.setShowArtistCard }]),
        ]}
      />
    </SettingsGroup>
  );
}

/** The controls: the heart and the menu, the skip buttons, and what ⏭ and ⏮ do. */
export function ButtonsSettings() {
  const t = useT();
  const swapPlayerButtons = useSettings((s) => s.swapPlayerButtons);
  const setSwapPlayerButtons = useSettings((s) => s.setSwapPlayerButtons);
  const seekButtonsSec = useSettings((s) => s.seekButtonsSec);
  const setSeekButtonsSec = useSettings((s) => s.setSeekButtonsSec);
  const keepPausedOnSkip = useSettings((s) => s.keepPausedOnSkip);
  const setKeepPausedOnSkip = useSettings((s) => s.setKeepPausedOnSkip);
  const previousButtonMode = useSettings((s) => s.previousButtonMode);
  const setPreviousButtonMode = useSettings((s) => s.setPreviousButtonMode);
  return (
    <SettingsGroup>
      <SwitchList
        options={[{ label: t('Swap favorite and menu'), value: swapPlayerButtons, onChange: setSwapPlayerButtons }]}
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
        options={[{ label: t('Keep paused when skipping'), value: keepPausedOnSkip, onChange: setKeepPausedOnSkip }]}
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
  );
}

/** What the cover is drawn as, and what a tap and a double tap on it do. */
export function CoverGestureSettings() {
  const t = useT();
  const coverStyle = useSettings((s) => s.coverStyle);
  const setCoverStyle = useSettings((s) => s.setCoverStyle);
  const coverStyleMotion = useSettings((s) => s.coverStyleMotion);
  const setCoverStyleMotion = useSettings((s) => s.setCoverStyleMotion);
  const fullBleed = useSettings((s) => s.playerFullBleed);
  const coverTapAction = useSettings((s) => s.coverTapAction);
  const setCoverTapAction = useSettings((s) => s.setCoverTapAction);
  const coverDoubleTapAction = useSettings((s) => s.coverDoubleTapAction);
  const setCoverDoubleTapAction = useSettings((s) => s.setCoverDoubleTapAction);
  return (
    <SettingsGroup>
      <SelectList<CoverStyle>
        label={t('Cover style')}
        description={fullBleed ? t('Not used while full-bleed artwork is on.') : undefined}
        options={[
          { value: 'normal', label: t('Normal') },
          { value: 'vinyl', label: t('Vinyl') },
          { value: 'cd', label: t('CD') },
          { value: 'case', label: t('CD case') },
          { value: 'cassette', label: t('Cassette') },
        ]}
        value={coverStyle}
        onChange={setCoverStyle}
      />
      <SwitchList
        options={[
          {
            label: t('Animate cover style'),
            value: coverStyleMotion,
            onChange: setCoverStyleMotion,
            // The other two have nothing that moves.
            disabled: fullBleed || coverStyle === 'normal' || coverStyle === 'case',
          },
        ]}
      />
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
  );
}

export function MiniPlayerSettings() {
  const t = useT();
  const miniPlayerColorBackground = useSettings((s) => s.miniPlayerColorBackground);
  const setMiniPlayerColorBackground = useSettings((s) => s.setMiniPlayerColorBackground);
  const blurMiniPlayer = useSettings((s) => s.blurMiniPlayer);
  const setBlurMiniPlayer = useSettings((s) => s.setBlurMiniPlayer);
  const miniPlayerPills = useSettings((s) => s.miniPlayerPills);
  const setMiniPlayerPills = useSettings((s) => s.setMiniPlayerPills);
  const miniPlayerProgress = useSettings((s) => s.miniPlayerProgress);
  const setMiniPlayerProgress = useSettings((s) => s.setMiniPlayerProgress);
  const miniPlayerButtons = useSettings((s) => s.miniPlayerButtons);
  const setMiniPlayerButtons = useSettings((s) => s.setMiniPlayerButtons);
  return (
    <SettingsGroup>
      <SwitchList
        options={[
          { label: t('Colored mini player'), value: miniPlayerColorBackground, onChange: setMiniPlayerColorBackground },
          // Android draws the blur from Android 12 on (see `BarBlur`).
          ...(canBlurBars
            ? [{ label: t('Mini player blur'), value: blurMiniPlayer, onChange: setBlurMiniPlayer }]
            : []),
          { label: t('Pill-shaped mini player'), value: miniPlayerPills, onChange: setMiniPlayerPills },
          { label: t('Show progress bar'), value: miniPlayerProgress, onChange: setMiniPlayerProgress },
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
  );
}

/**
 * Animated covers, the source first: what decides whether there is a clip at
 * all comes before where it is shown (#263).
 */
export function AnimatedCoverSettings() {
  const t = useT();
  const animatedCovers = useSettings((s) => s.animatedCovers);
  const setAnimatedCovers = useSettings((s) => s.setAnimatedCovers);
  const motionArtworkWifiOnly = useSettings((s) => s.motionArtworkWifiOnly);
  const setMotionArtworkWifiOnly = useSettings((s) => s.setMotionArtworkWifiOnly);
  const animatedArtworkEndpoint = useSettings((s) => s.animatedArtworkEndpoint);
  const setAnimatedArtworkEndpoint = useSettings((s) => s.setAnimatedArtworkEndpoint);
  const animatedArtworkMode = useSettings((s) => s.animatedArtworkMode);
  const setAnimatedArtworkMode = useSettings((s) => s.setAnimatedArtworkMode);
  const animatedCoverVideo = useSettings((s) => s.animatedCoverVideo);
  const setAnimatedCoverVideo = useSettings((s) => s.setAnimatedCoverVideo);
  const animatedArtworkFps = useSettings((s) => s.animatedArtworkFps);
  const setAnimatedArtworkFps = useSettings((s) => s.setAnimatedArtworkFps);
  return (
    <SettingsGroup>
      {/* The one switch for all of it. Off, the rest is hidden and kept: the
          server's address is not something to type again. */}
      <SwitchList
        options={[
          { label: t('Show animated covers'), value: animatedCovers, onChange: setAnimatedCovers },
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
  );
}

export function QueueSettings() {
  const t = useT();
  const showPlayedInQueue = useSettings((s) => s.showPlayedInQueue);
  const setShowPlayedInQueue = useSettings((s) => s.setShowPlayedInQueue);
  return (
    <SettingsGroup>
      <SwitchList
        options={[{ label: t('Show previous tracks'), value: showPlayedInQueue, onChange: setShowPlayedInQueue }]}
      />
    </SettingsGroup>
  );
}

/**
 * Lyrics: where they come from and how they look. They had a screen of their
 * own behind a row; they are part of the player, so they are listed with it.
 * Only the providers keep a screen, being a list to order.
 */
export function LyricsSettings() {
  const t = useT();
  const router = useRouter();
  const lyricsSource = useSettings((s) => s.lyricsSource);
  const setLyricsSource = useSettings((s) => s.setLyricsSource);
  const lyricsProviders = useSettings((s) => s.lyricsProviders);
  const lyricsSize = useSettings((s) => s.lyricsSize);
  const setLyricsSize = useSettings((s) => s.setLyricsSize);
  const lyricsWeight = useSettings((s) => s.lyricsWeight);
  const setLyricsWeight = useSettings((s) => s.setLyricsWeight);
  const lyricsAlign = useSettings((s) => s.lyricsAlign);
  const setLyricsAlign = useSettings((s) => s.setLyricsAlign);
  const blurInactiveLyrics = useSettings((s) => s.blurInactiveLyrics);
  const setBlurInactiveLyrics = useSettings((s) => s.setBlurInactiveLyrics);
  const lyricsBackground = useSettings((s) => s.lyricsBackground);
  const setLyricsBackground = useSettings((s) => s.setLyricsBackground);
  const lyricsCardBackground = useSettings((s) => s.lyricsCardBackground);
  const setLyricsCardBackground = useSettings((s) => s.setLyricsCardBackground);
  const showLyricsCard = useSettings((s) => s.showLyricsCard);
  const setShowLyricsCard = useSettings((s) => s.setShowLyricsCard);
  return (
    <SettingsGroup>
      <SelectList<LyricsSource>
        label={t('Lyrics source')}
        options={[
          { value: 'local', label: t('Prefer local lyrics') },
          { value: 'online', label: t('Prefer online search') },
          { value: 'off', label: t('Disable online search') },
        ]}
        value={lyricsSource}
        onChange={setLyricsSource}
      />
      {/* Hidden with the search off, when there is nobody to ask. */}
      {lyricsSource !== 'off' ? (
        <SettingRow
          label={t('Providers')}
          right={
            lyricsProviders
              .filter((p) => p.enabled)
              .map((p) => LYRICS_PROVIDER_NAMES[p.key])
              .join(', ') || t('None')
          }
          chevron
          onPress={() => router.push('/settings/lyrics-providers')}
        />
      ) : null}
      <SelectList<LyricsSize>
        label={t('Lyrics size')}
        options={[
          { value: 'small', label: t('Small') },
          { value: 'normal', label: t('Normal') },
          { value: 'large', label: t('Large') },
        ]}
        value={lyricsSize}
        onChange={setLyricsSize}
      />
      <SelectList<LyricsWeight>
        label={t('Lyrics weight')}
        options={[
          { value: '300', label: t('Light font weight') },
          { value: '400', label: t('Regular font weight') },
          { value: '500', label: t('Medium font weight') },
          { value: '600', label: t('Semi-bold font weight') },
          { value: '700', label: t('Bold font weight') },
        ]}
        value={lyricsWeight}
        onChange={setLyricsWeight}
      />
      <SelectList<LyricsAlign>
        label={t('Lyrics alignment')}
        options={[
          { value: 'left', label: t('Left') },
          { value: 'center', label: t('Centered') },
        ]}
        value={lyricsAlign}
        onChange={setLyricsAlign}
      />
      <SwitchList
        options={[
          ...(Platform.OS === 'android'
            ? [{ label: t('Blur inactive lyrics'), value: blurInactiveLyrics, onChange: setBlurInactiveLyrics }]
            : []),
          { label: t('Show lyrics card'), value: showLyricsCard, onChange: setShowLyricsCard },
        ]}
      />
      {showLyricsCard ? (
        <SelectList<CardBackground>
          label={t('Lyrics card background')}
          options={[
            { value: 'none', label: t('Plain') },
            { value: 'color', label: t('Cover color') },
          ]}
          value={lyricsCardBackground}
          onChange={setLyricsCardBackground}
        />
      ) : null}
      <SelectList<ScreenBackground>
        label={t('Lyrics background')}
        options={[
          { value: 'none', label: t('Plain') },
          { value: 'color', label: t('Cover color') },
          { value: 'cover', label: t('Blurred cover') },
        ]}
        value={lyricsBackground}
        onChange={setLyricsBackground}
      />
    </SettingsGroup>
  );
}
