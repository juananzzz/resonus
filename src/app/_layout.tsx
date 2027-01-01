/**
 * Root layout: global providers and session control. Routes are protected
 * depending on whether a session is active, using expo-router's Stack.Protected.
 */
import { QueryClientProvider } from '@tanstack/react-query';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import * as Font from 'expo-font';
import { Stack } from 'expo-router';
import { NavigationBar } from 'expo-navigation-bar';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Platform, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { Freeze } from 'react-freeze';

import { AppStartupTab } from '@/components/AppStartupTab';
import { ArtistPickerSheet } from '@/components/ArtistPickerSheet';
import { RadioMenuSheet } from '@/components/RadioMenuSheet';
import { Backdrop } from '@/components/Backdrop';
import { BarBlurTarget } from '@/components/BarBlur';
import { BatteryWarning } from '@/components/BatteryWarning';
import { CarAutoSync } from '@/components/CarAutoSync';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { FrameMeter } from '@/components/FrameMeter';
import { JamSheet } from '@/components/jam/JamSheet';
import { GlobalMiniPlayer } from '@/components/GlobalMiniPlayer';
import { GlobalTabBar } from '@/components/GlobalTabBar';
import { ArtistMenuSheet } from '@/components/ArtistMenuSheet';
import { MediaMenuSheet } from '@/components/MediaMenuSheet';
import { PlaylistFolderSheets } from '@/components/PlaylistFolderSheets';
import { PodcastMenuSheet } from '@/components/PodcastMenuSheet';
import { GlobalPlaylistPicker } from '@/components/PlaylistPickerSheet';
import { GlobalShareSheet } from '@/components/ShareSheet';
import { SongInfoSheet } from '@/components/SongInfoSheet';
import { SongMenuSheet } from '@/components/SongMenuSheet';
import { Toast } from '@/components/Toast';
import { UpdatedNotice, UpdatePrompt } from '@/components/UpdatePrompt';
import { SELF_UPDATES } from '@/lib/distribution';
import { installAppFont, setAppFont } from '@/lib/appFont';
import { initAppLocale } from '@/lib/appLocale';
import { startDiscordPresence } from '@/lib/discordPresence';
import { initHomeWidget } from '@/lib/homeWidget';
import { loadCustomFont } from '@/lib/customFont';
import { removeLegacyRadioCovers } from '@/lib/legacyRadioCovers';
import { systemAccentAvailable } from '@/lib/materialYou';
import { loadPastEvents, startPerfLog } from '@/lib/perfLog';
import { queryClient } from '@/lib/query';
import { primaryUrl } from '@/lib/serverUrls';
import { useLocalAutoRefresh } from '@/hooks/useLocalAutoRefresh';
import { usePodcastAutoRefresh } from '@/hooks/usePodcastAutoRefresh';
import { useAuthStore } from '@/store/auth';
import { useAutoDownloads } from '@/store/autoDownloads';
import { checkAutoUrlNow, initAutoUrl } from '@/store/autoUrl';
import { anyDownloads, settleMovedAlbums, useDownloads } from '@/store/downloads';
import { useEqualizer } from '@/store/equalizer';
import { useLastPlayed } from '@/store/lastPlayed';
import { useRecentPlaylists } from '@/store/recentPlaylists';
import { useLibraries } from '@/store/libraries';
import { useLibraryMirror } from '@/store/libraryMirror';
import { initNetworkType } from '@/store/networkType';
import { useOfflineQueue } from '@/store/offlineQueue';
import { usePins } from '@/store/pins';
import { usePlaylistFolders } from '@/store/playlistFolders';
import { usePlayCounts } from '@/store/playCounts';
import { checkBackgroundDeath, initRemoteIntegration, usePlayerStore } from '@/store/player';
import { usePlayHistory } from '@/store/playHistory';
import { useRecentSearches } from '@/store/recentSearches';
import { useSavedQueues } from '@/store/savedQueues';
import { APP_FONT_FAMILY, useSettings } from '@/store/settings';
import { useSongCache } from '@/store/songCache';
import { useSortPrefs } from '@/store/sortPrefs';
import { colors, themeMode, useTheme } from '@/theme';

// Patches Text/TextInput once, before the first render.
installAppFont();

/** Screens that are a picture or a colour of their own, with no backdrop. */
const OWN_GROUND = new Set(['player', 'queue', 'lyrics', 'share-card', 'wrapped', 'login', 'shortcut']);

