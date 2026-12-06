/** Settings › Player: looks and extras for the playback screen. */
import { useRouter } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

import Icon from '@/components/Icon';
import { PlayerScreenPreview } from '@/components/PlayerPreview';
import {
  AnimatedCoverSettings,
  BackgroundSettings,
  ButtonsSettings,
  CoverGestureSettings,
  ElementsSettings,
  LyricsSettings,
  MiniPlayerSettings,
  QueueSettings,
} from '@/components/PlayerSettingsSections';
import { SettingsPage, SettingsScroll, settingsStyles } from '@/components/SettingsUI';
import { useT } from '@/i18n';
import { colors, spacing, themed, useTheme } from '@/theme';

export default function PlayerSettings() {
  // Repaints on a change of appearance or accent: a stack keeps this screen
  // mounted while you are on another one, out of reach of anything else.
  useTheme();
  const t = useT();
  const router = useRouter();

  return (
    <SettingsPage title={t('Player')}>
      <SettingsScroll>
        {/* Every setting is on both this list and Customize, from the same
            components (see `PlayerSettingsSections`): the list is what the
            search in Settings finds, Customize shows each one on a preview. */}
        <Pressable
          style={({ pressed }) => [styles.customize, pressed && { opacity: 0.7 }]}
          accessibilityRole="button"
          onPress={() => router.push('/settings/customize-player')}
        >
          <View pointerEvents="none">
            <PlayerScreenPreview scale={0.14} />
          </View>
          <View style={styles.customizeText}>
            <Text style={settingsStyles.rowLabel}>{t('Customize with preview')}</Text>
            <Text style={settingsStyles.rowDescription}>{t('See each change on the player as you make it.')}</Text>
          </View>
          <Icon name="chevron-forward" size={20} color={colors.textSecondary} />
        </Pressable>

        <Text style={settingsStyles.sectionTitle}>{t('Background')}</Text>
        <BackgroundSettings />

        <Text style={settingsStyles.sectionTitle}>{t('Elements')}</Text>
        <ElementsSettings />

        <Text style={settingsStyles.sectionTitle}>{t('Buttons')}</Text>
        <ButtonsSettings bottomRowLink />

        <Text style={settingsStyles.sectionTitle}>{t('Cover art')}</Text>
        <CoverGestureSettings />

        <Text style={settingsStyles.sectionTitle}>{t('Mini player')}</Text>
        <MiniPlayerSettings />

        <Text style={settingsStyles.sectionTitle}>{t('Animated covers')}</Text>
        <AnimatedCoverSettings />

        <Text style={settingsStyles.sectionTitle}>{t('Queue')}</Text>
        <QueueSettings />

        <Text style={settingsStyles.sectionTitle}>{t('Lyrics')}</Text>
        <LyricsSettings />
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
    marginBottom: spacing.sm,
  },
  customizeText: { flex: 1, gap: 2 },
}));
