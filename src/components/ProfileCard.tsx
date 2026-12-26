/**
 * The account at the top of Settings: who and where, a few numbers, and the
 * two things done to a profile from here (switch it, take it offline).
 * Tapping the head opens the profile page with its addresses and library, and
 * a number the songs it counts.
 */
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useMemo, useRef } from 'react';
import { Pressable, Text, View } from 'react-native';

import { localInfo } from '@/api/data';
import { serverVersion } from '@/api/subsonic';
import Icon from '@/components/Icon';
import { ProfileAvatar } from '@/components/ProfileAvatar';
import { ProfileSwitcherSheet } from '@/components/ProfileSwitcherSheet';
import { useServerSongs } from '@/hooks/useServerSongs';
import { useT } from '@/i18n';
import { formatCount } from '@/lib/format';
import { serverName } from '@/lib/serverLogo';
import { useAuthStore } from '@/store/auth';
import { avatarKey } from '@/store/avatars';
import { anyDownloads, countSongs, useDownloads } from '@/store/downloads';
import { useSettings } from '@/store/settings';
import { useToast } from '@/store/toast';
import { colors, fontSize, radius, spacing, themed, useTheme } from '@/theme';

export function ProfileCard() {
  const t = useT();
  const router = useRouter();
  useTheme();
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
  const files = useDownloads((s) => s.files);
  const downloaded = useMemo(() => countSongs(files), [files]);

  const server = useServerSongs(!offline);
  const { data: info } = useQuery({
    queryKey: ['localInfo'],
    queryFn: () => localInfo(),
    enabled: local,
  });
  const songs = local ? info?.songs : server.songs;

  const name = local ? t('Local profile') : (auth?.username ?? '—');
  const version = auth && auth.serverType === 'navidrome' ? serverVersion(auth) : undefined;
  // Connected is the normal case and says nothing; only the exception is shown.
  const status = !auth
    ? t('Music on your device')
    : [
        version ? `${serverName(auth.serverType)} ${version}` : serverName(auth.serverType),
        serverOffline ? t('Offline') : null,
      ]
        .filter(Boolean)
        .join('  ·  ');

  const stats = [
    // Offline the server's count is only a memory: what can be played is what is downloaded.
    songs && !serverOffline ? { value: formatCount(songs, language), label: t('songs'), href: '/browse/songs' } : null,
    !local ? { value: formatCount(downloaded, language), label: t('downloaded'), href: '/browse/songs?downloaded=1&sort=added' } : null,
  ].filter((s) => !!s);

  return (
    <View style={styles.card}>
      <Pressable
        accessibilityRole="button"
        disabled={!auth}
        style={({ pressed }) => [styles.head, pressed && { opacity: 0.6 }]}
        onPress={() => router.push('/settings/profile')}
      >
        <ProfileAvatar
          photoKey={avatarKey(auth)}
          name={local ? undefined : auth?.username}
          serverType={auth?.serverType}
          size={60}
          dim={serverOffline}
          auth={auth}
        />
        <View style={styles.flex}>
          <Text style={styles.name} numberOfLines={1}>
            {name}
          </Text>
          <Text style={styles.status} numberOfLines={1}>
            {status}
          </Text>
        </View>
        {auth ? <Icon name="chevron-forward" size={20} color={colors.textMuted} /> : null}
      </Pressable>

      {stats.length ? (
        <View style={styles.stats}>
          {stats.map((s) => (
            <Pressable
              key={s.label}
              accessibilityRole="button"
              style={({ pressed }) => [styles.stat, pressed && { opacity: 0.6 }]}
              onPress={() => router.push(s.href as never)}
            >
              <Text style={styles.statValue} numberOfLines={1}>
                {s.value}
              </Text>
              <Text style={styles.statLabel} numberOfLines={1}>
                {s.label}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : null}

      <View style={styles.actions}>
        <Pressable
          accessibilityRole="button"
          style={({ pressed }) => [styles.action, pressed && { opacity: 0.6 }]}
          onPress={() => switcher.current()}
        >
          <Icon name="swap-horizontal" size={18} color={colors.text} />
          <Text style={styles.actionText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{t('Switch profile')}</Text>
        </Pressable>
        {auth && (serverOffline || hasDownloads) ? (
          <Pressable
            accessibilityRole="button"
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
            <Icon name={serverOffline ? 'cloud-outline' : 'cloud-offline-outline'} size={18} color={colors.text} />
            <Text style={styles.actionText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{serverOffline ? t('Go online') : t('Go offline')}</Text>
          </Pressable>
        ) : null}
      </View>

      <ProfileSwitcherSheet openRef={switcher} />
    </View>
  );
}

const styles = themed((colors) => ({
  card: {
    backgroundColor: colors.card,
    borderRadius: radius.xl,
    padding: spacing.lg,
    gap: spacing.lg,
    marginBottom: spacing.lg,
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flex: { flex: 1 },
  name: { color: colors.text, fontSize: fontSize.lg, fontWeight: '700' },
  status: { color: colors.textSecondary, fontSize: fontSize.sm, marginTop: 4 },
  stats: { flexDirection: 'row', gap: spacing.sm },
  stat: {
    flex: 1,
    backgroundColor: colors.cardHighlight,
    borderRadius: radius.md,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  statValue: { color: colors.text, fontSize: 18, fontWeight: '700' },
  statLabel: {
    color: colors.textSecondary,
    fontSize: fontSize.xs,
    marginTop: 2,
  },
  actions: { flexDirection: 'row', gap: spacing.sm },
  action: {
    flex: 1,
    height: 44,
    borderRadius: radius.pill,
    backgroundColor: colors.cardHighlight,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  actionText: { flexShrink: 1, color: colors.text, fontSize: fontSize.sm, fontWeight: '500' },
}));
