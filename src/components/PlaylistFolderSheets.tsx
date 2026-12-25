/**
 * The sheets of the playlist folders, mounted once in the root: a folder's
 * menu, where to move a playlist, and which ones to put in a folder.
 */
import { useQuery } from '@tanstack/react-query';
import { useMemo, useState, type ReactNode } from 'react';
import {
  FlatList,
  Pressable,
  ScrollView,
  Text,
  useWindowDimensions,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { GestureDetector, type GestureType } from 'react-native-gesture-handler';

import { COVER, coverArtUrl, getPlaylists, type Playlist } from '@/api/data';
import { Cover } from '@/components/Cover';
import { Dialog } from '@/components/Dialog';
import { FolderArt } from '@/components/FolderArt';
import Icon from '@/components/Icon';
import { Grabber, SheetModal } from '@/components/SheetModal';
import { playlistsLabel, songsLabel, useT } from '@/i18n';
import { useDownloadMessage } from '@/hooks/useDownloadMessage';
import { folderParts, songsOf, type FolderPart } from '@/lib/folderSongs';
import { haptic } from '@/lib/haptics';
import { byCodepoint } from '@/lib/librarySort';
import { folderOf, type PlaylistFolder } from '@/lib/playlistFolders';
import { useAuthStore } from '@/store/auth';
import { useDownloads } from '@/store/downloads';
import { MAX_PINS, usePins } from '@/store/pins';
import { usePlayerStore } from '@/store/player';
import { useFolderSheet, usePlaylistFolders } from '@/store/playlistFolders';
import { useSettings } from '@/store/settings';
import { useToast } from '@/store/toast';
import { colors, fontSize, radius, spacing, themed, useTheme } from '@/theme';

/** The playlists of a folder that the server still has. */
export function usePlaylistsIn(): (folder: PlaylistFolder) => Playlist[] {
  const canFetch = useAuthStore((s) => !!s.auth || s.offline);
  const { data } = useQuery({ queryKey: ['playlists'], queryFn: () => getPlaylists(), enabled: canFetch });
  const byId = new Map((data ?? []).map((p) => [p.id, p]));
  return (folder) => folder.playlists.flatMap((id) => byId.get(id) ?? []);
}

function Row({
  art,
  title,
  sub,
  checked,
  role = 'button',
  onPress,
}: {
  art: ReactNode;
  title: string;
  sub?: string;
  checked?: boolean;
  role?: 'button' | 'checkbox' | 'radio';
  onPress: () => void;
}) {
  return (
    <Pressable
      style={({ pressed }) => [styles.row, pressed && { opacity: 0.6 }]}
      accessibilityRole={role}
      accessibilityState={role === 'button' ? undefined : { checked: !!checked }}
      onPress={onPress}
    >
      {art}
      <View style={styles.body}>
        <Text style={styles.name} numberOfLines={1}>
          {title}
        </Text>
        {sub ? (
          <Text style={styles.sub} numberOfLines={1}>
            {sub}
          </Text>
        ) : null}
      </View>
      {checked ? <Icon name="checkmark" size={22} color={colors.accent} /> : null}
    </Pressable>
  );
}

function IconBox({ name }: { name: 'add' | 'exit-outline' }) {
  return (
    <View style={styles.iconBox}>
      <Icon name={name} size={24} color={colors.text} />
    </View>
  );
}

type OnScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => void;

/** A title and a list under it, each with its own drag (see `PlaylistPickerSheet`). */
function ListSheet({
  title,
  makePan,
  children,
}: {
  title: string;
  makePan: () => GestureType;
  /** The rows, or a list of its own that reports its scroll. */
  children: ReactNode | ((onScroll: OnScroll) => ReactNode);
}) {
  const [atTop, setAtTop] = useState(true);
  const { height } = useWindowDimensions();
  const onScroll: OnScroll = (e) => setAtTop(e.nativeEvent.contentOffset.y <= 0);
  return (
    <>
      <GestureDetector gesture={makePan()}>
        <View>
          <Grabber />
          <Text style={styles.title} numberOfLines={1}>
            {title}
          </Text>
        </View>
      </GestureDetector>
      <GestureDetector gesture={makePan().enabled(atTop)}>
        <View style={{ maxHeight: height * 0.55 }}>
          {typeof children === 'function' ? (
            children(onScroll)
          ) : (
            <ScrollView scrollEventThrottle={16} onScroll={onScroll}>
              {children}
            </ScrollView>
          )}
        </View>
      </GestureDetector>
    </>
  );
}

function MoveSheet({ playlist }: { playlist: Playlist }) {
  const t = useT();
  const lang = useSettings((s) => s.language);
  const toast = useToast((s) => s.show);
  const closeNow = useFolderSheet((s) => s.close);
  const folders = usePlaylistFolders((s) => s.folders);
  const { move, create } = usePlaylistFolders.getState();
  const [naming, setNaming] = useState(false);
  const listsIn = usePlaylistsIn();
  const current = folderOf(folders, playlist.id);
  return (
    <SheetModal
      visible
      onClosed={closeNow}
      sheetDrag={false}
      overSheet={(close) => (
        <Dialog
          visible={naming}
          title={t('New folder')}
          input={{ placeholder: t('Folder name') }}
          confirmLabel={t('Create')}
          onCancel={() => setNaming(false)}
          onConfirm={(name) => {
            setNaming(false);
            if (!name.trim()) return;
            create(name.trim(), playlist.id);
            toast(t('Moved to “{name}”', { name: name.trim() }));
            close();
          }}
        />
      )}
    >
      {(close, makePan) => (
        <ListSheet title={t('Move “{name}” to', { name: playlist.name })} makePan={makePan}>
          <Row art={<IconBox name="add" />} title={t('New folder')} onPress={() => setNaming(true)} />
          {[...folders]
            .sort((a, b) => byCodepoint(a.name, b.name))
            .map((f) => (
              <Row
                key={f.id}
                role="radio"
                checked={f.id === current?.id}
                art={<FolderArt id={f.id} playlists={listsIn(f)} size={48} />}
                title={f.name}
                sub={playlistsLabel(listsIn(f).length, lang)}
                onPress={() => {
                  if (f.id !== current?.id) {
                    move(playlist.id, f.id);
                    toast(t('Moved to “{name}”', { name: f.name }));
                  }
                  close();
                }}
              />
            ))}
          {current ? (
            <Row
              art={<IconBox name="exit-outline" />}
              title={t('Take out of “{name}”', { name: current.name })}
              onPress={() => {
                move(playlist.id, null);
                toast(t('Back in your library'));
                close();
              }}
            />
          ) : null}
        </ListSheet>
      )}
    </SheetModal>
  );
}

function AddSheet({ folderId }: { folderId: string }) {
  const t = useT();
  const lang = useSettings((s) => s.language);
  const closeNow = useFolderSheet((s) => s.close);
  const folders = usePlaylistFolders((s) => s.folders);
  const move = usePlaylistFolders((s) => s.move);
  const canFetch = useAuthStore((s) => !!s.auth || s.offline);
  const { data } = useQuery({ queryKey: ['playlists'], queryFn: () => getPlaylists(), enabled: canFetch });
  const lists = useMemo(() => [...(data ?? [])].sort((a, b) => byCodepoint(a.name, b.name)), [data]);
  return (
    <SheetModal visible onClosed={closeNow} sheetDrag={false}>
      {(_close, makePan) => (
        <ListSheet title={t('Playlists in this folder')} makePan={makePan}>
          {(onScroll) => (
            <FlatList
              data={lists}
              extraData={folders}
              keyExtractor={(p) => p.id}
              initialNumToRender={12}
              scrollEventThrottle={16}
              onScroll={onScroll}
              renderItem={({ item: p }) => {
                const where = folderOf(folders, p.id);
                const here = where?.id === folderId;
                return (
                  <Row
                    role="checkbox"
                    checked={here}
                    art={<Cover uri={coverArtUrl(p.coverArt ?? p.id, COVER.thumb)} size={48} />}
                    title={p.name}
                    sub={where && !here ? t('In “{name}”', { name: where.name }) : songsLabel(p.songCount ?? 0, lang)}
                    onPress={() => {
                      haptic('light');
                      move(p.id, here ? null : folderId);
                    }}
                  />
                );
              }}
              ListEmptyComponent={data ? <Text style={styles.none}>{t('No playlists yet')}</Text> : null}
            />
          )}
        </ListSheet>
      )}
    </SheetModal>
  );
}

function MenuSheet({ folder }: { folder: PlaylistFolder }) {
  const t = useT();
  const lang = useSettings((s) => s.language);
  const toast = useToast((s) => s.show);
  const { open, close: closeNow } = useFolderSheet.getState();
  const [naming, setNaming] = useState(false);
  const pinned = usePins((s) => !!s.pins[`folder:${folder.id}`]);
  const lists = usePlaylistsIn()(folder);
  const offline = useAuthStore((s) => s.offline);
  // What Download would fetch, while the dialog asks.
  const [parts, setParts] = useState<FolderPart[] | null>(null);
  const pending = useMemo(() => songsOf(parts ?? []), [parts]);
  const downloadMsg = useDownloadMessage(pending);
  const failed = () => toast(t("Couldn't complete the action"));
  const queue = async (where: 'next' | 'end') => {
    try {
      const songs = songsOf(await folderParts(lists));
      if (songs.length === 0) return;
      usePlayerStore.getState().queueMany(songs, where);
      toast(where === 'next' ? t('Playing next') : t('Added to queue'));
    } catch {
      failed();
    }
  };
  const action = (icon: Parameters<typeof Icon>[0]['name'], label: string, onPress: () => void) => (
    <Pressable
      accessibilityRole="button"
      style={({ pressed }) => [styles.action, pressed && { opacity: 0.6 }]}
      onPress={onPress}
    >
      <Icon name={icon} size={24} color={colors.text} />
      <Text style={styles.name}>{label}</Text>
    </Pressable>
  );
  return (
    <SheetModal
      visible
      onClosed={closeNow}
      overSheet={(close) => (
        <>
          <Dialog
            visible={naming}
            title={t('Rename folder')}
            input={{ placeholder: t('Folder name'), initialValue: folder.name }}
            confirmLabel={t('Save')}
            onCancel={() => setNaming(false)}
            onConfirm={(name) => {
              setNaming(false);
              if (name.trim()) usePlaylistFolders.getState().rename(folder.id, name.trim());
              close();
            }}
          />
          <Dialog
            visible={!!parts}
            title={t('Download “{name}”?', { name: folder.name })}
            message={downloadMsg.message}
            confirmLabel={t('Download')}
            onCancel={() => setParts(null)}
            onConfirm={() => {
              // Each as its own download: they stay playlists offline too.
              const { downloadPlaylist } = useDownloads.getState();
              for (const p of parts ?? []) void downloadPlaylist(p.playlist, p.songs);
              setParts(null);
              close();
              toast(t('Downloading…'));
            }}
          />
        </>
      )}
    >
      {(close) => (
        <>
          <View style={styles.row}>
            <FolderArt id={folder.id} playlists={lists} size={48} />
            <View style={styles.body}>
              <Text style={styles.name} numberOfLines={1}>
                {folder.name}
              </Text>
              <Text style={styles.sub}>{playlistsLabel(lists.length, lang)}</Text>
            </View>
          </View>
          <View style={styles.divider} />
          {lists.length > 0 ? (
            <>
              {action('play-forward-outline', t('Play next'), () => {
                close();
                void queue('next');
              })}
              {action('list-outline', t('Add to queue'), () => {
                close();
                void queue('end');
              })}
              {offline
                ? null
                : action('download-outline', t('Download'), () => void folderParts(lists).then(setParts, failed))}
            </>
          ) : null}
          {action('add', t('Choose playlists'), () => close(() => open({ kind: 'add', folderId: folder.id })))}
          {action('create-outline', t('Rename'), () => setNaming(true))}
          {action(pinned ? 'pin' : 'pin-outline', pinned ? t('Unpin') : t('Pin to top'), () => {
            const ok = usePins.getState().toggle(`folder:${folder.id}`);
            close();
            if (!ok) toast(t('You can pin up to {n} items.', { n: MAX_PINS }));
          })}
          {/* Nothing is lost: the playlists go back to the library, and Undo
              brings the folder back. */}
          {action('trash-outline', t('Delete folder'), () =>
            close(() => {
              const undo = usePlaylistFolders.getState().remove(folder.id);
              usePins.getState().unpin(`folder:${folder.id}`);
              toast(t('Folder deleted. Its playlists are in your library.'), {
                label: t('Undo'),
                run: () => {
                  undo();
                  if (pinned && !usePins.getState().pins[`folder:${folder.id}`]) {
                    usePins.getState().toggle(`folder:${folder.id}`);
                  }
                },
              });
            }),
          )}
        </>
      )}
    </SheetModal>
  );
}

export function PlaylistFolderSheets() {
  useTheme();
  const sheet = useFolderSheet((s) => s.sheet);
  const folders = usePlaylistFolders((s) => s.folders);
  if (!sheet) return null;
  if (sheet.kind === 'move') return <MoveSheet key={`move:${sheet.playlist.id}`} playlist={sheet.playlist} />;
  const folder = folders.find((f) => f.id === sheet.folderId);
  if (!folder) return null;
  return sheet.kind === 'add' ? <AddSheet key="add" folderId={folder.id} /> : <MenuSheet key="menu" folder={folder} />;
}

const styles = themed((colors) => ({
  title: { color: colors.text, fontSize: fontSize.md, fontWeight: '500', paddingBottom: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.sm },
  body: { flex: 1, minWidth: 0 },
  name: { color: colors.text, fontSize: fontSize.md },
  sub: { color: colors.textSecondary, fontSize: fontSize.xs, marginTop: 2 },
  none: { color: colors.textMuted, fontSize: fontSize.md, paddingVertical: spacing.lg },
  iconBox: {
    width: 48,
    height: 48,
    borderRadius: radius.md,
    backgroundColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  divider: { height: 1, backgroundColor: colors.border, marginVertical: spacing.sm },
  action: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, paddingVertical: spacing.md },
}));
