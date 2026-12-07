/**
 * The first run after an update, over the whole screen: that it worked, and
 * a word about Ko-fi and the Discord. The news itself is a button away rather
 * than shown again: it was read before the download.
 *
 * It sits on the cover of the song last played, blurred as the player draws
 * it, so it reads as this app coming back rather than a system notice; with
 * nothing played yet, on the page's own colour.
 */
import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { Animated, Linking, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { COVER, songCoverUrl } from '@/api/data';
import Icon from '@/components/Icon';
import { useAccent } from '@/hooks/useAccent';
import { useInsets } from '@/hooks/useInsets';
import { useT } from '@/i18n';
import { DISCORD_URL, KOFI_URL } from '@/lib/links';
import { currentSong, usePlayerStore } from '@/store/player';
import { colors, fontSize, radius, spacing, themed, useTheme } from '@/theme';

const APP_ICON = require('../../assets/images/icon.png');

export function UpdatedScreen({
  version,
  from,
  onWhatsNew,
  onClose,
}: {
  /** The version now running; none hides the screen. */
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
  const insets = useInsets();
  const song = usePlayerStore(currentSong);
  const cover = song ? songCoverUrl(song, COVER.card) : undefined;

  // The icon settles in, a small spring rather than a fade: the one moment of
  // this screen that is about the app itself.
  const [pop] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!version) return;
    pop.setValue(0);
    Animated.spring(pop, { toValue: 1, friction: 6, tension: 60, useNativeDriver: true }).start();
  }, [version, pop]);

  return (
    <Modal visible={!!version} animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <View style={styles.root}>
        {cover ? (
          <>
            <Image source={{ uri: cover }} style={StyleSheet.absoluteFill} contentFit="cover" blurRadius={60} />
            <View style={styles.wash} />
          </>
        ) : null}
        <View style={[styles.flex, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
          <ScrollView contentContainerStyle={styles.content}>
            <Animated.Image
              source={APP_ICON}
              style={[
                styles.icon,
                {
                  opacity: pop,
                  transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }],
                },
              ]}
            />
            <Text style={styles.title}>{t('You have the new version')}</Text>
            <Text style={styles.version}>
              {from
                ? t('Resonus {version} · before {old}', { version: version ?? '', old: from })
                : t('Resonus {version}', { version: version ?? '' })}
            </Text>

            <View style={styles.support}>
              <Text style={styles.supportText}>
                {t('Resonus is free and has no ads. If you enjoy it, you can support its development on Ko-fi.')}
              </Text>
              <Pressable
                accessibilityRole="link"
                style={({ pressed }) => [styles.kofi, pressed && { opacity: 0.7 }]}
                onPress={() => void Linking.openURL(KOFI_URL)}
              >
                <Icon name="cafe-outline" size={20} color={colors.text} />
                <Text style={styles.kofiText}>{t('Support Resonus')}</Text>
              </Pressable>
            </View>

            <Pressable
              accessibilityRole="link"
              style={({ pressed }) => [styles.discord, pressed && { opacity: 0.6 }]}
              onPress={() => void Linking.openURL(DISCORD_URL)}
            >
              <Icon name="logo-discord" size={18} color={colors.textSecondary} />
              <Text style={styles.discordText}>{t('Ideas or bugs? Come by the Discord')}</Text>
            </Pressable>
          </ScrollView>

          <View style={styles.footer}>
            {onWhatsNew ? (
              <Pressable
                accessibilityRole="button"
                style={({ pressed }) => [styles.secondary, pressed && { opacity: 0.7 }]}
                onPress={onWhatsNew}
              >
                <Text style={styles.secondaryText}>{t("What's new")}</Text>
              </Pressable>
            ) : null}
            <Pressable
              accessibilityRole="button"
              style={({ pressed }) => [styles.primary, { backgroundColor: accent }, pressed && { opacity: 0.8 }]}
              onPress={onClose}
            >
              <Text style={styles.primaryText}>{t('Got it')}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = themed((colors) => ({
  root: { flex: 1, backgroundColor: colors.background },
  // The player's own wash over a blurred cover, so the words keep their contrast.
  wash: { ...StyleSheet.absoluteFill, backgroundColor: colors.coverWash },
  flex: { flex: 1 },
  content: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: spacing.xl, paddingVertical: spacing.xl },
  icon: { width: 96, height: 96, borderRadius: 24, alignSelf: 'center', marginBottom: spacing.xl },
  title: { color: colors.text, fontSize: 28, fontWeight: '700', textAlign: 'center' },
  version: { color: colors.textSecondary, fontSize: fontSize.sm, textAlign: 'center', marginTop: spacing.sm },
  support: {
    marginTop: spacing.xxl,
    padding: spacing.lg,
    borderRadius: radius.xl,
    backgroundColor: colors.surface + 'CC',
    gap: spacing.lg,
  },
  supportText: { color: colors.text, fontSize: fontSize.md, lineHeight: 23, textAlign: 'center' },
  kofi: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    height: 46,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceHighlight,
  },
  kofiText: { color: colors.text, fontSize: fontSize.md, fontWeight: '600' },
  discord: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    marginTop: spacing.xl,
    paddingVertical: spacing.sm,
  },
  discordText: { color: colors.textSecondary, fontSize: fontSize.sm },
  footer: {
    flexDirection: 'row',
    gap: spacing.md,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.md,
    paddingBottom: spacing.md,
  },
  secondary: {
    flex: 1,
    height: 52,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceHighlight,
  },
  secondaryText: { color: colors.text, fontSize: fontSize.md, fontWeight: '600' },
  primary: { flex: 1, height: 52, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  primaryText: { color: colors.onAccent, fontSize: fontSize.md, fontWeight: '600' },
}));
