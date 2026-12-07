/**
 * The first run after an update: a sheet like the app's other ones (the song
 * menu, the profiles), not a screen of its own. Which version is now
 * installed, a line about Ko-fi, and the same round buttons the song menu
 * opens with: Ko-fi, the Discord, and the news (read before the download, so
 * a tap away rather than shown again).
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
  from,
  onWhatsNew,
  onClose,
}: {
  /** The version now running; none hides the sheet. */
  version: string | null;
  /** The one it replaced. */
  from?: string | null;
  /** Opens this version's news (Settings › About has the same). */
  onWhatsNew?: () => void;
  onClose: () => void;
}) {
  useTheme();
  const t = useT();
  const accent = useAccent();

  const button = (icon: keyof typeof Icon.glyphMap, label: string, onPress: () => void) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.quick, pressed && { opacity: 0.6 }]}
      onPress={onPress}
    >
      <View style={styles.quickIcon}>
        <Icon name={icon} size={22} color={colors.text} />
      </View>
      <Text style={styles.quickText} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );

  return (
    <SheetModal visible={!!version} onClosed={onClose}>
      {(close) => (
        <View>
          <View style={styles.header}>
            <Image source={APP_ICON} style={styles.icon} />
            <View style={styles.flex}>
              <Text style={styles.title}>{t('Resonus {version}', { version: version ?? '' })}</Text>
              {from ? <Text style={styles.subtitle}>{t('Updated from {old}', { old: from })}</Text> : null}
            </View>
          </View>
          <Text style={styles.message}>
            {t('Resonus is free and has no ads. If you enjoy it, you can support its development on Ko-fi.')}
          </Text>
          <View style={styles.quickRow}>
            {button('cafe-outline', 'Ko-fi', () => void Linking.openURL(KOFI_URL))}
            {button('logo-discord', 'Discord', () => void Linking.openURL(DISCORD_URL))}
            {onWhatsNew ? button('sparkles-outline', t("What's new"), () => close(onWhatsNew)) : null}
          </View>
          <Pressable
            accessibilityRole="button"
            style={({ pressed }) => [styles.primary, { backgroundColor: accent }, pressed && { opacity: 0.8 }]}
            onPress={() => close()}
          >
            <Text style={styles.primaryText}>{t('Got it')}</Text>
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
  icon: { width: 48, height: 48, borderRadius: radius.md },
  title: { color: colors.text, fontSize: fontSize.lg, fontWeight: '700' },
  subtitle: { color: colors.textSecondary, fontSize: fontSize.sm, marginTop: 2 },
  message: { color: colors.textSecondary, fontSize: fontSize.md, lineHeight: 22 },
  // The song menu's round buttons, so this reads as one more of the app's sheets.
  quickRow: { flexDirection: 'row', justifyContent: 'space-around', paddingVertical: spacing.lg },
  quick: { flex: 1, alignItems: 'center', gap: spacing.xs },
  quickIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.surfaceHighlight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickText: { color: colors.textSecondary, fontSize: fontSize.xs },
  primary: {
    height: 48,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  primaryText: { color: colors.onAccent, fontSize: fontSize.md, fontWeight: '600' },
}));
