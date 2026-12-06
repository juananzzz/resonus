/**
 * Home, Explore and Your library as Settings › Home & tabs draws them: at the
 * phone's own size and scaled to the room (`Scaled`), from the same settings
 * the real screens read, with the navigation bar under them. Its parts answer
 * a tap with the chip that changes them (`Zone`).
 *
 * The covers are the previews' sample (`sampleCover`, a few of them): what is checked here
 * is the layout, which is the same whatever the library holds.
 */
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, Text, View } from 'react-native';

import Icon from '@/components/Icon';
import {
  EXPLORE_LABEL,
  HOME_BUTTON_LABEL,
  HOME_CHIP_LABEL,
  HOME_SECTION_LABEL,
  LIBRARY_CHIP_LABEL,
} from '@/components/HomeTabsSettingsSections';
import {
  Bar,
  Flash,
  PHONE_H,
  PHONE_W,
  sampleCover,
  Scaled,
  useChangedRegion,
  Zone,
  type ZoneProps,
} from '@/components/PlayerPreview';
import { useT } from '@/i18n';
import { TABS } from '@/lib/tabOrigin';
import { useAuthStore } from '@/store/auth';
import { useSettings } from '@/store/settings';
import { colors, fontSize, PILL_RADIUS, radius, spacing, themed, useTheme } from '@/theme';

/** The parts a tap can pick. */
export type HomeTabsZone = 'top' | 'sections' | 'bar' | 'explore' | 'library';
/** Which screen is drawn above the bar. */
export type HomeTabsPage = 'home' | 'explore' | 'library';

const TAB_ICON: Record<string, keyof typeof Icon.glyphMap> = {
  index: 'home',
  search: 'search',
  library: 'library',
  explore: 'albums',
  options: 'settings',
};

/** A sample cover; `n` picks which, so a row of them is not one picture repeated. */
function Art({ size, round = radius.sm, n = 0 }: { size: number; round?: number; n?: number }) {
  return <Image source={sampleCover(n)} style={{ width: size, height: size, borderRadius: round }} contentFit="cover" />;
}

/** The bar at the bottom, as the settings draw it. */
function NavBar({ active, zones }: { active: string; zones: ZoneProps<HomeTabsZone> }) {
  const t = useT();
  const tabs = useSettings((s) => s.bottomTabs).filter((tb) => tb.enabled);
  const names = useSettings((s) => s.showTabLabels);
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
        const label = TABS.find((x) => x.segment === tb.key)?.label ?? tb.key;
        return (
          <View key={tb.key} style={styles.tab}>
            <Icon
              name={on ? TAB_ICON[tb.key] : (`${TAB_ICON[tb.key]}-outline` as keyof typeof Icon.glyphMap)}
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
  const t = useT();
  return (
    <View style={styles.mini}>
      <Art size={40} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={styles.miniTitle}>{t('Song')}</Text>
        <Text style={styles.miniArtist}>{t('Artist')}</Text>
      </View>
      <Icon name="play" size={22} color={colors.text} />
    </View>
  );
}

function HomePage({ zones }: { zones: ZoneProps<HomeTabsZone> }) {
  const t = useT();
  const offline = useAuthStore((s) => s.offline);
  const st = useSettings();
  const greeting = st.customGreeting.trim() || t('Good evening');
  const buttons = st.homeButtons.filter((b) => b.enabled);
  const chips = st.homeChips.filter((c) => c.enabled);
  const sections = st.homeSections
    .filter((s) => s.enabled && (s.key !== 'radios' || st.radiosEnabled) && !(offline && s.key === 'discover'))
    .slice(0, 4);
  const { region, nonce } = useChangedRegion({
    top: `${st.showGreeting}|${st.customGreeting}|${JSON.stringify(st.homeButtons)}|${JSON.stringify(st.homeChips)}|${st.homeChipIcons}|${st.showQuickGrid}|${st.quickGridSize}`,
    sections: `${JSON.stringify(st.homeSections)}|${st.radiosEnabled}|${st.radioCount}`,
  });
  return (
    <>
      <Zone id="top" zones={zones} style={styles.top}>
        <Flash on={region === 'top'} nonce={nonce} />
        <View style={styles.headerRow}>
          <Text style={styles.greeting} numberOfLines={1}>
            {st.showGreeting ? greeting : ''}
          </Text>
          <View style={styles.buttons}>
            {buttons.map((b) => (
              <Icon key={b.key} name={HOME_BUTTON_LABEL[b.key].icon} size={24} color={colors.text} />
            ))}
          </View>
        </View>
        {chips.length > 0 ? (
          <View style={styles.chips}>
            {chips.slice(0, 4).map((c) => (
              <View key={c.key} style={styles.chip}>
                {st.homeChipIcons ? <Icon name={HOME_CHIP_LABEL[c.key].icon} size={14} color={colors.text} /> : null}
                <Text style={styles.chipText}>{t(HOME_CHIP_LABEL[c.key].label)}</Text>
              </View>
            ))}
          </View>
        ) : null}
        {st.showQuickGrid ? (
          <View style={styles.grid}>
            {Array.from({ length: st.quickGridSize }, (_, i) => (
              <View key={i} style={styles.tile}>
                <Art size={44} round={0} n={i + 1} />
                <Bar width="45%" height={7} opacity={0.4} />
              </View>
            ))}
          </View>
        ) : null}
      </Zone>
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
            <Bar width="70%" height={7} opacity={0.4} />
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
        <View style={styles.libRow}>
          <View style={styles.favorites}>
            <Icon name="heart" size={26} color={colors.onAccent} />
          </View>
          <Text style={styles.sectionTitle}>{t('Favorites')}</Text>
        </View>
      ) : null}
      {Array.from({ length: playlistsFirst ? 6 : 7 }, (_, i) => (
        <View key={i} style={styles.libRow}>
          <Art size={56} n={i * 3 + 1} round={i % 3 === 1 && !playlistsFirst ? 28 : radius.sm} />
          <View style={{ flex: 1, gap: 6 }}>
            <Bar width="60%" height={8} opacity={0.45} />
            <Bar width="35%" height={7} opacity={0.3} />
          </View>
        </View>
      ))}
    </Zone>
  );
}

export function HomeTabsPreview({
  scale,
  page,
  ...zones
}: { scale?: number; page: HomeTabsPage } & ZoneProps<HomeTabsZone>) {
  useTheme();
  const active = page === 'home' ? 'index' : page;
  return (
    <Scaled scale={scale}>
      <View style={styles.phone}>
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
  favorites: {
    width: 56,
    height: 56,
    borderRadius: radius.sm,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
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
