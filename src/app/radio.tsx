/**
 * Server radio stations.
 *
 * A screen of its own and, `embedded`, the Radio section of the Explore tab.
 */
import Icon from '@/components/Icon';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import {
  createRadioStation,
  deleteRadioStation,
  updateRadioStation,
  type RadioStation,
} from '@/api/backend';
import { COVER, coverArtUrl } from '@/api/data';
import { uploadCoverImage } from '@/api/navidrome';
import { Cover } from '@/components/Cover';
import { Dialog } from '@/components/Dialog';
import { EmptyState, emptyListStyle } from '@/components/EmptyState';
import { Message } from '@/components/Message';
import { RadioEditSheet, type RadioEdit } from '@/components/RadioEditSheet';
import { useScrollTopOnReselect } from '@/hooks/useScrollTopOnReselect';
import { useT } from '@/i18n';
import { loadStations } from '@/lib/stations';
import { playRadio } from '@/lib/playRadio';
import { queryClient } from '@/lib/query';
import { stationHost } from '@/lib/stationLabel';
import { useAuthStore } from '@/store/auth';
import { MAX_PINS, usePins } from '@/store/pins';
import { currentSong, usePlayerStore } from '@/store/player';
import { useSettings } from '@/store/settings';
import { useToast } from '@/store/toast';
import { colors, fontSize, markedText, radius, SCREEN_BOTTOM_PADDING, spacing, themed, useTheme, tracking } from '@/theme';
import { BackChevron } from '@/components/BackChevron';
import { BrowseFrame, useSearchBox, type BrowserProps } from '@/components/BrowseFrame';
import { SearchBox } from '@/components/SearchBox';
import { SheetModal } from '@/components/SheetModal';
import { useGridColumns } from '@/hooks/useGridColumns';
import { useScreenBottomPadding } from '@/hooks/useScreenBottomPadding';
import { useListPadding, useScreenSize } from '@/hooks/useScreenSize';
import { listPerf } from '@/lib/listPerf';
import { matches } from '@/lib/librarySort';

const EMPTY_EDIT: RadioEdit = { name: '', streamUrl: '', homePageUrl: '' };

/** Stations from which the list stops being read at a glance. */
const SEARCH_FROM = 8;
/** A station's picture in a row. */
const ROW_ART = 56;
/** The last one of the list, which is not a station. */
const ADD = { id: 'add', name: '' } as RadioStation;

export default function RadioScreen() {
  return <RadioBrowser />;
}

