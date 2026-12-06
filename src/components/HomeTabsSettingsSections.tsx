/**
 * The chips of Settings › Home & tabs: what Home shows at the top and below,
 * the navigation bar, and the pills of Explore and Your library. They used to
 * be nine screens of their own; here they are the rows under a preview that
 * draws what they change (`HomeTabsPreview`).
 *
 * The lists that reorder are nested lists inside the panel's one scroll
 * (`ScrollViewContainer` in the screen): a chip can hold more than one of
 * them, and a list that drags has to know the scroll it sits in to tell a
 * drag from a scroll.
 */
import { useQueryClient } from '@tanstack/react-query';
import { Pressable, Switch, Text, View } from 'react-native';
import {
  NestedReorderableList,
  useReorderableDrag,
  type ReorderableListReorderEvent,
} from 'react-native-reorderable-list';

import { canBlurBars } from '@/components/BarBlur';
import Icon from '@/components/Icon';
import { SelectList, SettingsGroup, settingsStyles, SwitchList, TextRow } from '@/components/SettingsUI';
import { useAccent } from '@/hooks/useAccent';
import { useLocalProfile } from '@/hooks/useLocalProfile';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { refreshRadios } from '@/lib/radioBuild';
import { TABS } from '@/lib/tabOrigin';
import { useAuthStore } from '@/store/auth';
import {
  type DefaultTab,
  type ExploreSectionKey,
  GREETING_MAX,
  type HomeButtonKey,
  type HomeChipKey,
  type HomeSectionKey,
  type LibraryChipKey,
  RADIO_COUNT_OPTIONS,
  useSettings,
} from '@/store/settings';
import { useToast } from '@/store/toast';
import { colors, fontSize, radius, spacing, themed } from '@/theme';

/** Each list's labels, as i18n keys: the same ones the screens they feed draw. */
export const HOME_BUTTON_LABEL: Record<HomeButtonKey, { label: string; icon: keyof typeof Icon.glyphMap }> = {
  queue: { label: 'Queue', icon: 'layers-outline' },
  search: { label: 'Search', icon: 'search-outline' },
  history: { label: 'History', icon: 'time-outline' },
  settings: { label: 'Settings', icon: 'settings-outline' },
};
export const HOME_CHIP_LABEL: Record<HomeChipKey, { label: string; icon: keyof typeof Icon.glyphMap }> = {
  shuffle: { label: 'Shuffle', icon: 'shuffle' },
  favorites: { label: 'Favorites', icon: 'heart-outline' },
  albums: { label: 'Albums', icon: 'disc-outline' },
  artists: { label: 'Artists', icon: 'people-outline' },
  songs: { label: 'Songs', icon: 'musical-notes-outline' },
  genres: { label: 'Genres', icon: 'pricetags-outline' },
  podcasts: { label: 'Podcasts', icon: 'headset-outline' },
  radio: { label: 'Stations', icon: 'radio-outline' },
  history: { label: 'History', icon: 'time-outline' },
};
export const HOME_SECTION_LABEL: Record<HomeSectionKey, string> = {
  recentlyAdded: 'Recently added',
  newReleases: 'New releases',
  recentlyPlayed: 'Recently played',
  mostPlayed: 'Most played albums',
  mostPlayedSongs: 'Most played songs',
  randomSongs: 'Random songs',
  discover: 'Discover',
  radios: 'Radios',
  playlists: 'Playlists',
  savedQueues: 'Saved queues',
  podcasts: 'Recent episodes',
  nextEpisode: 'Next episode',
  randomAlbums: 'Random albums',
  randomArtists: 'Random artists',
};
export const EXPLORE_LABEL: Record<ExploreSectionKey, string> = {
  playlists: 'Playlists',
  albums: 'Albums',
  artists: 'Artists',
  songs: 'Songs',
  genres: 'Genres',
  radio: 'Stations',
  podcasts: 'Podcasts',
  folders: 'Folders',
  downloaded: 'Downloaded',
};
export const LIBRARY_CHIP_LABEL: Record<LibraryChipKey, string> = {
  playlists: 'Playlists',
  albums: 'Albums',
  artists: 'Artists',
  podcasts: 'Podcasts',
};

/** Chips Home does not draw without a server (see the old Home chips screen). */
const SERVER_ONLY_CHIPS: HomeChipKey[] = ['genres', 'radio'];
/** Sections that do not exist without a server. */
const SERVER_ONLY_SECTIONS: HomeSectionKey[] = ['discover'];

/** The title over a list, given as `label` so the settings search finds it. */
function ListTitle({ label }: { label: string }) {
  return <Text style={settingsStyles.sectionTitle}>{label}</Text>;
}