/** How long the offline copy of the library waits before being read, when the
 *  app has a server and nothing is going to ask for it yet. */
const MIRROR_DELAY_MS = 15_000;

/** Queue and lyrics are whole screens. On iOS `modal` is a sheet that stops
 *  short of the top, so there they need the full-screen one. */
const FULL_MODAL = {
  presentation: Platform.OS === 'ios' ? 'fullScreenModal' : 'modal',
  animation: Platform.OS === 'ios' ? 'fade' : 'fade_from_bottom',
} as const;

/* The detail screens take the ordinary push, like every other screen here.
 * They were `fullScreenModal` for a while: iOS presents a full screen modal
 * over everything the app draws, and `GlobalTabBar` and `GlobalMiniPlayer`
 * live beside the Stack rather than inside it, so on those screens the bar
 * and the mini player went missing while they stayed on every other one.
 * A push is full screen too - it just stays under the two of them.
 *
 * A push out of the player or one of the menus would still land in a sheet
 * on iOS; those pushes replace the modal instead - see `pushOrReplace`.
 */

/*
 * There is no `dangerouslySingular` on any route here, and there is not going
 * to be. It asks the router for one screen per name, and the router delivers by
 * taking the existing route out of the middle of the stack and pushing it again
 * on the end with the same key. react-native-screens does not survive that
 * reorder: the Screen on top comes back with no content in it at all, no
 * `ScreenContentWrapper`, nothing to touch, while JS carries on running.
 *
 * It froze the app twice from two different directions. First on ordinary
 * screens (#148): album → its artist → an album of that artist → its artist
 * again → back → back, and the last frame sits there answering nothing. Taking
 * it off those left it on the three modals, on the argument that the mini
 * player is the only thing that opens the player and is hidden while the player
 * is up, so the player could never be opened from above itself.
 *
 * That was wrong, and it froze the app again. The mini player is hidden while
 * the player is the TOP route, not while it is anywhere in the stack, and the
 * player pushes the artist and the album screens without closing itself. So:
 * player → artist → an album, and the mini player is back with a player still
 * buried underneath; tapping it pushes a route that is already down there, and
 * the reorder happens. Worse than #148, because a transparent modal with
 * nothing in it is invisible: the screen behind shows through, everything looks
 * normal and nothing answers. Kill-the-app frozen.
 *
 * The duplicate screens it was there to prevent are handled by `pushOnce`,
 * which debounces the tap and never touches the stack.
 */

/**
 * Whether the app is out of sight. While it is, React does not render what is
 * on screen at all: on Android nothing is drawn in the background, so every
 * change rendered there waited in line, and coming back after a long while
 * replayed the whole line, the player walking through every song played
 * since, frozen until it reached the one playing (the same thing #192 did for
 * the position, here for everything). Frozen, the screen is rendered once on
 * the way back, with what is true then.
 */
function useAway(): boolean {
  const [away, setAway] = useState(false);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => {
      // Not 'inactive': that is a call or the notification shade over the app,
      // which is still on screen.
      if (st === 'background') setAway(true);
      else if (st === 'active') setAway(false);
    });
    return () => sub.remove();
  }, []);
  return away;
}

