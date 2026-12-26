/**
 * The signed-in profile: what it is, where it lives and what it holds. Its
 * addresses and its library used to be categories of their own in Settings;
 * they belong to the account, so they are reached from here.
 */
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { useQuery } from '@tanstack/react-query';

import { accountError } from '@/api/backend';
import { getOwnAccount, updateOwnAccount } from '@/api/navidrome';
import { serverVersion } from '@/api/subsonic';
import { Dialog } from '@/components/Dialog';
import { ProfileAvatar } from '@/components/ProfileAvatar';
import { Field, SettingRow, SettingsGroup, SettingsPage, SettingsScroll, settingsStyles } from '@/components/SettingsUI';
import { useT } from '@/i18n';
import { accountLabel, serverName } from '@/lib/serverLogo';
import { useAuthStore } from '@/store/auth';
import { avatarKey, useAvatars } from '@/store/avatars';
import { useToast } from '@/store/toast';
import { colors, fontSize, spacing, themed, useTheme } from '@/theme';

export default function ProfileScreen() {
  const t = useT();
  const router = useRouter();
  useTheme();
  const auth = useAuthStore((s) => s.auth);
  const offline = useAuthStore((s) => s.offline);
  const profiles = useAuthStore((s) => s.profiles);
  const removeProfile = useAuthStore((s) => s.removeProfile);
  const [removing, setRemoving] = useState(false);
  // With a photo, a tap on it asks whether to change it or take it off.
  const [photoMenu, setPhotoMenu] = useState(false);
  const key = avatarKey(auth);
  const photo = useAvatars((s) => s.photos[key]);
  const pick = useAvatars((s) => s.pick);
  const removePhoto = useAvatars((s) => s.remove);
  const toast = useToast((s) => s.show);
  async function choose() {
    try {
      if ((await pick(key, auth)) === 'local') toast(t("Saved on this phone; the server didn't take it"));
    } catch {
      // A picture that cannot be read, or no room for it.
      toast(t("Couldn't complete the action"));
    }
  }

  // Navidrome's name and email for this account, when it can be asked: a
  // saved password to sign in to its own API with, and a connection.
  const ndPassword = auth?.serverType === 'navidrome' ? (auth.ndPassword || auth.password) : undefined;
  const { data: account, refetch: refetchAccount } = useQuery({
    queryKey: ['nd-account', auth?.serverUrl, auth?.username],
    queryFn: () => getOwnAccount(auth!),
    enabled: !!ndPassword && !offline,
    staleTime: 60_000,
  });
  const [editing, setEditing] = useState<'name' | 'email' | null>(null);
  async function saveAccount(changes: { name?: string; email?: string }) {
    if (!auth || !ndPassword) return;
    try {
      await updateOwnAccount(auth, ndPassword, changes);
      await refetchAccount();
      toast(t('Saved'));
    } catch (e) {
      toast(accountError(e).message);
    }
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
            onPress={() => (photo ? setPhotoMenu(true) : void choose())}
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
            {offline ? `  ·  ${t('Offline')}` : null}
          </Text>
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
          {/* The username stays: the profile's data is filed under it, and
              the server lets only an admin change it (#380). */}
          <Field label={t('Username')} value={auth.username} />
          {/* Navidrome lets a user change their own name and email; the other
              servers have no way to from an app. */}
          {account ? (
            <>
              <SettingRow
                label={t('Name')}
                right={account.name || t('None')}
                chevron
                disabled={offline}
                onPress={() => setEditing('name')}
              />
              <SettingRow
                label={t('Email')}
                right={account.email || t('None')}
                chevron
                disabled={offline}
                onPress={() => setEditing('email')}
              />
            </>
          ) : null}
          <Field
            label={t('Signs in with')}
            value={auth.apiKey ? t('API key') : auth.jfToken ? t('Session') : t('Password')}
          />
          {/* An API key has no password to change. Offline too: a password
              changed elsewhere is what makes every request fail, and saving
              the new one is how to get back. */}
          {!auth.apiKey ? (
            <SettingRow
              label={t('Change password')}
              icon="lock-closed-outline"
              chevron
              onPress={() => router.push('/settings/password')}
            />
          ) : null}
        </SettingsGroup>

        <SettingsGroup>
          <SettingRow label={t('Remove profile')} icon="trash-outline" destructive onPress={() => setRemoving(true)} />
        </SettingsGroup>
      </SettingsScroll>

      <Dialog
        visible={photoMenu}
        title={t('Profile photo')}
        confirmLabel={t('Change photo')}
        neutral={{
          label: t('Remove photo'),
          align: 'end',
          onPress: () => {
            setPhotoMenu(false);
            void removePhoto(key, auth);
          },
        }}
        onCancel={() => setPhotoMenu(false)}
        onConfirm={() => {
          setPhotoMenu(false);
          void choose();
        }}
      />
      <Dialog
        visible={!!editing}
        title={editing === 'email' ? t('Email') : t('Name')}
        input={{
          initialValue: (editing === 'email' ? account?.email : account?.name) ?? '',
          placeholder: editing === 'email' ? t('Email') : t('Name'),
          // An account can go without an email; Navidrome needs a name.
          optional: editing === 'email',
        }}
        confirmLabel={t('Save')}
        onCancel={() => setEditing(null)}
        onConfirm={(value) => {
          const field = editing;
          setEditing(null);
          if (field) void saveAccount({ [field]: value.trim() });
        }}
      />
      <Dialog
        visible={removing}
        title={t('Remove profile?')}
        message={`${accountLabel(auth)}\n\n${t('Its downloads and its offline copy of the library will be deleted from this device.')}`}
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
  name: { color: colors.text, fontSize: fontSize.xl, fontWeight: '700', marginTop: spacing.sm },
  sub: { color: colors.textSecondary, fontSize: fontSize.sm },
}));
