/**
 * The account at the top of Settings, drawn like the head of an album page:
 * the picture, the name, one line of where and one of how much, on a wash of
 * the picture's own colour. The name opens the other profiles; the rest of
 * the card opens this profile's page.
 */
import { useQuery } from '@tanstack/react-query';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useRef } from 'react';
import { Pressable, Text, View } from 'react-native';

import { localInfo } from '@/api/data';
import { getScanStatus } from '@/api/backend';
import { userImageUrl } from '@/api/jellyfin';
import { serverVersion } from '@/api/subsonic';
import Icon from '@/components/Icon';
import { ProfileAvatar } from '@/components/ProfileAvatar';
import { ProfileSwitcherSheet } from '@/components/ProfileSwitcherSheet';
import { tintForMode, useCoverTint } from '@/hooks/useDominantColor';
import { useT } from '@/i18n';
import { formatCount } from '@/lib/format';
import { serverName } from '@/lib/serverLogo';
import { useAuthStore } from '@/store/auth';
import { avatarKey, useAvatars } from '@/store/avatars';
import { anyDownloads, useDownloads } from '@/store/downloads';
import { useSettings } from '@/store/settings';
import { useToast } from '@/store/toast';
import { colors, fontSize, radius, spacing, themed, useTheme, useThemeMode } from '@/theme';

export function ProfileCard() {
  const t = useT();
  const router = useRouter();
  const { accent } = useTheme();
  const mode = useThemeMode();
  const language = useSettings((s) => s.language);
  const auth = useAuthStore((s) => s.auth);
  const offline = useAuthStore((s) => s.offline);
  const goOnline = useAuthStore((s) => s.goOnline);
  const goOffline = useAuthStore((s) => s.goOffline);
  const toast = useToast((s) => s.show);
  const switcher = useRef<() => void>(() => {});

  const local = offline && !auth;
  const serverOffline = offline && !!auth;
  // Only offer going offline with something to listen to there. Before the
  // catalog is read an empty map means "not known yet", so the button stays.
  const hasDownloads = useDownloads((s) => !s.hydrated || anyDownloads(s));
  const downloaded = useDownloads((s) => Object.keys(s.files).length);

  const { data: scan } = useQuery({
    queryKey: ['scanStatus'],
    queryFn: () => getScanStatus(auth!),
    enabled: !!auth && !offline,
  });
  const { data: info } = useQuery({ queryKey: ['localInfo'], queryFn: () => localInfo(), enabled: local });
  const songs = local ? info?.songs : scan?.count;

  // The wash: the photo's colour, the server's picture on Jellyfin, else the
  // accent the initial sits on. Offline it goes grey with the avatar.
  const key = avatarKey(auth);
  const photo = useAvatars((s) => s.photos[key]);
  const picture = photo ?? (auth?.serverType === 'jellyfin' ? userImageUrl(auth, 96) : undefined);
  const read = useCoverTint(picture);
  const wash = serverOffline
    ? colors.surfaceHighlight
    : picture && read.known && read.color !== colors.surfaceHighlight
      ? read.color
      : tintForMode(accent, mode);

  const name = local ? t('Local profile') : auth?.username ?? '—';
  const version = auth && auth.serverType === 'navidrome' ? serverVersion(auth) : undefined;
  const where = auth ? (version ? `${serverName(auth.serverType)} ${version}` : serverName(auth.serverType)) : null;
  const status = local ? t('Music on your device') : serverOffline ? t('Offline') : t('Connected');
  // Offline the server's count is only a memory: what can be played is what is downloaded.
  const counts = [
    songs && !serverOffline ? `${formatCount(songs, language)} ${t('songs')}` : null,
    !local ? `${formatCount(downloaded, language)} ${t('downloaded')}` : null,
  ]
    .filter(Boolean)
    .join('  ·  ');

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={auth ? t('Profile') : undefined}
      disabled={!auth}
      onPress={() => router.push('/settings/profile')}
      style={({ pressed }) => [styles.card, pressed && { opacity: 0.85 }]}
    >
      <LinearGradient
        colors={[wash, colors.surface]}
        locations={[0, 0.9]}
        style={StyleAbsolute}
        pointerEvents="none"
      />
      <View style={styles.head}>
        <ProfileAvatar
          photoKey={key}
          name={local ? undefined : auth?.username}
          serverType={auth?.serverType}
          size={60}
          dim={serverOffline}
          auth={auth}
          ringColor={wash}
        />
        <View style={styles.flex}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('Switch profile')}
            hitSlop={8}
            style={({ pressed }) => [styles.nameRow, pressed && { opacity: 0.6 }]}
            onPress={() => switcher.current()}
          >
            <Text style={styles.name} numberOfLines={1}>
              {name}
            </Text>
            <Icon name="chevron-down" size={18} color={colors.text} />
          </Pressable>
          <View style={styles.statusLine}>
            {where ? (
              <Text style={styles.status} numberOfLines={1}>
                {where}
                {'  ·  '}
              </Text>
            ) : null}
            {auth ? (
              <View style={[styles.dot, { backgroundColor: serverOffline ? colors.textMuted : accent }]} />
            ) : null}
            <Text style={styles.status} numberOfLines={1}>
              {status}
            </Text>
          </View>
        </View>
      </View>

      {counts ? <Text style={styles.counts}>{counts}</Text> : null}

      {auth ? (
        <View style={styles.actions}>
          {serverOffline || hasDownloads ? (
            <Pressable
              accessibilityRole="button"
              hitSlop={10}
              style={({ pressed }) => [styles.action, pressed && { opacity: 0.6 }]}
              onPress={() => {
                if (serverOffline) {
                  void goOnline();
                } else {
                  void goOffline(false);
                  toast(t('Offline'));
                }
                router.replace('/(tabs)');
              }}
            >
              <Icon
                name={serverOffline ? 'cloud-outline' : 'cloud-offline-outline'}
                size={20}
                color={colors.text}
              />
              <Text style={styles.actionText}>{serverOffline ? t('Go online') : t('Go offline')}</Text>
            </Pressable>
          ) : null}
          <View style={styles.flex} />
          <Icon name="chevron-forward" size={20} color={colors.textSecondary} />
        </View>
      ) : null}

      <ProfileSwitcherSheet openRef={switcher} />
    </Pressable>
  );
}

const StyleAbsolute = { position: 'absolute' as const, top: 0, left: 0, right: 0, bottom: 0 };

const styles = themed((colors) => ({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    overflow: 'hidden',
    padding: spacing.lg,
    gap: spacing.md,
    marginBottom: spacing.lg,
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flex: { flex: 1 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start' },
  name: { color: colors.text, fontSize: fontSize.lg, fontWeight: '700', flexShrink: 1 },
  statusLine: { flexDirection: 'row', alignItems: 'center', marginTop: 4 },
  status: { color: colors.textSecondary, fontSize: fontSize.sm, flexShrink: 1 },
  dot: { width: 8, height: 8, borderRadius: 4, marginRight: 6 },
  counts: { color: colors.textSecondary, fontSize: fontSize.sm },
  actions: { flexDirection: 'row', alignItems: 'center' },
  action: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 32 },
  actionText: { color: colors.text, fontSize: fontSize.sm, fontWeight: '500' },
}));