export default function RootLayout() {
  // The selected font is applied on every render (and after hydrating settings):
  // so everything that gets repainted picks up the current family.
  const appFont = useSettings((s) => s.appFont);
  const customFontFamily = useSettings((s) => s.customFontFamily);
  const customFontUri = useSettings((s) => s.customFontUri);
  // The custom family that has actually finished loading. Keyed by name, not a
  // flag: settings hydrate after the first render, and a flag already set by
  // then would apply a family that isn't loaded yet.
  const [loadedCustom, setLoadedCustom] = useState<string | null>(null);
  useLocalAutoRefresh();
  usePodcastAutoRefresh();

  useEffect(() => {
    if (appFont !== 'custom' || !customFontFamily || !customFontUri) return;
    let cancelled = false;
    void loadCustomFont(customFontFamily, customFontUri).then((ok) => {
      if (!cancelled && ok) setLoadedCustom(customFontFamily);
    });
    return () => { cancelled = true; };
  }, [appFont, customFontFamily, customFontUri]);

  // Apply the font to the JSX runtime patch. A custom font that isn't loaded
  // (yet, or at all) leaves the system font.
  if (appFont === 'custom') {
    setAppFont(
      customFontFamily && (loadedCustom === customFontFamily || Font.isLoaded(customFontFamily))
        ? customFontFamily
        : undefined,
    );
  } else {
    setAppFont(APP_FONT_FAMILY[appFont]);
  }
  // The appearance. Everything mounted beside the Stack below (mini player, tab
  // bar, sheets, toast) repaints from here; the screens inside subscribe on
  // their own, because a stack keeps them mounted and out of this render.
  const palette = useTheme();
  // The window behind everything the app draws. It shows through for an instant
  // between screens and under an overscroll, and left at the launch colour it
  // was a dark flash in the middle of the light theme.
  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(palette.background);
  }, [palette.background]);

  const auth = useAuthStore((s) => s.auth);
  const offline = useAuthStore((s) => s.offline);
  const offlineSource = useAuthStore((s) => s.offlineSource);
  // The saved settings too, the first time: drawn before them, Home showed the
  // factory layout for a moment and then jumped to the saved one (its
  // buttons, the tabs, the quick grid each popping in).
  const authHydrating = useAuthStore((s) => s.hydrating);
  const settingsLoaded = useSettings((s) => s.loadedOnce);
  const hydrating = authHydrating || !settingsLoaded;
  const hydrate = useAuthStore((s) => s.hydrate);
  // With downloads, the local profile works without having chosen a music source.
  const hasDownloads = useDownloads(anyDownloads);
  const downloadsHydrated = useDownloads((s) => s.hydrated);
  const ready = !!auth || (offline && (!!offlineSource || hasDownloads));
  // Active profile identified to reload recent searches when switching.
  // Depends on the profile's own name, not the active URL: when switching
  // networks that URL changes but we stay on the same profile, so it must not
  // reinitialize.
  const activeProfile = auth
    ? `${primaryUrl(auth)}|${auth.username}`
    : offline
      ? 'offline'
      : '';

