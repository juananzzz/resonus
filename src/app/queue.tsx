/**
 * Playback queue, in sections:
 *   · Previous — what is behind the cursor (optional setting).
 *   · Now playing — the current song.
 *   · Next in queue — what "Play next" put straight after it.
 *   · Next from: {source} — the rest of what was playing.
 *   · At the end of the queue — what "Add to queue" put after everything.
 * Every row can be dragged and removed, the one playing included (#157):
 * dragged by its grip or a hold, removed with a swipe to the left.
 *
 * The sections come from the marks the songs carry, not from where they sit.
 * `queuedCount` used to draw the line, and it is dissolved the moment you tap
 * a song instead of letting the queue reach it: after that the songs somebody
 * had added were sitting under "Next from <album>", which named a record none
 * of them came from (#184). A mark travels with the song, so it survives the
 * jump — and it survives a reorder too, which is what keeps the headers where
 * they belong when a row is dragged.
 */
import Icon from '@/components/Icon';
import { useRouter } from 'expo-router';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { type FlatList, Pressable, Text, View } from 'react-native';
import { Gesture } from 'react-native-gesture-handler';
import ReanimatedSwipeable, {
  SwipeDirection,
  type SwipeableMethods,
} from 'react-native-gesture-handler/ReanimatedSwipeable';
import ReorderableList, {
  useReorderableDrag,
  type ReorderableListReorderEvent,
} from 'react-native-reorderable-list';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { COVER, canGoIntoPlaylist, songCoverUrl } from '@/api/data';
import { type Song } from '@/api/subsonic';
import { Cover } from '@/components/Cover';
import { JamAvatars } from '@/components/jam/JamAvatars';
import { JamGuestQueue, JamPending, useAddedBy, VotePill } from '@/components/jam/JamQueue';
import { PlayingBars } from '@/components/PlayingBars';
import { EmptyState } from '@/components/EmptyState';
import { ExplicitBadge, useExplicitBadge } from '@/components/ExplicitBadge';
import { SheetModal } from '@/components/SheetModal';
import { useListPadding } from '@/hooks/useScreenSize';
import { songsLabel, useT } from '@/i18n';
import { guestsLine } from '@/lib/artistSeparators';
import { formatTotalDuration } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { listeners } from '@/lib/jam';
import { reorderListPerf } from '@/lib/listPerf';
import { useAuthStore } from '@/store/auth';
import { mixSeedOf, SOURCE_FAVORITES, SOURCE_HISTORY, usePlayerStore } from '@/store/player';
import { requestSearchFocus } from '@/lib/tabOrigin';
import { useJam } from '@/store/jam';
import { usePlaylistPicker } from '@/store/playlistPicker';
import { useSavedQueues } from '@/store/savedQueues';
import { useSettings } from '@/store/settings';
import { useToast } from '@/store/toast';
import { colors, fontSize, radius, spacing, themed, useTheme, tracking } from '@/theme';

function SectionHeader({ title, gap }: { title: string; gap?: boolean }) {
  return <Text style={[styles.sectionHeader, gap && styles.sectionGap]}>{title}</Text>;
}

/**
 * The line under the title, which the three kinds of row here all draw the
 * same: the artist, with the advisory badge ahead of it. Either half can be
 * missing, and a song with neither draws nothing at all.
 */
function ArtistLine({ song, pageArtist }: { song: Song; pageArtist?: string }) {
  const explicit = useExplicitBadge(song.explicitStatus);
  const artist = guestsLine(song.artist, song.artists, pageArtist);
  if (!explicit && !artist) return null;
  return (
    <View style={styles.subRow}>
      <ExplicitBadge status={song.explicitStatus} />
      {artist ? (
        <Text style={styles.artist} numberOfLines={1}>
          {artist}
        </Text>
      ) : null}
    </View>
  );
}

/**
 * A row of the queue: the one playing, one behind the cursor or one ahead. All
 * three drag and remove the same way (#157); the state only decides how the row
 * reads and what a tap does.
 */
