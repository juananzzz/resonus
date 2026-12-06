/**
 * Settings › Appearance: Language, Theme and Font, and the way into Lists and
 * albums, where everything else about how the app looks is changed with an
 * album page in sight (`customize-lists`). Nothing is listed twice: the
 * settings search finds those on that screen, in their chip.
 */
import { useRouter } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

import { AlbumPagePreview } from '@/components/AppearancePreview';
import Icon from '@/components/Icon';
import { SettingRow, SettingsGroup, SettingsPage, SettingsScroll, settingsStyles } from '@/components/SettingsUI';
import { useT } from '@/i18n';
import { APP_FONT_LABELS, LANGUAGE_NAMES, useSettings } from '@/store/settings';
import { colors, spacing, themed, useTheme } from '@/theme';

/** The rows that open Language, Theme and Font: Appearance's own card. */
/* Here and not with the other sections: the settings search reads a
   sections file as part of every screen that imports it, and these rows
   are Appearance's alone. */
function GeneralSettings() {
  const router = useRouter();
  const t = useT();
  const language = useSettings((s) => s.language);
  const themeMode = useSettings((s) => s.themeMode);
  const appFont = useSettings((s) => s.appFont);
  const themeModeLabel = {
    system: t('System'),
    dark: t('Dark'),
    light: t('Light'),
    schedule: t('Scheduled'),
  }[themeMode];
  return (
    <SettingsGroup>
      <SettingRow
        label={t('Language')}
        description={LANGUAGE_NAMES[language]}
        chevron
        onPress={() => router.push('/settings/language')}
      />
      <SettingRow
        label={t('Theme')}
        description={themeModeLabel}
        chevron
        onPress={() => router.push('/settings/theme')}
      />
      <SettingRow
        label={t('Font')}
        description={APP_FONT_LABELS[appFont]}
        chevron
        onPress={() => router.push('/settings/font')}
      />
    </SettingsGroup>
  );
}

export default function AppearanceSettings() {
  // Repaints on a change of appearance or accent: a stack keeps this screen
  // mounted while you are on another one, out of reach of anything else.
  useTheme();
  const router = useRouter();
  const t = useT();

  return (
    <SettingsPage title={t('Appearance')}>
      <SettingsScroll>
        <Text style={settingsStyles.sectionTitle}>{t('General')}</Text>
        <GeneralSettings />

        <Text style={settingsStyles.sectionTitle}>{t('Lists and albums')}</Text>
        <Pressable
          style={({ pressed }) => [styles.customize, pressed && { opacity: 0.7 }]}
          accessibilityRole="button"
          accessibilityLabel={t('Lists and albums')}
          onPress={() => router.push('/settings/customize-lists')}
        >
          <View pointerEvents="none" style={styles.thumb}>
            <AlbumPagePreview scale={0.22} />
          </View>
          <View style={styles.customizeText}>
            <Text style={styles.customizeTitle}>{t('Customize with preview')}</Text>
            <Text style={settingsStyles.rowDescription}>
              {t('What lists and album pages show, the corners and the swipes, seen on an album as you change them.')}
            </Text>
            <View style={styles.chips}>
              {[t('Lists'), t('Album pages'), t('Corners'), t('Gestures')].map((name) => (
                <Text key={name} style={styles.chip}>
                  {name}
                </Text>
              ))}
            </View>
          </View>
          <Icon name="chevron-forward" size={20} color={colors.textSecondary} />
        </Pressable>
      </SettingsScroll>
    </SettingsPage>
  );
}

const styles = themed((colors) => ({
  customize: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: 16,
    backgroundColor: colors.surface,
  },
  thumb: { borderRadius: 12, overflow: 'hidden' },
  customizeText: { flex: 1, gap: spacing.xs },
  customizeTitle: { color: colors.text, fontSize: 16, fontWeight: '600' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: spacing.xs },
  chip: {
    color: colors.textSecondary,
    fontSize: 12,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 99,
    backgroundColor: colors.surfaceHighlight,
    overflow: 'hidden',
  },
}));