interface DragItem {
  key: string;
  enabled: boolean;
}

/** One row of a list that drags: the grip, what it is, and its switch. */
function DragRow({
  label,
  icon,
  enabled,
  fixed,
  disabled,
  onToggle,
}: {
  label: string;
  icon?: keyof typeof Icon.glyphMap;
  enabled: boolean;
  /** Always there: said in words where the switch would be. */
  fixed?: boolean;
  disabled?: boolean;
  onToggle: (value: boolean) => void;
}) {
  const t = useT();
  const drag = useReorderableDrag();
  const accent = useAccent();
  return (
    <View style={[styles.row, disabled && { opacity: 0.5 }]}>
      <Pressable
        hitSlop={8}
        onPressIn={() => {
          haptic('medium');
          drag();
        }}
        accessibilityRole="button"
        accessibilityLabel={t('Reorder')}
      >
        <Icon name="reorder-two" size={24} color={colors.textSecondary} />
      </Pressable>
      {icon ? <Icon name={icon} size={20} color={colors.textSecondary} /> : null}
      <Text style={styles.label}>{label}</Text>
      {fixed ? (
        <Text style={styles.fixed}>{t('Always shown')}</Text>
      ) : (
        <Switch
          value={enabled}
          onValueChange={onToggle}
          disabled={disabled}
          trackColor={{ false: colors.control, true: accent }}
          thumbColor={colors.knob}
        />
      )}
    </View>
  );
}

/**
 * A list that drags, inside the panel's scroll. `visible` is what is drawn;
 * a reorder writes the order back into `all`, leaving the rows that are not
 * drawn (a server's, on a local profile) where they were.
 */
function DragList<T extends DragItem>({
  all,
  visible = all,
  onReorder,
  row,
}: {
  all: T[];
  visible?: T[];
  onReorder: (next: T[]) => void;
  row: (item: T) => React.ReactElement;
}) {
  return (
    <NestedReorderableList
      data={visible}
      scrollEnabled={false}
      keyExtractor={(item) => item.key}
      renderItem={({ item }) => row(item)}
      onReorder={({ from, to }: ReorderableListReorderEvent) => {
        const moved = visible.slice();
        const [item] = moved.splice(from, 1);
        moved.splice(to, 0, item);
        const shown = new Set(visible.map((v) => v.key));
        let i = 0;
        onReorder(all.map((v) => (shown.has(v.key) ? moved[i++] : v)));
      }}
    />
  );
}

/** Home chip: the greeting, what is playing elsewhere, the buttons, the chips and the quick grid. */
export function HomeTopSettings() {
  const t = useT();
  const offline = useAuthStore((s) => s.offline);
  const local = useLocalProfile();
  const serverType = useAuthStore((s) => s.auth?.serverType);
  // Reads the server's now-playing list, which Jellyfin does not expose here.
  const canSeeElsewhere = !local && serverType !== 'jellyfin';
  const st = useSettings();
  const chips = local ? st.homeChips.filter((c) => !SERVER_ONLY_CHIPS.includes(c.key)) : st.homeChips;
  const anyChip = chips.some((c) => c.enabled);

  return (
    <>
      <SettingsGroup>
        <SwitchList options={[{ label: t('Show greeting'), value: st.showGreeting, onChange: st.setShowGreeting }]} />
        {/* Only with the greeting shown: a field for text nobody sees would be a false promise. */}
        {st.showGreeting ? (
          <TextRow
            label={t('Custom greeting')}
            description={t('Leave it empty to greet you by the time of day.')}
            value={st.customGreeting}
            placeholder={t('Good evening')}
            maxLength={GREETING_MAX}
            onChange={st.setCustomGreeting}
          />
        ) : null}
        {canSeeElsewhere ? (
          <SwitchList
            options={[
              {
                label: t('Playing on other devices'),
                description: t(
                  'At the top of Home, what is playing in your other apps and devices, ready to carry on here.',
                ),
                value: st.showPlayingElsewhere,
                onChange: st.setShowPlayingElsewhere,
                disabled: offline,
              },
            ]}
          />
        ) : null}
      </SettingsGroup>

      {/* The gear stays: Settings is only reachable from it. */}
      <ListTitle label={t('Home buttons')} />
      <DragList
        all={st.homeButtons}
        onReorder={st.setHomeButtons}
        row={(b) => (
          <DragRow
            label={t(HOME_BUTTON_LABEL[b.key].label)}
            icon={HOME_BUTTON_LABEL[b.key].icon}
            enabled={b.enabled}
            fixed={b.key === 'settings'}
            onToggle={(v) => st.setHomeButton(b.key, v)}
          />
        )}
      />

      <ListTitle label={t('Home chips')} />
      <SwitchList
        options={[
          {
            label: t('Show chips'),
            value: anyChip,
            onChange: (v) => st.setHomeChips(st.homeChips.map((c) => ({ ...c, enabled: v }))),
          },
          { label: t('Show icons'), value: st.homeChipIcons, onChange: st.setHomeChipIcons },
        ]}
      />
      <View style={styles.listGap} />
      <DragList
        all={st.homeChips}
        visible={chips}
        onReorder={st.setHomeChips}
        row={(c) => (
          <DragRow
            label={t(HOME_CHIP_LABEL[c.key].label)}
            icon={HOME_CHIP_LABEL[c.key].icon}
            enabled={c.enabled}
            // Greyed offline, still draggable: where it goes is a preference
            // about the Home that comes back.
            disabled={offline && SERVER_ONLY_CHIPS.includes(c.key)}
            onToggle={(v) => st.setHomeChip(c.key, v)}
          />
        )}
      />

      <ListTitle label={t('Quick grid')} />
      <SwitchList options={[{ label: t('Show quick grid'), value: st.showQuickGrid, onChange: st.setShowQuickGrid }]} />
      {/* Sources and size only make sense with the grid on. */}
      {st.showQuickGrid ? (
        <>
          <View style={styles.listGap} />
          <SwitchList
            options={[
              { label: t('Pin favorites'), value: st.quickGridFavorites, onChange: st.setQuickGridFavorites },
              { label: t('Recent albums'), value: st.quickGridAlbums, onChange: st.setQuickGridAlbums },
              { label: t('Playlists'), value: st.quickGridPlaylists, onChange: st.setQuickGridPlaylists },
              { label: t('Podcasts'), value: st.quickGridPodcasts, onChange: st.setQuickGridPodcasts },
            ]}
          />
          <View style={styles.listGap} />
          <SelectList
            label={t('Size')}
            value={st.quickGridSize}
            onChange={st.setQuickGridSize}
            options={([4, 6, 8] as const).map((n) => ({ value: n, label: t('{n} cards', { n }) }))}
          />
        </>
      ) : null}
    </>
  );
}