// Memoised: the cursor moving re-renders the list, and with a long queue
// that was every mounted row rather than the two whose state changed.
const QueueRow = memo(function QueueRow({
  item,
  absIndex,
  state,
  fixed,
  pageArtist,
}: {
  item: Song;
  absIndex: number;
  state: 'previous' | 'current' | 'upcoming';
  /** Stays where it is: no grip and no drag. */
  fixed?: boolean;
  /** The one artist of the whole section, when it has one: rows leave it out. */
  pageArtist?: string;
}) {
  const jumpTo = usePlayerStore((s) => s.jumpTo);
  const removeAt = usePlayerStore((s) => s.removeAt);
  const playNext = usePlayerStore((s) => s.playNext);
  const showListArtwork = useSettings((s) => s.showListArtwork);
  const toast = useToast((s) => s.show);
  const inJam = useJam((s) => s.role !== 'off');
  // Undefined past what the Jam publishes: no votes to show there yet.
  const jamBy = useJam((s) => (state === 'upcoming' ? s.state?.next.find((x) => x[0] === item.id)?.[1] : undefined));
  const addedBy = useAddedBy();
  const t = useT();
  const drag = useReorderableDrag();
  const swipeRef = useRef<SwipeableMethods>(null);
  // Memoised, so it has to ask for a repaint on a theme change itself.
  useTheme();
  const current = state === 'current';

  const remove = async () => {
    // Removing the one playing moves on to the next, which is loud enough on
    // its own and cannot be undone: `removeAt` returns nothing there.
    const undo = await removeAt(absIndex);
    if (undo) toast(t('Removed from queue'), { label: t('Undo'), run: undo });
  };

  const row = (
    <View style={[styles.row, state === 'previous' && styles.previous]}>
      <Pressable
        style={styles.main}
        onPress={current ? undefined : () => jumpTo(absIndex)}
        onLongPress={fixed ? undefined : () => { haptic('medium'); drag(); }}
      >
        {showListArtwork ? (
          <View style={styles.artwork}>
            <Cover uri={songCoverUrl(item, COVER.thumb)} size={44} />
          </View>
        ) : null}
        <View style={styles.info}>
          <Text style={[styles.title, current && { color: colors.accent }]} numberOfLines={1}>
            {item.title}
          </Text>
          {jamBy ? (
            <Text style={styles.artist} numberOfLines={1}>
              {addedBy(jamBy, item)}
            </Text>
          ) : (
            <ArtistLine song={item} pageArtist={pageArtist} />
          )}
        </View>
      </Pressable>

      <View style={styles.actions}>
        {current ? <PlayingBars size={18} /> : null}
        {inJam && jamBy !== undefined ? <VotePill id={item.id} /> : null}
        {fixed ? null : (
          <Pressable
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel={t('Reorder')}
            onPressIn={() => { haptic('medium'); drag(); }}
          >
            <Icon name="reorder-two" size={24} color={colors.textSecondary} />
          </Pressable>
        )}
      </View>
    </View>
  );

  // A song already heard can come round again: a swipe to the right puts it
  // straight after the one playing, as in any other list (#399). Ahead of the
  // cursor it would only be a second copy of what is coming anyway.
  const again = () => {
    haptic('light');
    playNext(item);
    toast(t('Playing next'));
  };

  // A swipe to the left removes the row, with Undo in the toast: what the X
  // beside the grip used to do, without a second control on every row. The
  // strip that peeks out says what letting go will do. Screen readers keep a
  // named action for it, since a swipe is not something they can make.
  return (
    <ReanimatedSwipeable
      ref={swipeRef}
      renderRightActions={() => (
        <View style={styles.removeStrip}>
          <Icon name="trash-outline" size={22} color={colors.onAccent} />
        </View>
      )}
      renderLeftActions={
        state === 'previous'
          ? () => (
              <View style={[styles.removeStrip, styles.againStrip]}>
                <Icon name="play-forward" size={22} color={colors.onAccent} />
              </View>
            )
          : undefined
      }
      dragOffsetFromRightEdge={30}
      dragOffsetFromLeftEdge={30}
      rightThreshold={90}
      leftThreshold={90}
      friction={1}
      overshootRight={false}
      overshootLeft={false}
      onSwipeableWillOpen={(direction) => {
        // The gesture's direction: a swipe to the right arrives as RIGHT.
        if (direction === SwipeDirection.RIGHT) {
          swipeRef.current?.close();
          again();
        } else void remove();
      }}
    >
      <View
        accessible={false}
        accessibilityActions={[
          { name: 'remove', label: t('Remove from queue') },
          ...(state === 'previous' ? [{ name: 'again', label: t('Play next') }] : []),
        ]}
        onAccessibilityAction={(e) => {
          if (e.nativeEvent.actionName === 'remove') void remove();
          else if (e.nativeEvent.actionName === 'again') again();
        }}
      >
        {row}
      </View>
    </ReanimatedSwipeable>
  );
});

