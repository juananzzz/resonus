/**
 * Home, Explore and Your library as Settings › Home & tabs draws them: at the
 * phone's own size and scaled to the room (`Scaled`), from the same settings
 * the real screens read, with the navigation bar under them. Its parts answer
 * a tap with the chip that changes them (`Zone`).
 *
 * The covers are real ones from the library, drawn at random on each visit,
 * so the page looks like the listener's own Home and not a template.
 */
import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { createContext, useContext } from 'react';
import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, Text, View } from 'react-native';

import { getStarred } from '@/api/data';
import { FavoritesArt } from '@/components/FavoritesArt';
import Icon from '@/components/Icon';
import { FRAMELESS } from '@/components/PreviewZoom';
import {
  EXPLORE_LABEL,
  HOME_BUTTON_LABEL,
  HOME_CHIP_LABEL,
  HOME_SECTION_LABEL,
  LIBRARY_CHIP_LABEL,
} from '@/components/HomeTabsSettingsSections';
import {
  Flash,
  PHONE_H,
  PHONE_W,
  PreviewCover,
  type PreviewAlbum,
  usePreviewAlbums,
  usePreviewSong,
  Scaled,
  useChangedRegion,
  Zone,
  type ZoneProps,
} from '@/components/PlayerPreview';
import { songsLabel, useT } from '@/i18n';
import { timeGreeting } from '@/lib/greeting';
import { TABS } from '@/lib/tabOrigin';
import { useAuthStore } from '@/store/auth';
import { useSettings } from '@/store/settings';
import { colors, fontSize, PILL_RADIUS, radius, spacing, themed, useTheme } from '@/theme';

/** The parts a tap can pick. */
export type HomeTabsZone = 'top' | 'chips' | 'grid' | 'sections' | 'bar' | 'explore' | 'library';
/** Which screen is drawn above the bar. */
export type HomeTabsPage = 'home' | 'explore' | 'library';

/** Albums from the library, a new handful each time the screen is opened. */
const AlbumsContext = createContext<PreviewAlbum[]>([]);

/** The `n`th of them, going round. */
function useAlbumAt(n: number): PreviewAlbum | undefined {
  const albums = useContext(AlbumsContext);
  return albums.length ? albums[n % albums.length] : undefined;
}

/** An album's artist, under its name in a list. */
function Artist({ n }: { n: number }) {
  return (
    <Text style={styles.rowArtist} numberOfLines={1}>
      {useAlbumAt(n)?.artist ?? ''}
    </Text>
  );
}

/** An album's name, where the page draws one. */
function Name({ n, style }: { n: number; style: object }) {
  const album = useAlbumAt(n);
  return (
    <Text style={style} numberOfLines={1}>
      {album?.name ?? ''}
    </Text>
  );
}

/** A cover from the library; `n` picks which, so a row of them is not one picture repeated. */
function Art({ size, round = radius.sm, n = 0 }: { size: number; round?: number; n?: number }) {
  const uri = useAlbumAt(n)?.cover;
  return uri ? (
    <Image source={{ uri }} style={{ width: size, height: size, borderRadius: round }} contentFit="cover" />
  ) : (
    <View style={{ width: size, height: size, borderRadius: round, backgroundColor: colors.surfaceHighlight }} />
  );
}

