/**
 * Settings: the profile card at the top (see `ProfileCard`), then the
 * categories in three headed groups. Restoring every setting is in About.
 */
import Icon from '@/components/Icon';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Keyboard, Pressable, StyleSheet, Text, View } from 'react-native';

import { BackChevron } from '@/components/BackChevron';
import { SettingsScroll, SettingsSafeArea, settingsStyles } from '@/components/SettingsUI';
import { SearchBox } from '@/components/SearchBox';
import { useT } from '@/i18n';
import { carAutoAvailable } from '@/lib/carAuto';
import { haptic } from '@/lib/haptics';
import { searchSettings } from '@/lib/settingsSearch';
import { useAuthStore } from '@/store/auth';
import { prefetchPreviewSong } from '@/components/PlayerPreview';
import { ProfileCard } from '@/components/ProfileCard';
import { WrappedSettingsRow } from '@/components/WrappedCard';
import { LANGUAGE_NAMES, useSettings } from '@/store/settings';
import { colors, fontSize, radius, spacing, themed, useTheme } from '@/theme';
import { motion } from '@/theme/motion';

type Group = 'listening' | 'look' | 'app';
const GROUPS: { key: Group; title: string }[] = [
  { key: 'listening', title: 'Listening' },
  { key: 'look', title: 'Look' },
  { key: 'app', title: 'App' },
];

/** The search box and the gap under it. */
const SEARCH_H = 44 + spacing.md;