export function RadioBrowser({ embedded, actionRef, viewRef, searchOpen }: BrowserProps) {
  const reselectRef = useRef<FlatList<any>>(null);
  useScrollTopOnReselect(embedded ? 'explore' : 'browse-radio', reselectRef);
  // Repaints on a change of appearance or accent: a stack keeps this screen
  // mounted while you are on another one, out of reach of anything else.
  useTheme();
  const bottomPad = useScreenBottomPadding();
  const { width } = useScreenSize();
  // Rows or cards, and how many across, in one menu, as in the other lists.
  const layout = useSettings((s) => s.stationsLayout);
  const setLayout = useSettings((s) => s.setStationsLayout);
  const grid = layout === 'grid';
  const { columns, openGridMenu, gridSheet } = useGridColumns('stations', { value: layout, set: setLayout });
  // Rows stop growing at a reading measure and centre themselves (#131).
  const listPad = useListPadding(spacing.lg);
  const cardW = (width - spacing.lg * 2 - spacing.md * (columns - 1)) / columns;
  const t = useT();
  const auth = useAuthStore((s) => s.auth);
  const offline = useAuthStore((s) => s.offline);
  const playingId = usePlayerStore((s) => currentSong(s)?.id);
  const toast = useToast((s) => s.show);

  // Jellyfin doesn't manage stations; offline mode doesn't reach the server.
  const canManage = !!auth && auth.serverType !== 'jellyfin' && !offline;
  // Covers go through Navidrome's own API, so only there can they be changed.
  const canEditCover = canManage && auth.serverType === 'navidrome';

  // `editForm` holds the open form (new or edit); `menu` the row with the
  // actions menu (kept while it slides away); `deleting` the one awaiting confirmation.
  const [editForm, setEditForm] = useState<{ station: RadioStation | null } | null>(null);
  const [menu, setMenu] = useState<RadioStation | null>(null);
  const openMenu = useRef<() => void>(() => {});
  const [deleting, setDeleting] = useState<RadioStation | null>(null);
  const [query, setQuery] = useState('');
  const pins = usePins((s) => s.pins);
  const togglePin = usePins((s) => s.toggle);

  const { data, isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ['radioStations'],
    queryFn: loadStations,
    enabled: !!auth,
  });

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['radioStations'] });

  /**
   * Pinned first, then whatever the search leaves.
   *
   * Pinning is ours, not the server's, so it works on any server and offline;
   * editing a station is what needs Navidrome behind it.
   */
  const stations = useMemo(() => {
    const found = (data ?? []).filter((s) => matches(query, s.name));
    const pinnedFirst = found
      .filter((s) => pins[`radio:${s.id}`])
      .sort((a, b) => pins[`radio:${a.id}`] - pins[`radio:${b.id}`]);
    return [...pinnedFirst, ...found.filter((s) => !pins[`radio:${s.id}`])];
  }, [data, query, pins]);

  // A handful of stations is read at a glance, and a search box over three rows
  // is furniture. It appears once the list is long enough to be scanned.
  // Never away while it filters: there would be no way to clear it.
  const showSearch = (data?.length ?? 0) > SEARCH_FROM || query !== '';

  // Embedded the tab's magnifier is what asks for the box, and then the count
  // is beside the point: it is there because it was asked for.
  const boxOpen = useSearchBox(embedded, searchOpen, () => setQuery(''));

  async function saveStation(changes: RadioEdit, pendingCoverUri?: string) {
    const station = editForm?.station ?? null;
    setEditForm(null);
    try {
      if (station) {
        await updateRadioStation(
          auth!,
          station.id,
          changes.name,
          changes.streamUrl,
          changes.homePageUrl,
        );
      } else {
        const newId = await createRadioStation(
          auth!,
          changes.name,
          changes.streamUrl,
          changes.homePageUrl,
        );
        // Cover chosen while creating: uploaded now that the station has an id.
        // A failure here doesn't undo the station, which is already created.
        if (newId && pendingCoverUri && canEditCover) {
          await uploadCoverImage(auth!, 'radio', newId, {
            uri: pendingCoverUri,
            type: 'image/jpeg',
          }).catch(() => toast(t("Couldn't update the cover")));
        }
      }
      await refresh();
    } catch {
      toast(t("Couldn't complete the action"));
    }
  }

  async function confirmDelete() {
    const station = deleting;
    setDeleting(null);
    if (!station) return;
    try {
      await deleteRadioStation(auth!, station.id);
      usePins.getState().unpin(`radio:${station.id}`);
      await refresh();
    } catch {
      toast(t("Couldn't complete the action"));
    }
  }

  // Embedded, the Explore tab draws this in its own header; the form it opens
  // stays down here with the rest of the station editing.
  useEffect(() => {
    if (actionRef) actionRef.current = () => setEditForm({ station: null });
    if (viewRef) viewRef.current = openGridMenu;
  });

  const addButton = canManage ? (
    <Pressable
      hitSlop={10}
      onPress={() => setEditForm({ station: null })}
      accessibilityLabel={t('Add station')}
    >
      <Icon name="add" size={28} color={colors.text} />
    </Pressable>
  ) : null;

  const showMenu = (station: RadioStation) => {
    setMenu(station);
    openMenu.current();
  };

  const action = (
    icon: keyof typeof Icon.glyphMap,
    label: string,
    onPress: () => void,
    color: string = colors.text,
  ) => (
    <Pressable
      style={({ pressed }) => [styles.action, pressed && { opacity: 0.6 }]}
      onPress={onPress}
    >
      <Icon name={icon} size={24} color={color} />
      <Text style={[styles.actionText, { color }]}>{label}</Text>
    </Pressable>
  );

  return (
    <BrowseFrame embedded={embedded}>
      {embedded ? null : (
        <View style={styles.header}>
          <View style={styles.headerSide}>
            <BackChevron />
          </View>
          <Text style={styles.title}>{t('Stations')}</Text>
          <View style={[styles.headerSide, { justifyContent: 'flex-end' }]}>
            <Pressable hitSlop={8} accessibilityRole="button" accessibilityLabel={t('View')} onPress={openGridMenu}>
              <Icon name={grid ? 'grid-outline' : 'list'} size={22} color={colors.textSecondary} />
            </Pressable>
            {addButton}
          </View>
        </View>
      )}

      {(embedded ? boxOpen : showSearch) ? (
        /* The box "Your library" has, to the same measurements, which is what every
            section of Explore now opens. */
        <SearchBox
          style={{ marginHorizontal: spacing.lg, marginBottom: spacing.md }}
          placeholder={t('Find a station')}
          value={query}
          onChangeText={setQuery}
          autoFocus={embedded}
        />
      ) : null}

      {isLoading ? (
        <ActivityIndicator style={{ marginTop: spacing.xl }} color={colors.accent} />
      ) : isError && !data ? (
        <Message text={t("Couldn't load radio stations.")} onRetry={() => refetch()} />
      ) : (
        <FlatList
          ref={reselectRef}
          {...listPerf}
          // With the filter box open, a tap opens the row instead of only closing the keyboard.
          keyboardShouldPersistTaps="handled"
          key={grid ? columns : 'list'}
          numColumns={grid ? columns : 1}
          columnWrapperStyle={grid && columns > 1 ? { gap: spacing.md } : undefined}
          data={canManage && stations.length > 0 && !query.trim() ? [...stations, ADD] : stations}
          keyExtractor={(item) => (item === ADD ? 'add' : item.id)}
          contentContainerStyle={[
            styles.list,
            { paddingBottom: bottomPad },
            grid ? null : { paddingHorizontal: listPad, gap: spacing.md },
            stations.length === 0 && emptyListStyle,
          ]}
          refreshControl={
            <RefreshControl refreshing={isFetching} onRefresh={refetch} tintColor={colors.accent} />
          }
          renderItem={({ item }) => {
            const side = grid ? cardW : ROW_ART;
            if (item === ADD) {
              return (
                <Pressable
                  accessibilityRole="button"
                  style={({ pressed }) => [grid ? { width: cardW } : styles.row, pressed && { opacity: 0.6 }]}
                  onPress={() => setEditForm({ station: null })}
                >
                  <View style={[styles.add, { width: side, height: side }, !grid && { borderRadius: radius.sm }]}>
                    <Icon name="add" size={grid ? 30 : 24} color={colors.textSecondary} />
                    {grid ? <Text style={styles.addText}>{t('Add station')}</Text> : null}
                  </View>
                  {grid ? null : <Text style={styles.name}>{t('Add station')}</Text>}
                </Pressable>
              );
            }
            const playing = playingId === item.id;
            const host = stationHost(item.homePageUrl);
            const words = (
              <>
                <View style={{ flex: 1 }}>
                  <View style={styles.titleLine}>
                    {pins[`radio:${item.id}`] ? <Icon name="pin" size={13} color={colors.accent} /> : null}
                    <Text style={[styles.name, playing && markedText()]} numberOfLines={1}>
                      {item.name}
                    </Text>
                  </View>
                  {host ? (
                    <Text style={styles.host} numberOfLines={1}>
                      {host}
                    </Text>
                  ) : null}
                </View>
                {/* Always: pinning is ours and works on any server, so there is
                    always something in the menu even where editing is not. */}
                <Pressable hitSlop={8} onPress={() => showMenu(item)} accessibilityLabel={t('More')}>
                  <Icon name="ellipsis-horizontal" size={20} color={colors.textSecondary} />
                </Pressable>
              </>
            );
            return (
              <Pressable
                style={grid ? { width: cardW } : styles.row}
                accessibilityRole="button"
                onPress={() => void playRadio(item)}
                onLongPress={() => showMenu(item)}
              >
                <Cover
                  uri={coverArtUrl(item.coverArt, grid ? COVER.card : COVER.thumb)}
                  size={side}
                  station={item.id}
                />
                {grid ? <View style={styles.under}>{words}</View> : words}
              </Pressable>
            );
          }}
          ListEmptyComponent={query.trim() ? (
            <EmptyState
              icon="search-outline"
              title={t('No results')}
              subtitle={t('No results for “{q}”', { q: query.trim() })}
            />
          ) : (
            <EmptyState
              icon="radio-outline"
              title={t('No radio stations')}
              subtitle={
                canManage
                  ? t('Tap + to add an internet radio station.')
                  : auth?.serverType === 'jellyfin'
                    ? // Jellyfin keeps its stations as Live TV channels (see
                      // `getRadioStations` there): where to add them is not obvious.
                      t('In Jellyfin, add your stations as an M3U tuner under Live TV and they will show up here.')
                    : t("Add internet radio stations on your server and they'll show up here.")
              }
            />
          )}
        />
      )}

      {gridSheet}

      <RadioEditSheet
        visible={!!editForm}
        editing={!!editForm?.station}
        initial={
          editForm?.station
            ? {
                name: editForm.station.name,
                streamUrl: editForm.station.streamUrl,
                homePageUrl: editForm.station.homePageUrl ?? '',
              }
            : EMPTY_EDIT
        }
        coverId={canEditCover ? editForm?.station?.id : undefined}
        coverEditable={canEditCover}
        serverCoverUri={coverArtUrl(editForm?.station?.coverArt, COVER.card)}
        onCancel={() => setEditForm(null)}
        onSave={(changes, pendingCoverUri) => void saveStation(changes, pendingCoverUri)}
      />

      <SheetModal openRef={openMenu}>
        {(close) =>
          menu ? (
            <>
              <Text style={styles.sheetTitle} numberOfLines={1}>
                {menu.name}
              </Text>
              {action(
                pins[`radio:${menu.id}`] ? 'pin' : 'pin-outline',
                pins[`radio:${menu.id}`] ? t('Unpin') : t('Pin to top'),
                () =>
                  close(() => {
                    if (!togglePin(`radio:${menu.id}`)) {
                      toast(t('You can pin up to {n} items.', { n: MAX_PINS }));
                    }
                  }),
              )}
              {/* After the sheet is off screen: each opens a Modal of its own. */}
              {canManage
                ? action('create-outline', t('Edit station'), () =>
                    close(() => setEditForm({ station: menu })),
                  )
                : null}
              {canManage
                ? action(
                    'trash-outline',
                    t('Delete station'),
                    () => close(() => setDeleting(menu)),
                    colors.danger,
                  )
                : null}
            </>
          ) : null
        }
      </SheetModal>

      <Dialog
        visible={!!deleting}
        title={t('Delete station')}
        message={t('Remove “{name}” from your server?', { name: deleting?.name ?? '' })}
        confirmLabel={t('Delete')}
        destructive
        onCancel={() => setDeleting(null)}
        onConfirm={() => void confirmDelete()}
      />
    </BrowseFrame>
  );
}

const styles = themed((colors) => ({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  title: { color: colors.text, fontSize: fontSize.lg, letterSpacing: tracking.heading, fontWeight: '500' },
  list: { paddingHorizontal: spacing.lg, paddingBottom: SCREEN_BOTTOM_PADDING, gap: spacing.lg },
  add: {
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: colors.border,
    borderRadius: radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  addText: { color: colors.textSecondary, fontSize: fontSize.sm, fontWeight: '500' },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  // Room for both buttons, on each side, so the title stays centred.
  headerSide: { width: 50 + spacing.md, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  under: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm, marginTop: spacing.sm },
  titleLine: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  name: { color: colors.text, fontSize: fontSize.md, fontWeight: '500', flexShrink: 1 },
  host: { color: colors.textSecondary, fontSize: fontSize.xs, marginTop: 2 },
  sheetTitle: {
    color: colors.text,
    fontSize: fontSize.lg,
    fontWeight: '700',
    paddingBottom: spacing.sm,
  },
  action: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
    paddingVertical: spacing.md,
  },
  actionText: { fontSize: fontSize.md },
}));