/** The bar at the bottom, as the settings draw it. */
function NavBar({ active, zones }: { active: string; zones: ZoneProps<HomeTabsZone> }) {
  const t = useT();
  const tabs = useSettings((s) => s.bottomTabs).filter((tb) => tb.enabled);
  const names = useSettings((s) => s.showTabLabels) && tabs.length <= 5;
  const pills = useSettings((s) => s.navbarPills);
  const style = useSettings((s) => s.navBarStyle);
  const blur = useSettings((s) => s.blurBars);
  const fill =
    style === 'gradient'
      ? null
      : { backgroundColor: blur ? colors.surface + 'B3' : pills ? colors.surfaceHighlight : colors.surface };
  return (
    <Zone id="bar" zones={zones} style={[styles.nav, pills && styles.navPill, fill]}>
      {style === 'gradient' ? (
        <LinearGradient
          colors={[colors.background + '00', colors.background]}
          locations={[0, 0.6]}
          style={StyleSheet.absoluteFill}
        />
      ) : null}
      {tabs.map((tb) => {
        const on = tb.key === active;
        const def = TABS.find((x) => x.segment === tb.key);
        const label = def?.label ?? tb.key;
        return (
          <View key={tb.key} style={styles.tab}>
            <Icon
              name={on ? (def?.icon ?? 'home') : (`${def?.icon ?? 'home'}-outline` as keyof typeof Icon.glyphMap)}
              size={24}
              color={on ? colors.text : colors.textSecondary}
            />
            {names ? (
              <Text style={[styles.tabName, on && { color: colors.text }]} numberOfLines={1}>
                {t(label)}
              </Text>
            ) : null}
          </View>
        );
      })}
    </Zone>
  );
}

/** The mini player over the bar: it is on every tab, and the bar is measured from it. */
function Mini() {
  const { title, artist, cover } = usePreviewSong();
  return (
    <View style={styles.mini}>
      <PreviewCover uri={cover} size={40} round={radius.sm} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={styles.miniTitle} numberOfLines={1}>
          {title}
        </Text>
        <Text style={styles.miniArtist} numberOfLines={1}>
          {artist}
        </Text>
      </View>
      <Icon name="play" size={22} color={colors.text} />
    </View>
  );
}

function HomePage({ zones }: { zones: ZoneProps<HomeTabsZone> }) {
  const t = useT();
  const offline = useAuthStore((s) => s.offline);
  const st = useSettings();
  const greeting = st.customGreeting.trim() || timeGreeting(t, st.language);
  const buttons = st.homeButtons.filter((b) => b.enabled);
  const chips = st.homeChips.filter((c) => c.enabled);
  const sections = st.homeSections
    .filter((s) => s.enabled && (s.key !== 'radios' || st.radiosEnabled) && !(offline && s.key === 'discover'))
    .slice(0, 4);
  const { region, nonce } = useChangedRegion({
    top: `${st.showGreeting}|${st.customGreeting}|${JSON.stringify(st.homeButtons)}`,
    chips: `${JSON.stringify(st.homeChips)}|${st.homeChipIcons}`,
    grid: `${st.showQuickGrid}|${st.quickGridSize}`,
    sections: `${JSON.stringify(st.homeSections)}|${st.radiosEnabled}|${st.radioCount}`,
  });
  return (
    <>
      {/* Three parts, a chip each: the greeting and buttons, the chips, the grid. */}
      <View style={styles.top}>
        <Zone id="top" zones={zones} style={styles.headerRow}>
          <Flash on={region === 'top'} nonce={nonce} />
          <Text style={styles.greeting} numberOfLines={1}>
            {st.showGreeting ? greeting : ''}
          </Text>
          <View style={styles.buttons}>
            {buttons.map((b) => (
              <Icon key={b.key} name={HOME_BUTTON_LABEL[b.key].icon} size={24} color={colors.text} />
            ))}
          </View>
        </Zone>
        {/* Kept when empty, so its chip still has a place to come up close to,
            without the gap an empty row would add. */}
        <Zone id="chips" zones={zones} style={chips.length > 0 ? styles.chips : styles.emptyPart}>
          <Flash on={region === 'chips'} nonce={nonce} />
          {chips.slice(0, 4).map((c) => (
            <View key={c.key} style={styles.chip}>
              {st.homeChipIcons ? <Icon name={HOME_CHIP_LABEL[c.key].icon} size={14} color={colors.text} /> : null}
              <Text style={styles.chipText}>{t(HOME_CHIP_LABEL[c.key].label)}</Text>
            </View>
          ))}
        </Zone>
        <Zone id="grid" zones={zones} style={st.showQuickGrid ? styles.grid : styles.emptyPart}>
          <Flash on={region === 'grid'} nonce={nonce} />
          {st.showQuickGrid
            ? Array.from({ length: st.quickGridSize }, (_, i) => (
                <View key={i} style={styles.tile}>
                  <Art size={44} round={0} n={i + 1} />
                  <Name n={i + 1} style={styles.tileText} />
                </View>
              ))
            : null}
        </Zone>
      </View>
      <Zone id="sections" zones={zones} style={styles.sections}>
        <Flash on={region === 'sections'} nonce={nonce} />
        {sections.map((s, si) => (
          <View key={s.key} style={{ gap: spacing.sm }}>
            <Text style={styles.sectionTitle}>{t(HOME_SECTION_LABEL[s.key])}</Text>
            <View style={styles.cards}>
              {[0, 1, 2].map((i) => (
                <Art key={i} n={si * 3 + i + 2} size={104} round={s.key === 'radios' ? radius.md : radius.sm} />
              ))}
            </View>
          </View>
        ))}
      </Zone>
    </>
  );
}