export default function QueueScreen() {
  useSettings((s) => s.appFont); // re-render when font changes
  // The queue is a list of songs like any other: centred on a wide screen
  // rather than one name per 1280 points (#131).
  const listPad = useListPadding(spacing.lg);
  const t = useT();
  const lang = useSettings((s) => s.language);
  const router = useRouter();
  const jamRole = useJam((s) => s.role);
  const jamMembers = useJam((s) => s.state?.members);
  const queue = usePlayerStore((s) => s.queue);
  const index = usePlayerStore((s) => s.index);
  const source = usePlayerStore((s) => s.source);
  const mixSeed = usePlayerStore(mixSeedOf);
  const moveTrack = usePlayerStore((s) => s.moveTrack);
  const clearQueue = usePlayerStore((s) => s.clearQueue);
  const radioMode = usePlayerStore((s) => s.radioMode);
  const stopRadio = usePlayerStore((s) => s.stopRadio);
  const restoreFromServer = usePlayerStore((s) => s.restoreFromServer);
  const saveQueueManually = usePlayerStore((s) => s.saveQueueManually);
  // The queue on screen, in the shelf's own terms: what a hand-saved or a
  // deleted queue acts on. Null until the file has been read.
  const liveQueueId = useSavedQueues((s) => s.liveId);
  const removeSavedQueue = useSavedQueues((s) => s.remove);
  // The server's copy is only there for an account with a connection: a local
  // profile has no server, and offline there is nobody to ask.
  const hasServerQueue = useAuthStore((s) => !!s.auth && !s.offline);
  // Subscribed, not read straight off `colors`: a stack keeps this screen
  // mounted while you are elsewhere, so without this it would keep the accent
  // and the appearance it was last painted in.
  const { accent } = useTheme();
  const toast = useToast((s) => s.show);
  // ⋯ menu (imperative: opening/closing doesn't re-render the screen).
  const menuRef = useRef<() => void>(() => {});
  const insets = useSafeAreaInsets();
  // Inside a full-screen modal iOS reports no top inset, and the close
  // button would sit against the edge.
  const topPad = insets.top > 0 ? insets.top : 12;

  /**
   * The list's own pan, handed to it so it can be told to leave sideways moves
   * alone. The library's pan takes any movement as its own, and it sits above
   * the rows: a swipe to remove one never reached the row. Held to vertical
   * travel, it lets a sideways one fail it and go to the row instead, while a
   * drag, which travels up or down, is the same pan as ever.
   */
  const listPan = useMemo(() => Gesture.Pan().activeOffsetY([-10, 10]).failOffsetX([-20, 20]), []);
  const showPrevious = useSettings((s) => s.showPlayedInQueue);
  const current = queue[index] ?? null;
  const upcoming = queue.slice(index + 1);
  /**
   * Where the list starts. With the played ones hidden it is the current song;
   * with them shown it is the whole queue, and then everything behind the
   * cursor is in the list like anything else, which is what lets it be dragged
   * and removed (#157). Its absolute index is its own position, so `start` is
   * all that stands between a list position and a queue one.
   *
   * Not necessarily heard, by the way — jumping forward leaves the skipped ones
   * behind the cursor too, which is why that section isn't called "played".
   */
  const start = showPrevious ? 0 : index;


  // Memoised: `data` changing identity on every render re-renders every row.
  // `redraw`: a drag that ends up moving nothing still needs the list to put the
  // rows back, and it only does that when it is handed new data.
  const [redraw, setRedraw] = useState(0);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const rows = useMemo(() => queue.slice(start), [queue, start, redraw]);
  /**
   * A stable key per queue entry: its id plus which occurrence of that id it is
   * within the WHOLE queue, so the same song twice still gets distinct keys.
   *
   * The position can't be part of it. Every row shifts up when a track ends, so
   * positional keys made React tear down and rebuild every row — and with it
   * every cover, which then faded in from blank. That was the flicker.
   */
  const rowKeys = useMemo(() => {
    const seen = new Map<string, number>();
    return queue.map((s) => {
      const n = seen.get(s.id) ?? 0;
      seen.set(s.id, n + 1);
      return `${s.id}#${n}`;
    });
  }, [queue]);
  const totalSec = upcoming.reduce((acc, s) => acc + (s.duration ?? 0), 0);

  // Source label for the "Next from:" section; favorites/history sentinels
  // are translated (like in the player). Playing a mix that autoplay grew, it
  // is the mix that is announced: the album the queue started as is behind and
  // nothing coming is in it (#65).
  const sourceName = mixSeed
    ? t('Mix of “{name}”', { name: mixSeed.title })
    : source === SOURCE_FAVORITES
      ? t('Favorites')
      : source === SOURCE_HISTORY
        ? t('History')
        : source;
  const contextHeader = sourceName ? t('Next from {name}', { name: sourceName }) : null;
  /**
   * Where a song ahead of the cursor came from, which is what decides its
   * section. In a radio the whole queue is the mix and there is nothing to
   * separate, so nothing carries the mark there either.
   */
  type Kind = 'queued' | 'mix' | 'source';
  const kindOf = (i: number): Kind =>
    queue[i]?.queued ? 'queued' : queue[i]?.fromMix ? 'mix' : 'source';
  /**
   * The artist of everything still to come from the source, when it is one
   * artist (an album, most often): the header already names the record, so
   * the rows under it leave that artist out, as they do on the album itself.
   * A playlist of many artists has none, and its rows keep every name.
   */
  const sourceArtist = useMemo(() => {
    let one: string | undefined;
    for (let i = index + 1; i < queue.length; i++) {
      const s = queue[i];
      if (s.queued || s.fromMix) continue;
      if (!s.artist) return undefined;
      if (one === undefined) one = s.artist;
      else if (one.trim().toLowerCase() !== s.artist.trim().toLowerCase()) return undefined;
    }
    return one;
  }, [queue, index]);

  /**
   * Section header for the row at queue position `abs` (or null).
   *
   * Only the first row of each run gets one, so a header appears exactly where
   * the queue changes hands. Headers live inside the rows, not as items of
   * their own. That's why the list has no `itemLayoutAnimation`: when a track
   * ends every row shifts, the one that carried the header loses it and
   * another grows one, so animating row layout animated rows changing height
   * and read as the list rebuilding itself. Making them real items would mean
   * remapping the drag-to-reorder indices around them.
   */
  const headerFor = (abs: number): string | null => {
    if (abs === start && start < index) return t('Previous::queue');
    if (abs === index) return t('Now playing');
    if (abs < index) return null;
    const kind = kindOf(abs);
    if (abs > index + 1 && kindOf(abs - 1) === kind) return null;
    if (kind === 'queued') {
      // Straight after the current song it is what "Play next" leaves; anywhere
      // further along, what "Add to queue" left at the end (#184).
      return abs === index + 1 ? t('Next in queue') : t('At the end of the queue');
    }
    if (kind === 'mix') {
      // Named after the song it was grown from, which is the one before it.
      return t('Next from {name}', {
        name: t('Mix of “{name}”', { name: queue[abs - 1]?.title ?? '' }),
      });
    }
    return contextHeader;
  };

  /**
   * With the previous ones shown, the screen opens on the current song and
   * they wait above it, a scroll up away (#391): opening at the top meant
   * scrolling past every song already played to get back to the one playing.
   * The list stays hidden until it has got there, so the top never flashes.
   */
  const listRef = useRef<FlatList<Song>>(null);
  const [placed, setPlaced] = useState(() => start >= index);
  /**
   * Getting there exactly takes the rows' heights: a jump by index or offset
   * goes by estimates for the rows not drawn yet and lands short in a long
   * queue. Every row is as tall as its cover, and every section title adds the
   * same, plus the gap above it after the first. So the first two rows, the
   * ones the list draws on opening, give them all: the first carries a title,
   * the second, still behind the cursor, does not (#391).
   */
  const tops = useRef<number[]>([]);
  /**
   * With few songs after the current one the list cannot scroll far enough to
   * put it at the top, and stopping wherever the scroll ends cut the row there
   * in half. Then it stops on the last whole row that fits instead.
   */
  const viewHeight = useRef(0);
  const contentHeight = useRef(0);
  const wholeRow = (offset: number, rowTops: number[]): number => {
    const max = contentHeight.current - viewHeight.current;
    if (!viewHeight.current || !contentHeight.current || offset <= max) return offset;
    let best = 0;
    for (const top of rowTops) if (top <= max && top > best) best = top;
    return best;
  };
  const [sizes, setSizes] = useState<{ first: number; plain: number } | null>(null);
  const ahead = index - start;
  /** Placed once: a later re-layout of the first rows (a text size or theme
   *  change) must not snap the list back to the current song. */
  const placing = useRef(false);
  const placeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (placeTimer.current) clearTimeout(placeTimer.current);
  }, []);
  const measured = (abs: number, height: number) => {
    if (sizes || placing.current || abs > 1) return;
    tops.current[abs] = height;
    const [first, plain] = tops.current;
    if (!first) return;
    if (ahead === 1) {
      // The second row is the current one: it starts right under the first.
      const to = () =>
        listRef.current?.scrollToOffset({ offset: wholeRow(first, [0, first]), animated: false });
      placing.current = true;
      to();
      // Again once the list knows its own height and its content's.
      placeTimer.current = setTimeout(() => {
        to();
        requestAnimationFrame(() => setPlaced(true));
      }, 80);
    } else if (plain) setSizes({ first, plain });
  };
  // Where each row starts. Kept after the list is placed: without it the list
  // goes back to guessing where the rows it has not drawn are, and the guess
  // moves the rows on screen away from where the jump put them.
  const layout = (() => {
    if (!sizes) return null;
    const title = sizes.first - sizes.plain;
    const offsets: number[] = [];
    const lengths: number[] = [];
    let at = 0;
    for (let rel = 0; rel < rows.length; rel++) {
      const abs = start + rel;
      const titled = abs === start || abs === index || headerFor(abs) != null;
      const length = sizes.plain + (titled ? title + (abs !== start ? spacing.lg : 0) : 0);
      offsets.push(at);
      lengths.push(length);
      at += length;
    }
    return { offsets, lengths };
  })();
  const target = layout?.offsets[ahead];
  // For the effect below, which runs once per target and not on every render.
  const rowTops = useRef<number[]>([]);
  useEffect(() => {
    rowTops.current = layout?.offsets ?? [];
  });
  useEffect(() => {
    if (target == null || placed) return;
    const to = () =>
      listRef.current?.scrollToOffset({ offset: wholeRow(target, rowTops.current), animated: false });
    to();
    // Once more after the rows there are drawn, then it shows.
    const id = setTimeout(() => {
      to();
      requestAnimationFrame(() => setPlaced(true));
    }, 80);
    return () => clearTimeout(id);
  }, [target, placed]);

  // The title is centred over the whole bar, so it has to stay clear of the
  // icons on both sides: as much room on the left as the right side takes,
  // or a long word slides under them (#232).
  const following = jamRole === 'guest';
  const rightIcons = following ? 1 : (radioMode ? 1 : 0) + (upcoming.length > 0 ? 1 : 0) + (queue.length > 0 ? 1 : 0);
  const titleInset =
    spacing.lg + Math.max(1, rightIcons) * HEADER_ACTION_W + Math.max(0, rightIcons - 1) * spacing.sm;

  return (
    <View style={[styles.safe, { paddingTop: topPad, paddingBottom: insets.bottom }]}>
      <View style={styles.header}>
        <Pressable
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel={t('Close')}
          onPress={() => router.back()}
        >
          <Icon name="chevron-down" size={28} color={colors.text} />
        </Pressable>
        <View
          style={[styles.headerCenter, { left: titleInset, right: titleInset }]}
          pointerEvents="none"
        >
          <Text
            style={styles.headerTitle}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.75}
          >
            {t('Queue')}
          </Text>
          {jamRole !== 'off' ? (
            <Text style={styles.headerSub} numberOfLines={1}>
              {t('{count} listening', { count: listeners(jamMembers) || 1 })}
            </Text>
          ) : upcoming.length > 0 && totalSec > 0 ? (
            <Text style={styles.headerSub} numberOfLines={1}>
              {songsLabel(upcoming.length, lang)} · {formatTotalDuration(totalSec)}
            </Text>
          ) : null}
        </View>
        <View style={styles.headerRight}>
          {/* That this icon EXISTS is the warning that radio is still extending the
              queue; tapping it stops it. No icon without radio, so it's not in the
              way. It's a button, not a toggle: one that disappears on turning off
              couldn't be turned back on. To resume, you start another mix. */}
          {following ? <JamAvatars users={(jamMembers ?? []).map((m) => m.user)} size={24} max={3} /> : null}
          {radioMode && !following ? (
            <Pressable
              style={styles.headerAction}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel={t('Stop the mix')}
              onPress={() => {
                stopRadio();
                toast(t("The mix won't grow any further"));
              }}
            >
              <Icon name="sparkles" size={22} color={accent} />
            </Pressable>
          ) : null}
          {upcoming.length > 0 && !following ? (
            <Pressable
              style={styles.headerAction}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel={t('Clear queue')}
              onPress={() => {
                // At once, with Undo in the toast rather than a question first:
                // the toast offers the same way back after the fact.
                const undo = clearQueue();
                if (undo) toast(t('Queue cleared'), { label: t('Undo'), run: undo });
              }}
            >
              <Icon name="trash-outline" size={22} color={colors.textSecondary} />
            </Pressable>
          ) : null}
          {queue.length > 0 && !following ? (
            <Pressable
              style={styles.headerAction}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel={t('More options')}
              onPress={() => menuRef.current()}
            >
              <Icon name="ellipsis-horizontal" size={22} color={colors.text} />
            </Pressable>
          ) : null}
        </View>
      </View>

      {jamRole === 'lead' ? <JamPending /> : null}
      {following ? (
        <JamGuestQueue padding={listPad} />
      ) : current ? (
        <ReorderableList
          {...reorderListPerf}
          ref={listRef}
          style={!placed && { opacity: 0 }}
          getItemLayout={
            layout
              ? (_: unknown, i: number) => ({
                  length: layout.lengths[i] ?? 0,
                  offset: layout.offsets[i] ?? 0,
                  index: i,
                })
              : undefined
          }
          panGesture={listPan}
          data={rows}
          // The cursor is not in `data`: without this, advancing a track would
          // leave the accent and the speaker on the row that just ended.
          extraData={index}
          keyExtractor={(item, i) => rowKeys[start + i] ?? `${item.id}-${i}`}
          renderItem={({ item, index: rel }) => {
            const abs = start + rel;
            const header = headerFor(abs);
            return (
              <View
                style={styles.cell}
                onLayout={sizes ? undefined : (e) => measured(abs, e.nativeEvent.layout.height)}
              >
                {/* No gap above the first one: it is already at the top. */}
                {header ? <SectionHeader title={header} gap={abs !== start} /> : null}
                <QueueRow
                  item={item}
                  absIndex={abs}
                  pageArtist={abs > index && kindOf(abs) === 'source' ? sourceArtist : undefined}
                  // Moving it down would put the ones it passes behind it, hidden.
                  fixed={abs === index && !showPrevious}
                  state={abs === index ? 'current' : abs < index ? 'previous' : 'upcoming'}
                />
              </View>
            );
          }}
          onReorder={({ from, to }: ReorderableListReorderEvent) => {
            // With the played ones hidden, above the current song is out of
            // sight: a song left there would seem deleted, so it goes next (#414).
            const dest = Math.max(start + to, showPrevious ? 0 : index + 1);
            if (dest === start + from) setRedraw((n) => n + 1);
            else moveTrack(start + from, dest);
          }}
          onLayout={(e) => {
            viewHeight.current = e.nativeEvent.layout.height;
          }}
          onContentSizeChange={(_w: number, h: number) => {
            contentHeight.current = h;
          }}
          contentContainerStyle={[styles.list, { paddingHorizontal: listPad }, jamRole !== 'off' && { paddingBottom: 80 }]}
        />
      ) : (
        <View style={styles.emptyWrap}>
          <EmptyState
            icon="list-outline"
            title={t('The queue is empty.')}
            subtitle={t('Play a song or album to start the queue.')}
            // Empty is exactly when the queue left on another player is worth
            // bringing over, and the ⋯ menu that offers it only shows with a
            // queue (#248 made this screen reachable without one).
            action={
              hasServerQueue
                ? {
                    label: t("Get the server's queue"),
                    onPress: () =>
                      void restoreFromServer(true).then((found) => {
                        if (!found) toast(t('The server has no saved queue'));
                      }),
                  }
                : undefined
            }
          />
        </View>
      )}

      {jamRole !== 'off' ? (
        <Pressable
          style={({ pressed }) => [
            styles.addSongs,
            { backgroundColor: accent, bottom: insets.bottom + spacing.lg },
            pressed && { opacity: 0.8 },
          ]}
          accessibilityRole="button"
          onPress={() => {
            requestSearchFocus();
            router.dismissTo('/(tabs)/search');
          }}
        >
          <Icon name="add" size={20} color={colors.onAccent} />
          <Text style={styles.addSongsText}>{t('Add songs')}</Text>
        </Pressable>
      ) : null}

      <SheetModal openRef={menuRef}>
        {(close) => (
          <>
            {/* Only the tracks the server can name go into a playlist: an
                episode's id means nothing to it, and so does a station's: its
                id belongs to the station list. `canGoIntoPlaylist` is the rule
                the heart's hold and the song menu read as well, and when the
                queue holds nothing else, the action is not offered. */}
            {queue.some(canGoIntoPlaylist) ? (
              <Pressable
                style={({ pressed }) => [styles.action, pressed && { opacity: 0.6 }]}
                onPress={() => {
                  close();
                  const server = usePlayerStore
                    .getState()
                    .queue
                    .filter(canGoIntoPlaylist);
                  usePlaylistPicker.getState().open(server);
                }}
              >
                <Icon name="add" size={24} color={colors.text} />
                <Text style={styles.actionText}>{t('Add to a playlist')}</Text>
              </Pressable>
            ) : null}
            {/* The queue is pushed to the server as it changes, but what comes
                back is only read when this device has none of its own: the copy
                here is the faithful one and replacing it behind somebody's back
                is not a thing to do on its own. This is that decision, taken by
                hand — the queue left on another player, brought over. */}
            {hasServerQueue ? (
              <Pressable
                style={({ pressed }) => [styles.action, pressed && { opacity: 0.6 }]}
                onPress={() => {
                  close();
                  void restoreFromServer(true).then((found) => {
                    toast(found ? t('Queue brought over') : t('The server has no saved queue'));
                  });
                }}
              >
                <Icon name="cloud-download-outline" size={24} color={colors.text} />
                <Text style={styles.actionText}>{t("Get the server's queue")}</Text>
              </Pressable>
            ) : null}
            {/* Keeps the queue that is on screen by hand. The queues that were
                listened to enter the shelf on their own and are swept away as
                ten newer ones arrive; this one is not. */}
            {queue.length > 0 ? (
              <Pressable
                style={({ pressed }) => [styles.action, pressed && { opacity: 0.6 }]}
                onPress={() => {
                  close();
                  saveQueueManually();
                  toast(t('Queue saved'));
                }}
              >
                <Icon name="save-outline" size={24} color={colors.text} />
                <Text style={styles.actionText}>{t('Save queue')}</Text>
              </Pressable>
            ) : null}
            {/* Forgets the queue that is on screen from the shelf. The songs
                keep playing and stay where they are; the row of them on Home is
                what goes, and it comes back with one tap on «Undo». */}
            {liveQueueId ? (
              <Pressable
                style={({ pressed }) => [styles.action, pressed && { opacity: 0.6 }]}
                onPress={() => {
                  const undo = removeSavedQueue(liveQueueId);
                  close();
                  if (undo) toast(t('Queue removed'), { label: t('Undo'), run: undo });
                }}
              >
                {/* Not the bin: that one is Clear queue, in the header, and the
                    two read as the same thing. This only takes it off Home. */}
                <Icon name="bookmark-outline" size={24} color={colors.text} />
                <Text style={styles.actionText}>{t('Remove from saved queues')}</Text>
              </Pressable>
            ) : null}
          </>
        )}
      </SheetModal>
    </View>
  );
}

