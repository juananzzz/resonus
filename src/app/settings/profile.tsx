/**
 * The signed-in profile: what it is, where it lives and what it holds. Its
 * addresses and its library used to be categories of their own in Settings;
 * they belong to the account, so they are reached from here.
 */
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { serverVersion } from '@/api/subsonic';
import { Dialog } from '@/components/Dialog';
import { ProfileAvatar } from '@/components/ProfileAvatar';
import { Field, SettingRow, SettingsGroup, SettingsPage, SettingsScroll, settingsStyles } from '@/components/SettingsUI';
import { useT } from '@/i18n';
import { serverName } from '@/lib/serverLogo';
import { useAuthStore } from '@/store/auth';
import { avatarKey, useAvatars } from '@/store/avatars';
import { useToast } from '@/store/toast';
import { colors, fontSize, radius, spacing, themed, useTheme } from '@/theme';

export default function ProfileScreen() {
  const t = useT();
  const router = useRouter();
  useTheme();
  const auth = useAuthStore((s) => s.auth);
  const offline = useAuthStore((s) => s.offline);
  const profiles = useAuthStore((s) => s.profiles);
  const removeProfile = useAuthStore((s) => s.removeProfile);
  const [removing, setRemoving] = useState(false);
  const key = avatarKey(auth);
  const photo = useAvatars((s) => s.photos[key]);
  const pick = useAvatars((s) => s.pick);
  const removePhoto = useAvatars((s) => s.remove);
  const toast = useToast((s) => s.show);
  async function choose() {
    if ((await pick(key, auth)) === 'local') toast(t("Saved on this phone; the server didn't take it"));
  }

  if (!auth) return <SettingsPage title={t('Profile')}>{null}</SettingsPage>;

  const version = serverVersion(auth);
  const urls = auth.urls ?? [auth.serverUrl];
  const host = (u: string) => u.replace(/^https?:\/\//, '');

  return (
    <SettingsPage title={t('Profile')}>
      <SettingsScroll>
        <View style={styles.hero}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={photo ? t('Change photo') : t('Add a photo')}
            onPress={() => void choose()}
          >
            <ProfileAvatar
              photoKey={key}
              name={auth.username}
              serverType={auth.serverType}
              size={96}
              dim={offline}
              ringColor={colors.background}
              auth={auth}
            />
          </Pressable>
          <Text style={styles.name}>{auth.username}</Text>
          <Text style={styles.sub}>
            {version ? `${serverName(auth.serverType)} ${version}` : serverName(auth.serverType)}
            {'  ·  '}
            {offline ? t('Offline') : t('Connected')}
          </Text>
          <Pressable
            accessibilityRole="button"
            style={({ pressed }) => [styles.photoButton, pressed && { opacity: 0.6 }]}
            onPress={() => (photo ? void removePhoto(key, auth) : void choose())}
          >
            <Text style={styles.photoButtonText}>{photo ? t('Remove photo') : t('Add a photo')}</Text>
          </Pressable>
        </View>

        <Text style={settingsStyles.sectionTitle}>{t('Server')}</Text>
        <SettingsGroup>
          <SettingRow
            label={t('Addresses')}
            description={urls.length > 1 ? `${host(auth.serverUrl)} · +${urls.length - 1}` : host(auth.serverUrl)}
            chevron
            onPress={() => router.push('/settings/network')}
          />
          <SettingRow
            label={t('Library')}
            description={t('Scan, libraries')}
            chevron
            disabled={offline}
            onPress={() => router.push('/settings/library')}
          />
        </SettingsGroup>

        <Text style={settingsStyles.sectionTitle}>{t('Account')}</Text>
        <SettingsGroup>
          <Field
            label={t('Signs in with')}
            value={auth.apiKey ? t('API key') : auth.jfToken ? t('Session') : t('Password')}
          />
        </SettingsGroup>

        <SettingsGroup>
          <SettingRow label={t('Remove profile')} icon="trash-outline" destructive onPress={() => setRemoving(true)} />
        </SettingsGroup>
      </SettingsScroll>

      <Dialog
        visible={removing}
        title={t('Remove profile?')}
        message={t('Its downloads and its offline copy of the library will be deleted from this device.')}
        confirmLabel={t('Remove')}
        destructive
        onCancel={() => setRemoving(false)}
        onConfirm={() => {
          setRemoving(false);
          const p = profiles.find(
            (x) => x._type === 'server' && x.username === auth.username && x.serverUrl === auth.serverUrl,
          );
          if (p) void removeProfile(p);
        }}
      />
    </SettingsPage>
  );
}

const styles = themed((colors) => ({
  hero: { alignItems: 'center', gap: spacing.xs, paddingVertical: spacing.lg },
  photoButton: {
    marginTop: spacing.md,
    paddingHorizontal: spacing.lg,
    height: 36,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    justifyContent: 'center',
  },
  photoButtonText: { color: colors.text, fontSize: fontSize.sm, fontWeight: '500' },
  name: { color: colors.text, fontSize: fontSize.xl, fontWeight: '700', marginTop: spacing.sm },
  sub: { color: colors.textSecondary, fontSize: fontSize.sm },
}));
