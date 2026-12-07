/**
 * The saved profiles in a sheet, so switching does not go through sign-in.
 * Each says whether its server answers right now; a long press removes one.
 */
import { useRouter } from 'expo-router';
import { type MutableRefObject, useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { reachable } from '@/api/backend';
import { Dialog } from '@/components/Dialog';
import Icon from '@/components/Icon';
import { ProfileAvatar } from '@/components/ProfileAvatar';
import { SheetModal } from '@/components/SheetModal';
import { useT } from '@/i18n';
import { requestAddProfile } from '@/lib/loginIntent';
import { serverName } from '@/lib/serverLogo';
import { type Profile, useAuthStore } from '@/store/auth';
import { avatarKey } from '@/store/avatars';
import { useToast } from '@/store/toast';
import { colors, fontSize, radius, spacing, themed, useTheme } from '@/theme';

export function ProfileSwitcherSheet({ openRef }: { openRef: MutableRefObject<() => void> }) {
  const t = useT();
  const { accent } = useTheme();
  const router = useRouter();
  const profiles = useAuthStore((s) => s.profiles);
  const auth = useAuthStore((s) => s.auth);
  const offline = useAuthStore((s) => s.offline);
  const switchProfile = useAuthStore((s) => s.switchProfile);
  const logout = useAuthStore((s) => s.logout);
  const removeProfile = useAuthStore((s) => s.removeProfile);
  const toast = useToast((s) => s.show);
  const [removing, setRemoving] = useState<Profile | null>(null);

  const isCurrent = (p: Profile) =>
    p._type === 'server' ? !!auth && auth.username === p.username && auth.serverUrl === p.serverUrl : offline && !auth;

  async function pick(p: Profile) {
    try {
      const mode = await switchProfile(p);
      if (mode === 'offline' && p._type === 'server') toast(t('Offline'));
      router.replace('/(tabs)');
    } catch {
      if (p._type === 'server') toast(t("Couldn't sign in; check the account"));
    }
  }

  return (
    <>
      <SheetModal openRef={openRef}>
        {(close) => (
          <Rows>
            {(answers) => (
              <>
                <Text style={styles.title}>{t('Profiles')}</Text>
                {profiles.map((p) => {
                  const current = isCurrent(p);
                  const key = p._type === 'server' ? `${p.username}@${p.serverUrl}` : `local:${p.name}`;
                  return (
                    <Pressable
                      key={key}
                      accessibilityRole="button"
                      accessibilityState={{ selected: current }}
                      style={({ pressed }) => [styles.row, current && styles.rowCurrent, pressed && { opacity: 0.6 }]}
                      onPress={() => close(current ? undefined : () => void pick(p))}
                      onLongPress={() => close(() => setRemoving(p))}
                      delayLongPress={400}
                    >
                      <ProfileAvatar
                        photoKey={avatarKey(p._type === 'server' ? p : null)}
                        name={p._type === 'server' ? p.username : undefined}
                        serverType={p._type === 'server' ? p.serverType : undefined}
                        size={44}
                        ringColor={current ? colors.surfaceHighlight : colors.surface}
                        auth={p._type === 'server' ? p : null}
                      />
                      <View style={styles.flex}>
                        <Text style={styles.name} numberOfLines={1}>
                          {p._type === 'server' ? p.username : t('Local profile')}
                        </Text>
                        <View style={styles.subLine}>
                          {p._type === 'server' && answers[key] !== undefined ? (
                            <View
                              style={[styles.dot, { backgroundColor: answers[key] ? accent : colors.textMuted }]}
                              accessibilityLabel={answers[key] ? t('Connected') : t('Not reachable')}
                            />
                          ) : null}
                          <Text style={styles.sub} numberOfLines={1}>
                            {p._type === 'server'
                              ? `${serverName(p.serverType)} · ${p.serverUrl.replace(/^https?:\/\//, '')}`
                              : t('Music on your device')}
                          </Text>
                        </View>
                      </View>
                      {current ? <Icon name="checkmark" size={22} color={accent} /> : null}
                    </Pressable>
                  );
                })}
                <Pressable
                  accessibilityRole="button"
                  style={({ pressed }) => [styles.row, styles.add, pressed && { opacity: 0.6 }]}
                  onPress={() =>
                    close(() => {
                      requestAddProfile();
                      void logout();
                    })
                  }
                >
                  <View style={styles.avatar}>
                    <Icon name="add" size={22} color={colors.text} />
                  </View>
                  <Text style={styles.name}>{t('Add profile')}</Text>
                </Pressable>
              </>
            )}
          </Rows>
        )}
      </SheetModal>
      <Dialog
        visible={!!removing}
        title={t('Remove profile?')}
        message={
          removing?._type === 'server'
            ? t('Its downloads and its offline copy of the library will be deleted from this device.')
            : t('The music on your device is not touched.')
        }
        confirmLabel={t('Remove')}
        destructive
        onCancel={() => setRemoving(null)}
        onConfirm={() => {
          const p = removing;
          setRemoving(null);
          if (p) void removeProfile(p);
        }}
      />
    </>
  );
}

/** Asks every saved server whether it answers, once per opening of the sheet. */
function Rows({ children }: { children: (answers: Record<string, boolean>) => React.ReactNode }) {
  const profiles = useAuthStore((s) => s.profiles);
  const [answers, setAnswers] = useState<Record<string, boolean>>({});
  useEffect(() => {
    let alive = true;
    for (const p of profiles) {
      if (p._type !== 'server') continue;
      const key = `${p.username}@${p.serverUrl}`;
      void reachable(p, p.serverUrl, 3000).then((ok) => {
        if (alive) setAnswers((a) => ({ ...a, [key]: ok }));
      });
    }
    return () => {
      alive = false;
    };
    // Once per opening: the list does not change while the sheet is up.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return <>{children(answers)}</>;
}

const styles = themed((colors) => ({
  title: {
    color: colors.text,
    fontSize: fontSize.lg,
    fontWeight: '700',
    marginBottom: spacing.sm,
    paddingHorizontal: spacing.xs,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 64,
    paddingHorizontal: spacing.md,
    borderRadius: radius.lg,
  },
  rowCurrent: { backgroundColor: colors.surfaceHighlight },
  add: { marginTop: spacing.xs, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.border },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceHighlight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flex: { flex: 1 },
  name: { color: colors.text, fontSize: fontSize.md, fontWeight: '500' },
  subLine: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  sub: { color: colors.textSecondary, fontSize: fontSize.sm, flexShrink: 1 },
}));