function ExplorePage({ zones }: { zones: ZoneProps<HomeTabsZone> }) {
  const t = useT();
  const sections = useSettings((s) => s.exploreSections).filter((s) => s.enabled);
  const { region, nonce } = useChangedRegion({ explore: JSON.stringify(sections) });
  return (
    <Zone id="explore" zones={zones} style={styles.page}>
      <Flash on={region === 'explore'} nonce={nonce} />
      <Text style={styles.pageTitle}>{t('Explore')}</Text>
      <View style={styles.chips}>
        {sections.slice(0, 5).map((s, i) => (
          <View key={s.key} style={[styles.chip, i === 0 && styles.chipOn]}>
            <Text style={[styles.chipText, i === 0 && styles.chipTextOn]}>{t(EXPLORE_LABEL[s.key])}</Text>
          </View>
        ))}
      </View>
      <View style={styles.exploreGrid}>
        {Array.from({ length: 9 }, (_, i) => (
          <View key={i} style={{ gap: 6 }}>
            <Art size={106} n={i + 3} />
            <Name n={i + 3} style={styles.cardText} />
          </View>
        ))}
      </View>
    </Zone>
  );
}

function LibraryPage({ zones }: { zones: ZoneProps<HomeTabsZone> }) {
  const t = useT();
  const chips = useSettings((s) => s.libraryChips).filter((c) => c.enabled);
  const playlistsFirst = useSettings((s) => s.libraryShowsPlaylists);
  const lang = useSettings((s) => s.language);
  const canFetch = useAuthStore((s) => !!s.auth || s.offline);
  const { data: starred } = useQuery({ queryKey: ['starred'], queryFn: () => getStarred(), enabled: canFetch });
  const favorites = starred?.songs.length ?? 0;
  const { region, nonce } = useChangedRegion({ library: `${JSON.stringify(chips)}|${playlistsFirst}` });
  return (
    <Zone id="library" zones={zones} style={styles.page}>
      <Flash on={region === 'library'} nonce={nonce} />
      <Text style={styles.pageTitle}>{t('Your library')}</Text>
      <View style={styles.chips}>
        {chips.map((c) => (
          <View key={c.key} style={styles.chip}>
            <Text style={styles.chipText}>{t(LIBRARY_CHIP_LABEL[c.key])}</Text>
          </View>
        ))}
      </View>
      {playlistsFirst ? (
        // As the library draws it: its own picture, the name and how many songs.
        <View style={styles.libRow}>
          <FavoritesArt size={56} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={styles.rowTitle}>{t('Favorites')}</Text>
            <Text style={styles.rowArtist}>{songsLabel(favorites, lang)}</Text>
          </View>
        </View>
      ) : null}
      {Array.from({ length: playlistsFirst ? 6 : 7 }, (_, i) => (
        <View key={i} style={styles.libRow}>
          <Art size={56} n={i * 3 + 1} round={i % 3 === 1 && !playlistsFirst ? 28 : radius.sm} />
          <View style={{ flex: 1, gap: 6 }}>
            <Name n={i * 3 + 1} style={styles.rowTitle} />
            <Artist n={i * 3 + 1} />
          </View>
        </View>
      ))}
    </Zone>
  );
}

