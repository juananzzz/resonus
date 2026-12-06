/** Settings › Appearance: language, theme, font, corners, and what lists and album pages show. */
import { useRouter } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

import { AlbumPagePreview } from '@/components/AppearancePreview';
import {
  AlbumPageSettings,
  CornersSettings,
  GestureSettings,
  ListSettings,
} from '@/components/AppearanceSettingsSections';
import Icon from '@/components/Icon';
import { SettingsPage, SettingsScroll, settingsStyles } from '@/components/SettingsUI';
import { useT } from '@/i18n';
import { colors, spacing, themed, useTheme } from '@/theme';

export default function AppearanceSettings() {
  // Repaints on a change of appearance or accent: a stack keeps this screen
  // mounted while you are on another one, out of reach of anything else.
  useTheme();
  const router = useRouter();
  const t = useT();

  return (
    <SettingsPage title={t('Appearance')}>
      <SettingsScroll>
        <CornersSettings links />

        {/* Lists and album pages have a screen of their own where an album
            page stays in sight (see `customize-lists`); this list keeps every
            setting, from the same components, so the search still finds them. */}
        <Pressable
          style={({ pressed }) => [styles.customize, pressed && { opacity: 0.7 }]}
          accessibilityRole="button"
          onPress={() => router.push('/settings/customize-lists')}
        >
          <View pointerEvents="none">
            <AlbumPagePreview scale={0.14} />
          </View>
          <View style={styles.customizeText}>
            <Text style={settingsStyles.rowLabel}>{t('Customize with preview')}</Text>
            <Text style={settingsStyles.rowDescription}>{t('See each change on an album as you make it.')}</Text>
          </View>
          <Icon name="chevron-forward" size={20} color={colors.textSecondary} />
        </Pressable>

        <Text style={settingsStyles.sectionTitle}>{t('Lists')}</Text>
        <ListSettings />

        <Text style={settingsStyles.sectionTitle}>{t('Album pages')}</Text>
        <AlbumPageSettings />

        <Text style={settingsStyles.sectionTitle}>{t('Gestures')}</Text>
        <GestureSettings />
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
    marginTop: spacing.lg,
  },
  customizeText: { flex: 1, gap: 2 },
}));