/** Sections chip: the artist radios, and the rows of Home in their order. */
export function HomeSectionsSettings() {
  const t = useT();
  const queryClient = useQueryClient();
  const offline = useAuthStore((s) => s.offline);
  const st = useSettings();
  // Rows Home would never draw: the server-only ones offline, and the radios
  // while they are off.
  const hidden = (key: HomeSectionKey) =>
    (offline && SERVER_ONLY_SECTIONS.includes(key)) || (!st.radiosEnabled && key === 'radios');
  return (
    <>
      <SettingsGroup>
        <SwitchList
          options={[
            {
              label: t('Artist radios'),
              description: t(
                'Radios built from the artists you play most. Off, there are none on Home or in the menus, and nothing is fetched for them.',
              ),
              value: st.radiosEnabled,
              onChange: st.setRadiosEnabled,
            },
          ]}
        />
        {st.radiosEnabled ? (
          <SelectList<number>
            label={t('Radios on Home')}
            options={RADIO_COUNT_OPTIONS.map((n) => ({ value: n, label: String(n) }))}
            value={st.radioCount}
            onChange={(n) => {
              st.setRadioCount(n);
              // A new set of that size, built in the background.
              void refreshRadios({ force: true })
                .then(() => queryClient.invalidateQueries({ queryKey: ['radios'] }))
                .catch(() => {});
            }}
          />
        ) : null}
      </SettingsGroup>
      <ListTitle label={t('Home sections')} />
      <DragList
        all={st.homeSections}
        visible={st.homeSections.filter((s) => !hidden(s.key))}
        onReorder={st.setHomeSections}
        row={(s) => (
          <DragRow
            label={t(HOME_SECTION_LABEL[s.key])}
            enabled={s.enabled}
            onToggle={(v) => st.setHomeSection(s.key, v)}
          />
        )}
      />
    </>
  );
}