/**
   * Once, when the app starts, and only what belongs to the phone rather than
   * to whoever is signed in: the equaliser, the network watcher, the remote
   * control, the measuring.
   *
   * All of it used to sit with the per-profile work below, in one effect keyed
   * on the profile, so switching server ran the whole opening of the app again
   * — on a large library, a second and a half of rehydrating downloads. What
   * does belong to a profile stayed there, and had to: read before the session
   * is restored, a profile's settings come back as factory defaults.
   */
  useEffect(() => {
    // Before anything else, so the first seconds count too.
    startPerfLog();
    // What the last session wrote going away, for the report to carry.
    void loadPastEvents();
    // Was the last session killed while away (background kill, not a close)?
    // Answered into the diagnostics, where the shared report picks it up.
    checkBackgroundDeath();
    void removeLegacyRadioCovers();
    // Equalizer: reads device capabilities and applies saved settings. Not the
    // profile's: it belongs to the phone and its output.
    void useEqualizer.getState().hydrate();
    initNetworkType();
    // Server URL switching on network change (profiles with multiple URLs).
    initAutoUrl();
    initRemoteIntegration();
    // The widget, the Quick Settings tile and the launcher shortcuts.
    initHomeWidget();
    // The language in Android's per-app language setting, both ways.
    initAppLocale();
  }, []);

  /** The profile the per-profile reads below were last made for. */
  const loadedFor = useRef<string | null>(null);

  /**
   * And this much again whenever the profile changes, because it is the
   * profile's: its downloads, its mirror, its libraries, its server.
   */
  useEffect(() => {
    // Everything below is the profile's, and read under its own key: the
    // settings, what you searched, what you played, what you pinned. Read
    // before the session is restored they come back as factory defaults, which
    // is what happened when they were moved up to the effect above.
    const authReady = hydrate();
    void authReady.then(() => {
      // Once per profile. At every start this effect runs twice: first with
      // no profile yet, and again when restoring the session above fills it
      // in, which changes `activeProfile`. Both land here with the same,
      // restored profile, and the second used to read it all again: the
      // downloads twice, the settings, the libraries, the mirror (it showed up
      // as two reads of the downloads in every report).
      const now = useAuthStore.getState();
      const key = now.auth
        ? `${primaryUrl(now.auth)}|${now.auth.username}`
        : now.offline
          ? 'offline'
          : '';
      if (key === loadedFor.current) return;
      loadedFor.current = key;
      useSettings.getState().hydrate();
      useRecentSearches.getState().hydrate();
      usePlayCounts.getState().hydrate();
      usePlayHistory.getState().hydrate();
      useSortPrefs.getState().hydrate();
      void useLastPlayed.getState().hydrate();
      void useRecentPlaylists.getState().hydrate();
      void usePins.getState().hydrate();
      void usePlaylistFolders.getState().hydrate();
      void useAutoDownloads.getState().hydrate();
      // The queues that were listened to: Home draws its shelf from these, so
      // they are read with the rest of what belongs to the profile.
      void useSavedQueues.getState().hydrate();
      // After the session is restored, never before: the downloads store reads
      // the account's own catalog, and with no account yet it falls back to
      // reading every one of them, which is both slow and wrong (#50).
      // The song cache first: offline, what the restored queue can play is read
      // from both, and the queue waits on the downloads alone.
      const downloadsReady = (async () => {
        await useSongCache.getState().hydrate();
        await useDownloads.getState().hydrate();
        // On a change of profile these may have been built with the other's.
        if (useAuthStore.getState().offline) {
          void queryClient.invalidateQueries({ queryKey: ['playlists'] });
          void queryClient.invalidateQueries({ queryKey: ['starred'] });
        }
      })();
      // Mirror + outbox for offline. Offline it is the library, so it is opened
      // right away: a query could otherwise resolve before it is readable and
      // stay empty until manually reloaded. Online nothing reads it, only writes
      // to it, so it waits.
      //
      // The wait was written for the mirror that was one JSON file, where opening
      // it meant parsing tens of MB on the JS thread in the middle of the cold
      // start, which is where the app was left showing placeholders (#50). It has
      // been SQLite since 0.6.0 and opening it is cheap, but the first open after
      // upgrading still migrates whatever JSON is on disk, and that one is as
      // expensive as it ever was (see `migrateFromJson`).
      const startMirror = () =>
        Promise.all([
          useLibraryMirror.getState().load(),
          useOfflineQueue.getState().load(),
        ]).then(() => {
          if (useAuthStore.getState().offline) {
            void queryClient.invalidateQueries({ queryKey: ['playlists'] });
            void queryClient.invalidateQueries({ queryKey: ['starred'] });
          }
        });
      const mirrorReady = useAuthStore.getState().offline
        ? startMirror()
        : new Promise<void>((resolve) => setTimeout(() => resolve(startMirror()), MIRROR_DELAY_MS));
      // Clearing out a mirror grown before there was a rule for what belongs in
      // it. After the downloads, never before: an album whose songs are on disk
      // is worth keeping, and until they're hydrated it doesn't look like it.
      void Promise.all([downloadsReady, mirrorReady]).then(async () => {
        await settleMovedAlbums().catch(() => {});
        await useLibraryMirror.getState().prune(useDownloads.getState());
      });
      // The server may be a different one, so where it answers is asked again.
      checkAutoUrlNow();
      // Libraries: hydrates the saved filter and refreshes the server list.
      void useLibraries
        .getState()
        .hydrate()
        .then(() => {
          const current = useAuthStore.getState().auth;
          if (current) void useLibraries.getState().load(current);
        });
    });
  }, [hydrate, activeProfile]);

  // On entering a profile (server or local), resumes the saved queue
  // (without playing): first the device copy, then the server copy if not.
  // Never before the downloads are in memory: a server profile is ready as
  // soon as the session is restored, which is earlier, and offline a queue
  // loaded against an empty map looks like nothing in it was downloaded.
  useEffect(() => {
    if (ready && downloadsHydrated) void usePlayerStore.getState().restoreQueue();
  }, [ready, downloadsHydrated, activeProfile]);

  // Keep screen awake (setting). The native flag only acts with the app in
  // the foreground, so it doesn't waste extra battery in the background.
  const away = useAway();

  // The wallpaper's accent can only have changed while somebody was away
  // choosing a new wallpaper, so it is read again on the way back.
  const systemAccent = useSettings((s) => s.systemAccent);
  useEffect(() => {
    if (!systemAccentAvailable || !systemAccent) return;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') useSettings.getState().refreshSystemAccent();
    });
    return () => sub.remove();
  }, [systemAccent]);

  const keepScreenAwake = useSettings((s) => s.keepScreenAwake);
  useEffect(() => {
    if (!keepScreenAwake) return;
    void activateKeepAwakeAsync('setting');
    return () => {
      void deactivateKeepAwake('setting');
    };
  }, [keepScreenAwake]);

  const discordPresence = useSettings((s) => s.discordPresence);
  // Changing any of these restarts it, so what the profile shows follows the
  // switch at once rather than waiting for the next song to happen.
  const discordShowPaused = useSettings((s) => s.discordShowPaused);
  const discordStatusDisplay = useSettings((s) => s.discordStatusDisplay);
  const discordCardTitle = useSettings((s) => s.discordCardTitle);
  const discordShowPodcasts = useSettings((s) => s.discordShowPodcasts);
  const discordDelaySec = useSettings((s) => s.discordDelaySec);
  const discordShowCover = useSettings((s) => s.discordShowCover);
  useEffect(
    () => (discordPresence ? startDiscordPresence() : undefined),
    [
      discordPresence,
      discordShowPaused,
      discordStatusDisplay,
      discordCardTitle,
      discordShowPodcasts,
      discordDelaySec,
      discordShowCover,
    ],
  );

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: colors.background }}>
      <QueryClientProvider client={queryClient}>
        {/* The clock and the battery at the top, and the gesture pill or the
            buttons at the bottom, are painted by the system over our
            background: dark on the light theme, light on the dark one. */}
        <StatusBar style={themeMode() === 'light' ? 'dark' : 'light'} />
        <NavigationBar style={themeMode() === 'light' ? 'dark' : 'light'} />
        {hydrating ? (
          <View
            style={{
              flex: 1,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: colors.background,
            }}
          >
            <ActivityIndicator color={colors.accent} size="large" />
          </View>
        ) : (
          <ErrorBoundary>
          <View style={{ flex: 1 }}>
            <Freeze freeze={away}>
            <BarBlurTarget>
            <Stack
              screenLayout={({ children, route }) =>
                OWN_GROUND.has(route.name) ? (
                  <>{children}</>
                ) : (
                  <View style={{ flex: 1 }}>
                    <Backdrop />
                    {children}
                  </View>
                )
              }
              screenOptions={{
                headerShown: false,
                // The platform's own push: on Android 14+ the system
                // transition, a short slide in from the right with a fade, so
                // going in and coming back look different. It was 'fade',
                // which looks the same both ways.
                animation: 'default',
                // A screen you have navigated away from stops re-rendering
                // until you come back. It stays mounted either way, which is
                // the point of a stack, but without this every screen still
                // behind you kept answering to every change in every store:
                // the position of the song playing, a download's progress, a
                // favourite. Ten screens deep that is ten renders nobody sees,
                // between the tap and the screen that was asked for, which is
                // why the lag grew the more you browsed.
                freezeOnBlur: true,
                contentStyle: { backgroundColor: colors.background },
              }}
            >
              {/* Every screen that needs a session: one left out stays, empty,
                  after signing out, and the login never shows. */}
              <Stack.Protected guard={ready}>
                <Stack.Screen name="(tabs)" />
                <Stack.Screen name="album/[id]" />
                <Stack.Screen name="playlist/[id]" />
                <Stack.Screen name="playlist-folder/[id]" />
                <Stack.Screen name="artist/[id]" />
                <Stack.Screen name="artist/discography/[id]" />
                <Stack.Screen name="artist/songs/[id]" />
                <Stack.Screen name="browse/albums" />
                <Stack.Screen name="browse/artists" />
                <Stack.Screen name="browse/folder/[id]" />
                <Stack.Screen name="genres" />
                <Stack.Screen name="genre/[name]" />
                <Stack.Screen name="radio" />
                <Stack.Screen name="favorites" />
                <Stack.Screen name="favorites-add" />
                <Stack.Screen name="history" />
                <Stack.Screen name="wrapped" />
                <Stack.Screen name="settings/index" />
                <Stack.Screen name="settings/downloads" />
                <Stack.Screen name="settings/cache" />
                <Stack.Screen name="settings/active-downloads" />
                <Stack.Screen name="settings/library" />
                <Stack.Screen name="settings/playback" />
                <Stack.Screen name="settings/player" />
                <Stack.Screen name="settings/language" />
                <Stack.Screen name="settings/personalization" />
                <Stack.Screen name="settings/home-navigation" />
                <Stack.Screen name="settings/equalizer" />
                <Stack.Screen name="settings/scrobbling" />
                <Stack.Screen name="settings/about" />
                <Stack.Screen name="settings/general" />
                <Stack.Screen name="settings/profile" />
                <Stack.Screen name="settings/password" />
                <Stack.Screen name="settings/network" />
                <Stack.Screen name="settings/services" />
                <Stack.Screen name="settings/lyrics-providers" />
                <Stack.Screen name="settings/car" />
                <Stack.Screen name="settings/diagnostics" />
                <Stack.Screen name="browse/songs" />
                <Stack.Screen name="artist-radio/[id]" />
                <Stack.Screen name="podcasts" />
                <Stack.Screen name="podcast/[id]" />
                <Stack.Screen name="animated-artwork-url" />
              </Stack.Protected>
              <Stack.Protected guard={offline && !offlineSource && !hasDownloads}>
                <Stack.Screen name="offline" />
              </Stack.Protected>
              <Stack.Protected guard={!auth && !offline}>
                <Stack.Screen name="login" />
              </Stack.Protected>
              {/* Modals shared by server and offline (require active song).
                  Open from the bottom but with the short variant
                  (fade_from_bottom): native slide_from_bottom takes ~350 ms
                  fixed and opening the player felt slow. */}
              {/* containedTransparentModal (not plain modal nor transparentModal)
                  so the screen behind stays composited within the same stack
                  container and shows through while dragging the player down to
                  dismiss (Spotify-style reveal). On Android a plain
                  transparentModal is a separate window and only black shows
                  behind. The custom drag lives in player.tsx and translates the
                  opaque surface over it. */}
              <Stack.Screen
                name="player"
                options={({ route }) => ({
                  presentation: 'containedTransparentModal',
                  // Pulled up out of the mini player it has no animation of its
                  // own: the finger is what brings it up (see `playerReveal`).
                  animation: (route.params as { reveal?: string } | undefined)?.reveal
                    ? 'none'
                    : 'fade_from_bottom',
                  // Override the global opaque contentStyle: without this the
                  // modal container itself is painted with colors.background and
                  // dragging the player only exposes that dark surface, never the
                  // screen behind.
                  contentStyle: { backgroundColor: 'transparent' },
                })}
              />
              <Stack.Screen
                name="queue"
                options={FULL_MODAL}
              />
              <Stack.Screen
                name="lyrics"
                options={FULL_MODAL}
              />
              <Stack.Screen
                name="share-card"
                options={FULL_MODAL}
              />
            </Stack>
            </BarBlurTarget>
            {auth || offline ? <AppStartupTab /> : null}
            <FrameMeter />
            {/* Bar first, mini player second: the bar's gradient fill reaches
                up past its own edge to the middle of that card, and drawing
                the card after it keeps the card on top of the fill instead of
                under it. Neither overlaps the other's hit area, so the order
                only decides who paints over whom. */}
            {auth || offline ? <GlobalTabBar /> : null}
            {auth || offline ? <GlobalMiniPlayer /> : null}
            {auth || offline ? <SongMenuSheet /> : null}
            {auth || offline ? <SongInfoSheet /> : null}
            {auth || offline ? <ArtistPickerSheet /> : null}
            {auth || offline ? <RadioMenuSheet /> : null}
            {auth || offline ? <MediaMenuSheet /> : null}
            {auth || offline ? <PlaylistFolderSheets /> : null}
            {auth || offline ? <ArtistMenuSheet /> : null}
            {/* Not behind the profile guard: a show has no server, so its menu
                opens with no account and offline too, like the Library's shelf. */}
            <PodcastMenuSheet />
            {auth || offline ? <GlobalPlaylistPicker /> : null}
            {auth || offline ? <GlobalShareSheet /> : null}
            {auth ? <JamSheet /> : null}
            </Freeze>
            {/* Outside the freeze: it is what keeps the car up to date, and
                the car is used with the app in the background. */}
            {auth || offline ? <CarAutoSync /> : null}
            {auth || offline ? <BatteryWarning /> : null}
            {/* Not behind the profile guard on a whim: the check reaches
                GitHub, not the music server, and somebody stuck on the login
                screen because a two-release-old bug is exactly who needs it. */}
            {SELF_UPDATES ? <UpdatePrompt /> : null}
            <UpdatedNotice />
            <Toast />
          </View>
          </ErrorBoundary>
        )}
      </QueryClientProvider>
    </GestureHandlerRootView>
  );
}
