/** Spotify-style Home: quick access tiles + album carousels. */
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useReducer, useRef, useState } from 'react';
import { RefreshControl, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { getAlbumList } from '@/api/data';
import { Blocks } from '@/components/Blocks';
import {
  HomeChips,
  HomeHeaderButton,
  HomeShelf,
  QuickGrid,
  ScanningPanel,
  styles,
} from '@/components/HomeShelves';
import { JamCards } from '@/components/jam/JamCard';
import { PlayingElsewhereCard } from '@/components/PlayingElsewhereCard';
import { Message } from '@/components/Message';
import { OfflineIndicator } from '@/components/OfflineIndicator';
import { WrappedCard } from '@/components/WrappedCard';
import { useScreenBottomPadding } from '@/hooks/useScreenBottomPadding';
import { useScrollTopOnReselect } from '@/hooks/useScrollTopOnReselect';
import { useT } from '@/i18n';
import { greetingHours } from '@/i18n/languages';
import { timeGreeting } from '@/lib/greeting';
import { bump } from '@/lib/perfLog';
import { useAuthStore } from '@/store/auth';
import { checkAutoUrlNow } from '@/store/autoUrl';
import { useScanProgress } from '@/store/scanProgress';
import { useSettings } from '@/store/settings';
import { colors, useTheme, look } from '@/theme';

export default function HomeScreen() {
  // Repaints on a change of appearance or accent: a stack keeps this screen
  // mounted while you are on another one, out of reach of anything else.
  useTheme();
  // Counted, to answer whether a tab you have visited keeps working
  // afterwards: they stay mounted once opened, and freezing them is
  // supposed to stop them rendering while they are not on screen. If this
  // climbs while you are somewhere else, it does not.
  bump('render · home');
  const scrollRef = useRef<ScrollView>(null);
  useScrollTopOnReselect('index', scrollRef);
  const auth = useAuthStore((s) => s.auth);
  const offline = useAuthStore((s) => s.offline);
  const bottomPad = useScreenBottomPadding();
  const scanning = useScanProgress((s) => s.phase !== 'idle');
  const queryClient = useQueryClient();
  const t = useT();
  const [refreshing, setRefreshing] = useState(false);
  // Increments on each pull-to-refresh to force that the random rows (artists
  // and Discover) bring a new selection even if the library hasn't changed.
  const [reshuffleKey, setReshuffleKey] = useState(0);
  const ownButtons = useSettings((s) => s.homeButtons);
  // A theme with tabs of its own and no Settings among them: the way there, and
  // to taking the theme off, is always up here, whatever the settings say.
  const tabs = look().layout.tabs;
  const homeButtons =
    tabs.length > 0 && !tabs.some((x) => x.to === 'options') && !ownButtons.some((b) => b.key === 'settings' && b.enabled)
      ? [...ownButtons.filter((b) => b.key !== 'settings'), { key: 'settings' as const, enabled: true }]
      : ownButtons;
  const showQuickGrid = useSettings((s) => s.showQuickGrid);
  const showPlayingElsewhere = useSettings((s) => s.showPlayingElsewhere);
  const showGreeting = useSettings((s) => s.showGreeting);
  const customGreeting = useSettings((s) => s.customGreeting);
  const language = useSettings((s) => s.language);
  const homeSections = useSettings((s) => s.homeSections);
  const { home, hide } = look().layout;
  useSettings((s) => s.appFont); // re-render when font changes
  // Four slots, and when each one starts comes from the language rather than
  // from here: at 6pm English is in the evening and Spanish is still in the
  // afternoon, so a single set of hours was right in one language and wrong in
  // the others (it used to be the Spanish one for everybody). Spanish and
  // Catalan say the same thing for the last two ("Buenas noches" / "Bona nit"),
  // which is why splitting them costs those two nothing.
  const [morning, afternoon, evening] = greetingHours(language);
  const [slotTick, nextSlot] = useReducer((n: number) => n + 1, 0);
  const byHour = timeGreeting(t, language);
  // Custom takes priority; leaving it blank falls back to the time-based one,
  // so clearing it is the way to undo (no need for a "reset" button).
  const greeting = customGreeting.trim() || byHour;

  // The hour is only read while rendering, so a Home left open kept saying good
  // morning into the afternoon. One timer, armed for the next slot and re-armed
  // on each tick (a timeout that fires a moment early lands on the same hour,
  // and this re-arms it rather than getting stuck there).
  useEffect(() => {
    if (!showGreeting || customGreeting.trim()) return;
    const now = new Date();
    const cuts = [0, morning, afternoon, evening].sort((a, b) => a - b);
    const next = cuts.find((h) => h > now.getHours());
    const at = new Date(now);
    at.setMinutes(0, 0, 0);
    if (next == null) {
      at.setDate(at.getDate() + 1);
      at.setHours(cuts[0]);
    } else {
      at.setHours(next);
    }
    const id = setTimeout(nextSlot, Math.max(1000, at.getTime() - now.getTime()));
    return () => clearTimeout(id);
  }, [slotTick, morning, afternoon, evening, showGreeting, customGreeting]);

  // Detects if the server is unreachable (shares cache with the "newest" section).
  // Online only: locally there is no server and the key is also used by QuickGrid.
  const { isError: serverUnreachable } = useQuery({
    queryKey: ['albumList', 'newest'],
    queryFn: () => getAlbumList('newest'),
    enabled: !!auth && !offline,
  });

  // Server unreachable with network up (not only when network drops):
  // triggers a probe. If it truly doesn't reach and there are downloads,
  // the engine falls to offline only (see store/autoUrl.ts).
  useEffect(() => {
    if (serverUnreachable) checkAutoUrlNow();
  }, [serverUnreachable]);

  async function onRefresh() {
    setRefreshing(true);
    await queryClient.invalidateQueries();
    setReshuffleKey((k) => k + 1);
    setRefreshing(false);
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={[styles.content, { paddingBottom: bottomPad }]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={colors.accent}
          />
        }
      >
        {/* Scrolls away with the rest: pinned, it only took room. */}
        <View style={styles.topHeader}>
          <View style={styles.header}>
            {/* `flexShrink` and `numberOfLines`: the greeting is customizable,
                and although the setting caps it at GREETING_MAX, those characters
                measure differently depending on the chosen font. Shrinking and
                trimming, no text can push the buttons off-screen. */}
            <View style={styles.headerLeft}>
              {/* Nothing beside the greeting in the local profile. There used to
                  be a phone in the accent colour here, and it was the one thing
                  on the screen saying which profile you were in. That is the
                  trouble with it: the local profile is not a state you are
                  waiting to come out of, it is where somebody has chosen to be,
                  and a permanent badge for it is decoration. Offline is a
                  different matter and still says so, on the right. */}
              {/* The screen's name when there is no greeting, where Explore and
                  Your library have theirs. */}
              <Text style={styles.greeting} numberOfLines={1}>
                {hide.includes('homeTitle') ? '' : showGreeting ? greeting : t('Home')}
              </Text>
            </View>
            <View style={styles.headerRight}>
              {/* Before the buttons, and dimmer than them, so it reads as a state
                  and not as something to press. */}
              <OfflineIndicator />
              {/* In the order the user put them in, and only the ones left on
                  (Settings › Appearance › Home buttons). */}
              {homeButtons.map(({ key, enabled }) =>
                enabled ? <HomeHeaderButton key={key} which={key} /> : null,
              )}
            </View>
          </View>

          {offline && scanning ? <ScanningPanel /> : null}
        </View>
        {/* First, above the chips: what was playing on the computer is the
            thing to pick up on opening the app, when there is one. */}
        {hide.includes('homeCards') ? null : (
          <>
            <JamCards />
            {showPlayingElsewhere ? <PlayingElsewhereCard /> : null}
            <WrappedCard />
          </>
        )}
        {home.length > 0 ? null : <HomeChips offline={offline} />}
        {!offline && serverUnreachable ? (
          <Message
            text={t("Couldn't reach the server. Check your connection.")}
            onRetry={onRefresh}
          />
        ) : home.length > 0 ? (
          // Laid out by the theme that is on, instead of by the settings.
          <Blocks blocks={home} reshuffleKey={reshuffleKey} />
        ) : (
          <>
            {showQuickGrid ? <QuickGrid /> : null}

            {/* Toggleable and reorderable rows (Settings → Personalization →
                Home sections). «Recently played» doesn't exist offline. */}
            {homeSections.map((s) =>
              s.enabled ? <HomeShelf key={s.key} name={s.key} reshuffleKey={reshuffleKey} /> : null,
            )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