/** Navigation bar chip: the tabs, the bar's look, and where the app opens. */
export function NavigationBarSettings() {
  const t = useT();
  const st = useSettings();
  return (
    <>
      {/* Home has no switch: without it the app has no way out. */}
      <DragList
        all={st.bottomTabs}
        onReorder={st.setBottomTabs}
        row={(tab) => (
          <DragRow
            label={t(TABS.find((x) => x.segment === tab.key)?.label ?? tab.key)}
            enabled={tab.enabled}
            fixed={tab.key === 'index'}
            onToggle={(v) => st.setBottomTab(tab.key, v)}
          />
        )}
      />
      <SettingsGroup>
        <SwitchList
          options={[
            { label: t('Pill-shaped navigation bar'), value: st.navbarPills, onChange: st.setNavbarPills },
            { label: t('Show tab names'), value: st.showTabLabels, onChange: st.setShowTabLabels },
            { label: t('Always show the navigation bar'), value: st.alwaysShowTabs, onChange: st.setAlwaysShowTabs },
          ]}
        />
        {/* One choice for what fills the bar; underneath it is still the blur
            switch and the style, so what anyone had saved holds. Blur only
            where the system draws it. */}
        <SelectList<'solid' | 'blur' | 'gradient'>
          label={t('Navigation bar style')}
          options={[
            { value: 'solid', label: t('Solid') },
            ...(canBlurBars ? [{ value: 'blur' as const, label: t('Blur') }] : []),
            { value: 'gradient', label: t('Gradient') },
          ]}
          value={st.navBarStyle === 'gradient' ? 'gradient' : st.blurBars && canBlurBars ? 'blur' : 'solid'}
          onChange={(v) => {
            st.setNavBarStyle(v === 'gradient' ? 'gradient' : 'solid');
            if (v !== 'gradient') st.setBlurBars(v === 'blur');
          }}
        />
      </SettingsGroup>
      <Text style={settingsStyles.sectionTitle}>{t('General')}</Text>
      <SettingsGroup>
        <SelectList<DefaultTab>
          label={t('Open the app on')}
          options={[
            { value: 'index', label: t('Home') },
            { value: 'search', label: t('Search') },
            { value: 'explore', label: t('Explore') },
            { value: 'library', label: t('Your library') },
          ]}
          value={st.defaultTab}
          onChange={st.setDefaultTab}
        />
        <SwitchList
          options={[
            {
              label: t('Haptic feedback'),
              value: st.hapticsEnabled,
              onChange: (v: boolean) => {
                st.setHapticsEnabled(v);
                // Vibrates on enable: it is the proof it works.
                if (v) haptic('medium');
              },
            },
          ]}
        />
      </SettingsGroup>
    </>
  );
}

/** Explore chip: its pills, and whether folders can be browsed. */
export function ExploreSettings() {
  const t = useT();
  const toast = useToast((s) => s.show);
  const offline = useAuthStore((s) => s.offline);
  const local = useLocalProfile();
  const serverType = useAuthStore((s) => s.auth?.serverType);
  const canBrowseFolders = !local && (offline || serverType !== 'jellyfin');
  const st = useSettings();
  // The last section on stays on: Explore is the only way into the whole of
  // a library. Downloaded is a filter, not a section to land on.
  const enabledCount = st.exploreSections.filter((s) => s.enabled && s.key !== 'downloaded').length;
  const toggle = (key: ExploreSectionKey, value: boolean) => {
    if (!value && key !== 'downloaded' && enabledCount <= 1) {
      toast(t('Keep at least one section on'));
      return;
    }
    st.setExploreSection(key, value);
  };
  return (
    <>
      <DragList
        all={st.exploreSections}
        onReorder={st.setExploreSections}
        row={(s) => (
          <DragRow label={t(EXPLORE_LABEL[s.key])} enabled={s.enabled} onToggle={(v) => toggle(s.key, v)} />
        )}
      />
      {canBrowseFolders ? (
        <SwitchList
          options={[
            {
              label: t('Folder browsing'),
              value: st.showFolderBrowser,
              onChange: st.setShowFolderBrowser,
              disabled: offline,
            },
          ]}
        />
      ) : null}
    </>
  );
}

/** Your library chip: its chips, and what it shows with none pressed. */
export function LibrarySettings() {
  const t = useT();
  const st = useSettings();
  return (
    <>
      <DragList
        all={st.libraryChips}
        onReorder={st.setLibraryChips}
        row={(c) => (
          <DragRow label={t(LIBRARY_CHIP_LABEL[c.key])} enabled={c.enabled} onToggle={(v) => st.setLibraryChip(c.key, v)} />
        )}
      />
      <SwitchList
        options={[
          {
            label: t('Start on your playlists'),
            description: t(
              'With no chip pressed, Your library shows Favorites and your playlists instead of everything mixed together.',
            ),
            value: st.libraryShowsPlaylists,
            onChange: st.setLibraryShowsPlaylists,
          },
        ]}
      />
    </>
  );
}

const styles = themed((colors) => ({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    marginBottom: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
  },
  label: { flex: 1, color: colors.text, fontSize: fontSize.md },
  // Where the switch would be, in the voice of something that is not a control.
  fixed: { color: colors.textMuted, fontSize: fontSize.xs },
  listGap: { height: spacing.sm },
}));