/** Width of each icon button in the bar, which the centred title keeps clear of. */
const HEADER_ACTION_W = 28;

const styles = themed((colors) => ({
  safe: { flex: 1, backgroundColor: colors.background },
  // ⋯ menu row (same look as the playlist / media menu).
  action: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, paddingVertical: spacing.md },
  actionText: { color: colors.text, fontSize: fontSize.md },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  // Absolute and centered over the bar: as a flex child it would shift off
  // center when right-side icons appear/disappear (`space-between` distributes
  // among all children). Uses pointerEvents="none" to not eat their touches.
  headerCenter: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  headerAction: { width: HEADER_ACTION_W, alignItems: 'center' },
  headerTitle: { color: colors.text, fontSize: fontSize.lg, letterSpacing: tracking.heading, fontWeight: '500' },
  headerSub: { color: colors.textSecondary, fontSize: fontSize.xs, marginTop: 2 },
  list: { flexGrow: 1, paddingBottom: spacing.sm },
  addSongs: {
    position: 'absolute',
    alignSelf: 'center',
    height: 46,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.xl,
    borderRadius: radius.pill,
  },
  addSongsText: { color: colors.onAccent, fontSize: fontSize.md, fontWeight: '500' },
  emptyWrap: { flex: 1, justifyContent: 'center' },
  sectionHeader: {
    color: colors.textSecondary,
    fontSize: fontSize.sm,
    fontWeight: '500',
    marginBottom: spacing.sm,
  },
  sectionGap: { marginTop: spacing.lg },
  cell: { backgroundColor: colors.background },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.sm,
    // Opaque background so the dragged row covers the others while passing.
    backgroundColor: colors.background,
  },
  // Rows behind the cursor: dimmed to read as "past" without disappearing.
  previous: { opacity: 0.55 },
  main: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  artwork: { width: 44, height: 44 },
  info: { flex: 1 },
  title: { color: colors.text, fontSize: fontSize.md },
  // The line's own gap moved up to the row, so badge and name sit on the same
  // middle; `flexShrink` keeps a long name from pushing the badge off the row.
  subRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },
  artist: { color: colors.textSecondary, fontSize: fontSize.xs, flexShrink: 1 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  removeStrip: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'flex-end',
    paddingHorizontal: spacing.lg,
    backgroundColor: colors.accent,
  },
  againStrip: { alignItems: 'flex-start' },
}));
