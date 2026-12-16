/**
 * Change password (#380), reached from the profile.
 *
 * Changes it on the server, for the signed-in user only: the current password
 * proves it is theirs, and then the profile on this phone is given the new one,
 * keeping its downloads, settings and history. No server lets one user change
 * another's from an app; an admin does that in the server's own pages.
 *
 * Below, for a password that was already changed somewhere else (in the
 * server's web page, or by an admin): only the new one, saved here once the
 * server takes it. Without that, a changed password left nothing to do but
 * delete the profile and sign in again.
 */
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';

import { SettingsGroup, SettingsPage, SettingsScroll, TextRow } from '@/components/SettingsUI';
import { useAccent } from '@/hooks/useAccent';
import { useT } from '@/i18n';
import { useAuthStore } from '@/store/auth';
import { useToast } from '@/store/toast';
import { colors, fontSize, spacing, themed, useTheme } from '@/theme';

const MAX = 128;

export default function PasswordScreen() {
  const t = useT();
  useTheme();
  const router = useRouter();
  const accent = useAccent();
  const toast = useToast((s) => s.show);
  const changePassword = useAuthStore((s) => s.changePassword);
  const savePassword = useAuthStore((s) => s.savePassword);
  // 'change' changes it on the server; 'save' only stores one changed elsewhere.
  const [mode, setMode] = useState<'change' | 'save'>('change');
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [repeat, setRepeat] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const mismatch = mode === 'change' && repeat.length > 0 && next !== repeat;
  const same = mode === 'change' && next.length > 0 && next === current;
  const ready =
    mode === 'change' ? !!current && !!next && next === repeat && next !== current : !!next;

  const submit = async () => {
    if (!ready || busy) return;
    setBusy(true);
    setError(null);
    try {
      if (mode === 'change') await changePassword(current, next);
      else await savePassword(next);
      toast(t('Password updated'));
      router.back();
    } catch (e) {
      // The server's own reason, or why it could not be asked. When it was the
      // server that refused, neither end changed.
      setError(e instanceof Error ? e.message : t("Couldn't change the password"));
    } finally {
      setBusy(false);
    }
  };

  const switchMode = () => {
    setMode((m) => (m === 'change' ? 'save' : 'change'));
    setError(null);
    setCurrent('');
    setNext('');
    setRepeat('');
  };

  return (
    <SettingsPage title={t('Change password')}>
      <SettingsScroll>
        <Text style={styles.intro}>
          {mode === 'change'
            ? t('Changes it on your server, for this account. Your downloads, settings and history stay as they are.')
            : t('For a password that was already changed on the server. It is checked with the server and saved on this phone.')}
        </Text>
        <SettingsGroup>
          {mode === 'change' ? (
            <TextRow label={t('Current password')} value={current} onChange={setCurrent} maxLength={MAX} secure />
          ) : null}
          <TextRow label={t('New password')} value={next} onChange={setNext} maxLength={MAX} secure />
          {mode === 'change' ? (
            <TextRow label={t('Repeat the new password')} value={repeat} onChange={setRepeat} maxLength={MAX} secure />
          ) : null}
        </SettingsGroup>

        {error || mismatch || same ? (
          <Text style={styles.error}>
            {error ??
              (mismatch ? t("The new passwords don't match") : t('The new password is the same as the current one'))}
          </Text>
        ) : null}

        <Pressable
          accessibilityRole="button"
          disabled={!ready || busy}
          onPress={() => void submit()}
          style={({ pressed }) => [
            styles.button,
            { backgroundColor: accent },
            (!ready || busy || pressed) && { opacity: 0.5 },
          ]}
        >
          {busy ? (
            <ActivityIndicator color={colors.onAccent} />
          ) : (
            <Text style={[styles.buttonText, { color: colors.onAccent }]}>
              {mode === 'change' ? t('Change password') : t('Save')}
            </Text>
          )}
        </Pressable>

        <Pressable accessibilityRole="button" onPress={switchMode} style={styles.link} hitSlop={8}>
          <Text style={[styles.linkText, { color: accent }]}>
            {mode === 'change'
              ? t('Already changed it on the server? Save the new one here')
              : t('Change it on the server instead')}
          </Text>
        </Pressable>
        <View style={{ height: spacing.xl }} />
      </SettingsScroll>
    </SettingsPage>
  );
}

const styles = themed((colors) => ({
  intro: {
    color: colors.textSecondary,
    fontSize: fontSize.sm,
    marginHorizontal: spacing.lg,
    marginTop: spacing.sm,
    marginBottom: spacing.md,
  },
  error: {
    color: colors.danger,
    fontSize: fontSize.sm,
    marginHorizontal: spacing.lg,
    marginTop: spacing.sm,
  },
  button: {
    height: 52,
    borderRadius: 26,
    marginHorizontal: spacing.lg,
    marginTop: spacing.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: { fontSize: fontSize.md, fontWeight: '700' },
  // A second way through the screen, not a footnote: as big as the rows and
  // in the accent, so it reads as something to tap.
  link: {
    alignSelf: 'stretch',
    marginTop: spacing.md,
    marginHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    alignItems: 'center',
  },
  linkText: { textAlign: 'center', fontSize: fontSize.md, fontWeight: '600' },
}));