export function HomeTabsPreview({
  scale,
  stage,
  page,
  ...zones
}: {
  scale?: number;
  /** Given, the preview comes up close to the zone open instead of scaling the whole phone. */
  stage?: { width: number; height: number };
  page: HomeTabsPage;
} & ZoneProps<HomeTabsZone>) {
  useTheme();
  const active = page === 'home' ? 'index' : page;
  const albums = usePreviewAlbums();
  const frameless = stage ? FRAMELESS : null;
  const phone = (
    <AlbumsContext.Provider value={albums}>
      <View style={[styles.phone, frameless]}>
        <View style={{ flex: 1, overflow: 'hidden' }}>
          {page === 'home' ? (
            <HomePage zones={zones} />
          ) : page === 'explore' ? (
            <ExplorePage zones={zones} />
          ) : (
            <LibraryPage zones={zones} />
          )}
        </View>
        <View style={styles.bottom}>
          <Mini />
          <NavBar active={active} zones={zones} />
        </View>
      </View>
    </AlbumsContext.Provider>
  );
  return (
    <Scaled scale={scale} stage={stage} focus={zones.zone}>
      {phone}
    </Scaled>
  );
}

const styles = themed((colors) => ({
  // The same phone as the player's preview.
  phone: {
    width: PHONE_W,
    height: PHONE_H,
    alignSelf: 'center',
    borderRadius: 48,
    borderWidth: 8,
    borderColor: colors.surfaceHighlight,
    overflow: 'hidden',
    paddingTop: 36,
    backgroundColor: colors.background,
  },
  top: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, gap: spacing.md },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 36 },
  greeting: { color: colors.text, fontSize: fontSize.xl, fontWeight: '700', flex: 1 },
  buttons: { flexDirection: 'row', gap: spacing.lg },
  chips: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'nowrap', overflow: 'hidden' },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.md,
    paddingVertical: 7,
    borderRadius: PILL_RADIUS,
    backgroundColor: colors.surfaceHighlight,
  },
  chipOn: { backgroundColor: colors.accent },
  chipText: { color: colors.text, fontSize: fontSize.sm },
  chipTextOn: { color: colors.onAccent },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  emptyPart: { height: 0, marginTop: -spacing.md },
  tile: {
    width: (PHONE_W - 16 - spacing.lg * 2 - spacing.sm) / 2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: radius.sm,
    overflow: 'hidden',
  },
  sections: { paddingHorizontal: spacing.lg, paddingTop: spacing.lg, gap: spacing.lg },
  sectionTitle: { color: colors.text, fontSize: fontSize.lg, fontWeight: '600' },
  cards: { flexDirection: 'row', gap: spacing.md },
  page: { flex: 1, paddingHorizontal: spacing.lg, paddingTop: spacing.md, gap: spacing.md },
  pageTitle: { color: colors.text, fontSize: fontSize.xl, fontWeight: '700' },
  exploreGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  libRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  tileText: { flex: 1, color: colors.text, fontSize: fontSize.xs, fontWeight: '600', paddingRight: spacing.sm },
  cardText: { width: 106, color: colors.text, fontSize: fontSize.xs },
  rowTitle: { color: colors.text, fontSize: fontSize.md },
  rowArtist: { color: colors.textSecondary, fontSize: fontSize.sm },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingBottom: spacing.md },
  mini: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginHorizontal: spacing.sm,
    marginBottom: spacing.sm,
    padding: spacing.sm,
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceHighlight,
  },
  miniTitle: { color: colors.text, fontSize: fontSize.sm, fontWeight: '500' },
  miniArtist: { color: colors.textSecondary, fontSize: fontSize.xs },
  nav: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    paddingVertical: spacing.sm,
    overflow: 'hidden',
  },
  navPill: { marginHorizontal: spacing.md, borderRadius: PILL_RADIUS },
  tab: { alignItems: 'center', gap: 2, minWidth: 56 },
  tabName: { color: colors.textSecondary, fontSize: 11 },
}));
