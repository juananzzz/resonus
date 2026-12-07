/**
 * The first run after an update, over the whole screen like What's new: that
 * it worked, and in the middle the two ways to be part of the app beyond
 * using it (chipping in on Ko-fi, the Discord), then Got it. The news itself
 * is a link away rather than shown again: it was read before the download.
 */
import { Linking, Modal, Pressable, ScrollView, Text, View } from 'react-native';

import Icon from '@/components/Icon';
import { useAccent } from '@/hooks/useAccent';
import { useInsets } from '@/hooks/useInsets';
import { useT } from '@/i18n';
import { DISCORD_URL, KOFI_URL } from '@/lib/links';
import { colors, fontSize, radius, spacing, themed, useTheme } from '@/theme';

export function UpdatedScreen({
  version,
  onWhatsNew,
  onClose,
}: {
  /** The version now running; none hides the screen. */
  version: string | null;
  /** Opens this version's news (Settings › About has the same). */
  onWhatsNew?: () => void;
  onClose: () => void;
}) {
  useTheme();
  const t = useT();
  const accent = useAccent();
  const insets = useInsets();

  const row = (
    icon: keyof typeof Icon.glyphMap,
    title: string,
    body: string,
    url: string,
  ) => (
    <Pressable
      accessibilityRole="link"
      style={({ pressed }) => [styles.row, pressed && { opacity: 0.6 }]}
      onPress={() => void Linking.openURL(url)}
    >
      <View style={[styles.rowIcon, { backgroundColor: accent + '26' }]}>
        <Icon name={icon} size={24} color={accent} />
      </View>
      <View style={styles.flex}>
        <Text style={styles.rowTitle}>{title}</Text>
        <Text style={styles.rowBody}>{body}</Text>
      </View>
      <Icon name="open-outline" size={18} color={colors.textMuted} />
    </Pressable>
  );

  return (
    <Modal visible={!!version} animationType="slide" statusBarTranslucent onRequestClose={onClose}>
      <View style={[styles.root, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.hero}>
            <View style={[styles.badge, { backgroundColor: accent }]}>
              <Icon name="checkmark" size={44} color={colors.onAccent} />
            </View>
            <Text style={styles.title}>{t('Updated to Resonus {version}', { version: version ?? '' })}</Text>
            <Text style={styles.subtitle}>{t('Everything is ready. Enjoy the music.')}</Text>
          </View>

          <View style={styles.card}>
            {row(
              'cafe-outline',
              t('Support Resonus'),
              t('Resonus is free and has no ads. If you enjoy it, you can support its development on Ko-fi.'),
              KOFI_URL,
            )}
            <View style={styles.divider} />
            {row(
              'logo-discord',
              t('Join the Discord'),
              t('Talk with other listeners, share ideas and report bugs.'),
              DISCORD_URL,
            )}
          </View>

          {onWhatsNew ? (
            <Pressable
              accessibilityRole="button"
              style={({ pressed }) => [styles.link, pressed && { opacity: 0.6 }]}
              onPress={onWhatsNew}
            >
              <Icon name="sparkles-outline" size={18} color={colors.textSecondary} />
              <Text style={styles.linkText}>{t("What's new")}</Text>
            </Pressable>
          ) : null}
        </ScrollView>

        <View style={styles.footer}>
          <Pressable
            accessibilityRole="button"
            style={({ pressed }) => [styles.primary, { backgroundColor: accent }, pressed && { opacity: 0.8 }]}
            onPress={onClose}
          >
            <Text style={styles.primaryText}>{t('Got it')}</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = themed((colors) => ({
  root: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  content: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: spacing.xl, paddingVertical: spacing.xl },
  hero: { alignItems: 'center', marginBottom: spacing.xxl },
  badge: {
    width: 88,
    height: 88,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xl,
  },
  title: { color: colors.text, fontSize: fontSize.xxl, fontWeight: '700', textAlign: 'center' },
  subtitle: { color: colors.textSecondary, fontSize: fontSize.md, textAlign: 'center', marginTop: spacing.sm },
  card: { backgroundColor: colors.surface, borderRadius: radius.xl, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.lg },
  rowIcon: { width: 48, height: 48, borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center' },
  rowTitle: { color: colors.text, fontSize: fontSize.md, fontWeight: '600' },
  rowBody: { color: colors.textSecondary, fontSize: fontSize.sm, lineHeight: 19, marginTop: 2 },
  divider: { height: 1, backgroundColor: colors.surfaceHighlight, marginLeft: spacing.lg + 48 + spacing.md },
  link: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    marginTop: spacing.xl,
    paddingVertical: spacing.sm,
  },
  linkText: { color: colors.textSecondary, fontSize: fontSize.md },
  footer: { paddingHorizontal: spacing.xl, paddingTop: spacing.md, paddingBottom: spacing.md },
  primary: { height: 52, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  primaryText: { color: colors.onAccent, fontSize: fontSize.md, fontWeight: '600' },
}));