/** `asTab`: shown as the Settings tab (see `(tabs)/options`). */
export default function SettingsScreen({ asTab = false }: { asTab?: boolean }) {
  // Repaints on a change of appearance or accent: a stack keeps this screen
  // mounted while you are on another one, out of reach of anything else.
  useTheme();
  const router = useRouter();
  const t = useT();
  const auth = useAuthStore((s) => s.auth);
  useSettings((s) => s.appFont); // re-render when font changes
  const offline = useAuthStore((s) => s.offline);
  // The Customize screens open from here: their preview's song is drawn now,
  // so they open on it.
  useEffect(() => {
    prefetchPreviewSong();
  }, [auth, offline]);


  // Offline, the categories are the same categories: each screen greys out what
  // needs a server rather than taking it away, so nothing here has to disappear
  // either (#114). "Library" is the exception, since server-offline leaves it
  // with nothing but scanning, and "Local music" is what a local profile gets
  // in its place.
  const language = useSettings((s) => s.language);
  const sections: {
    key: string;
    title: string;
    /** What is inside, so a name alone does not have to say it. */
    hint: string;
    icon: keyof typeof Icon.glyphMap;
    /** The heading it sits under. */
    group: Group;
    disabled?: boolean;
  }[] = [
    {
      key: 'playback',
      group: 'listening' as const,
      title: 'Quality & playback',
      hint:
        offline && !auth
          ? t('Crossfade, volume, equalizer')
          : t('Streaming, equalizer, autoplay'),
      icon: 'musical-notes-outline' as const,
    },
    {
      key: 'player',
      group: 'listening' as const,
      title: 'Player',
      hint: t('Background, mini player, cover, buttons, lyrics'),
      icon: 'play-circle-outline' as const,
    },
    // Downloads: in server-offline it reduces to used space and delete (no
    // server means no downloading, but freeing space is still useful). In the
    // local profile (no account) there are NO server downloads, so it's skipped.
    ...(offline && !auth
      ? []
      : [
          {
            key: 'downloads',
            group: 'listening' as const,
            // Named for both halves of what is in there: what gets downloaded,
            // and what the app does when there is no connection. The switch
            // that turns the mode on by itself lived here with no sign of it
            // from the outside (#89).
            title: 'Downloads & offline',
            hint: t('Download quality, song cache, storage used'),
            icon: 'download-outline' as const,
          },
        ]),
    // Library: online is the server's; in local profile, the device's music.
    // Server-offline it is greyed out and says nothing else: what is inside
    // (scanning, choosing libraries) is the server's, and what could be done
    // from here without one is already in "Downloads & offline" above. The row
    // dims like any other disabled control, arrow included, which is a thing
    // people already know how to read.
    // A server's library and addresses are the profile's: they open from the
    // card. The local profile has no card page, so its music stays here.
    ...(offline && !auth
      ? [
          {
            key: 'library',
            group: 'listening' as const,
            title: 'Local music',
            hint: t('Music folders, scan'),
            icon: 'phone-portrait-outline' as const,
          },
        ]
      : []),
    // Where what you play is told to someone else.
    {
      key: 'services',
      group: 'listening' as const,
      title: 'Connected services',
      hint: t('Scrobbling, Discord'),
      icon: 'share-social-outline' as const,
    },
    // Theme and font are chips of Appearance, beside an album page.
    {
      key: 'personalization',
      group: 'look' as const,
      title: 'Appearance',
      hint: t('Theme, font, lists, album pages, gestures'),
      icon: 'color-palette-outline' as const,
    },
    {
      key: 'home-navigation',
      group: 'look' as const,
      title: 'Home & tabs',
      hint: t('Home, navigation bar, Explore, Your library'),
      icon: 'grid-outline' as const,
    },
    ...(carAutoAvailable
      ? [
          {
            key: 'car',
            group: 'look' as const,
            title: 'Android Auto',
            hint: t('The tabs and Home shown in the car'),
            icon: 'car-outline' as const,
          },
        ]
      : []),
    // How the app behaves as an app, whatever is playing.
    {
      key: 'general',
      group: 'app' as const,
      title: 'General',
      hint: t('Opening screen, vibration, screen, battery'),
      icon: 'phone-portrait-outline' as const,
    },
    // Its own row, named in the language it is set to: not something about
    // how the app looks, and what somebody who cannot read the screen looks
    // for by its globe.
    {
      key: 'language',
      group: 'app' as const,
      title: 'Language',
      hint: LANGUAGE_NAMES[language],
      icon: 'globe-outline' as const,
    },
    {
      key: 'about',
      group: 'app' as const,
      title: 'About::app',
      hint: t('Version, help, updates, settings backup'),
      icon: 'information-circle-outline' as const,
    },
  ];

  const [query, setQuery] = useState('');
  // Only what this profile's index leads to.
  const roots = [
    ...sections.map((s) => s.key),
    ...(auth ? ['profile', 'network', ...(offline ? [] : ['library'])] : []),
  ].join(',');
  const hits = useMemo(
    () => searchSettings(query, t, new Set(roots.split(','))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [query, roots, language],
  );
  const searching = query.trim().length > 0;

  // The box stays out of sight until a pull down at the top, as in a playlist.
  const searchH = useRef(new Animated.Value(0)).current;
  const shown = useRef(false);
  function showSearch(show: boolean) {
    if (shown.current === show) return;
    shown.current = show;
    if (show) haptic('light');
    else Keyboard.dismiss();
    Animated.timing(searchH, {
      toValue: show ? SEARCH_H : 0,
      duration: motion.duration.fade,
      useNativeDriver: false,
    }).start();
  }

  return (
    <SettingsSafeArea>
      {/* No title bar: the profile card heads the page. Opened from another
          screen, the way back stays; the name is still read out. */}
      <Text accessibilityRole="header" style={styles.hiddenTitle}>
        {t('Settings')}
      </Text>
      <View style={styles.backRow}>
        <BackChevron
          size={28}
          // As a tab it may be the one the app opened on, with nothing behind.
          onPress={() => (router.canGoBack() ? router.back() : router.navigate('/'))}
        />
      </View>
      {/* The same centred pane every other settings screen gets from
          `SettingsPage`; this one draws its own header, so it says it here. */}
      <View style={settingsStyles.pane}>
      <SettingsScroll
        keyboardShouldPersistTaps="handled"
        tab={asTab ? 'options' : undefined}
        onPullDown={() => showSearch(true)}
        // Scrolling away folds it again, unless it is holding a search.
        onScroll={(e) => {
          if (!searching && e.nativeEvent.contentOffset.y > 30) showSearch(false);
        }}
      >
        <Animated.View style={{ height: searchH, overflow: 'hidden' }}>
          <SearchBox placeholder={t('Search settings')} value={query} onChangeText={setQuery} />
        </Animated.View>

        {searching ? (
          hits.length > 0 ? (
            hits.map((h) => (
              <Pressable
                key={h.key}
                accessibilityRole="button"
                style={({ pressed }) => [styles.sectionRow, pressed && { opacity: 0.6 }]}
                onPress={() =>
                  router.push({ pathname: `/settings/${h.screen}`, params: { focus: h.label } })
                }
              >
                <View style={styles.flex}>
                  <Text style={styles.sectionRowTitle}>{h.label}</Text>
                  {h.where ? (
                    <Text style={settingsStyles.rowDescription} numberOfLines={1}>
                      {h.where}
                    </Text>
                  ) : null}
                </View>
                <Icon name="chevron-forward" size={20} color={colors.textMuted} />
              </Pressable>
            ))
          ) : (
            <Text style={styles.noHits}>{t('No results')}</Text>
          )
        ) : (
          <>
        <ProfileCard />
        <WrappedSettingsRow />

        {GROUPS.map((g) => {
          const rows = sections.filter((s) => s.group === g.key);
          if (rows.length === 0) return null;
          return (
            <View key={g.key}>
              <Text style={settingsStyles.sectionTitle}>{t(g.title)}</Text>
              <View style={settingsStyles.cardBox}>
                {rows.map((s, i) => (
                  <View key={s.key}>
                    {i > 0 ? <View style={styles.divider} /> : null}
                    <Pressable
                      accessibilityRole="button"
                      accessibilityState={{ disabled: !!s.disabled }}
                      disabled={s.disabled}
                      style={({ pressed }) => [
                        styles.sectionRow,
                        styles.groupRow,
                        s.disabled && { opacity: 0.5 },
                        pressed && !s.disabled && { backgroundColor: colors.cardHighlight },
                      ]}
                      onPress={() => router.push(`/settings/${s.key}`)}
                    >
                      <View style={styles.iconTile}>
                        <Icon name={s.icon} size={20} color={colors.text} />
                      </View>
                      <View style={styles.flex}>
                        <Text style={styles.sectionRowTitle}>{t(s.title)}</Text>
                        <Text style={settingsStyles.rowDescription} numberOfLines={1}>
                          {s.hint}
                        </Text>
                      </View>
                      <Icon name="chevron-forward" size={20} color={colors.textMuted} />
                    </Pressable>
                  </View>
                ))}
              </View>
            </View>
          );
        })}
          </>
        )}
      </SettingsScroll>
      </View>
    </SettingsSafeArea>
  );
}

const styles = themed((colors) => ({
  // Read out, not drawn: zero-sized and see-through, off the layout.
  hiddenTitle: { position: 'absolute', width: 1, height: 1, opacity: 0 },
  // As tall as the other screens' top bar, so the arrow does not move between them.
  backRow: { paddingHorizontal: spacing.lg, paddingVertical: spacing.md, alignItems: 'flex-start' },
  noHits: { color: colors.textMuted, fontSize: fontSize.sm, textAlign: 'center', marginTop: spacing.xl },
  flex: { flex: 1 },
  sectionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
  },
  sectionRowTitle: { color: colors.text, fontSize: fontSize.md, fontWeight: '500' },
  groupRow: { paddingHorizontal: spacing.lg },
  // Inside a group the row pads itself, so the search hits keep their own look.
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.highlight, marginLeft: spacing.lg + 36 + spacing.md },
  iconTile: {
    width: 36,
    height: 36,
    borderRadius: radius.md,
    backgroundColor: colors.cardHighlight,
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
