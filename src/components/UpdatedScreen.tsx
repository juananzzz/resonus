/**
 * The first run after an update: a sheet like the app's other ones (the song
 * menu, the profiles), not a screen of its own. Which version is now
 * installed, a line about Ko-fi and its button in the accent, and the Discord
 * in grey. No news, which was read before the download and About keeps, and no
 * button to close: it goes like any other sheet.
 */
import { Image } from 'expo-image';
import { Linking, Pressable, Text, View } from 'react-native';

import Icon from '@/components/Icon';
import { SheetModal } from '@/components/SheetModal';
import { useAccent } from '@/hooks/useAccent';
import { useT } from '@/i18n';
import { DISCORD_URL, KOFI_URL } from '@/lib/links';
import { colors, fontSize, radius, spacing, themed, useTheme } from '@/theme';

const APP_ICON = require('../../assets/images/icon.png');

export function UpdatedScreen({
  version,
  onClose,
}: {
  /** The version now running; none hides the sheet. */
  version: string | null;
  onClose: () => void;
}) {
  useTheme();
  const t = useT();
  const accent = useAccent();

  return (
    <SheetModal visible={!!version} onClosed={onClose}>
      {(close) => (
        <View>
          <View style={styles.header}>
            <Image source={APP_ICON} style={styles.icon} />
            <View style={styles.flex}>
              <Text style={styles.title}>{t('Resonus {version}', { version: version ?? '' })}</Text>
            </View>
          </View>
          <Text style={styles.message}>
            {t('Resonus is free and has no ads. If you enjoy it, you can support its development on Ko-fi.')}
          </Text>
          {/* The one thing to do here, in the accent. */}
          <Pressable
            accessibilityRole="link"
            style={({ pressed }) => [styles.kofi, { backgroundColor: accent }, pressed && { opacity: 0.8 }]}
            onPress={() => close(() => void Linking.openURL(KOFI_URL))}
          >
            <Icon name="cafe-outline" size={22} color={colors.onAccent} />
            <Text style={styles.kofiText}>{t('Support Resonus')}</Text>
          </Pressable>
          {/* Neutral, so the one in colour is the one that stands out. */}
          <Pressable
            accessibilityRole="link"
            style={({ pressed }) => [styles.discord, pressed && { opacity: 0.7 }]}
            onPress={() => close(() => void Linking.openURL(DISCORD_URL))}
          >
            <Icon name="logo-discord" size={22} color={colors.text} />
            <Text style={styles.discordText}>Discord</Text>
          </Pressable>
        </View>
      )}
    </SheetModal>
  );
}

const styles = themed((colors) => ({
  flex: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingBottom: spacing.md,
    marginBottom: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  icon: { width: 48, height: 48, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border },
  title: { color: colors.text, fontSize: fontSize.lg, fontWeight: '700' },
  message: { color: colors.textSecondary, fontSize: fontSize.md, lineHeight: 22 },
  kofi: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    height: 56,
    borderRadius: radius.pill,
    marginTop: spacing.xl,
  },
  kofiText: { color: colors.onAccent, fontSize: fontSize.md, fontWeight: '700' },
  discord: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    height: 56,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceHighlight,
    marginTop: spacing.sm,
    marginBottom: spacing.sm,
  },
  discordText: { color: colors.text, fontSize: fontSize.md, fontWeight: '700' },
}));
