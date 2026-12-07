/**
 * What a release brings, over the whole screen: its highlights as cards to
 * swipe through (a screenshot, a title, a sentence or two), and under them
 * every line of its changelog, folded away.
 *
 * Two ways in. Before updating (`mode="update"`) it is the question the update
 * prompt asks, with Update at the bottom. After updating (`mode="updated"`)
 * it is shown once, on the first run of the new version, to say what came
 * with it (see `versionToAnnounce`).
 */
import { Image } from 'expo-image';
import { useState } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';

import Icon from '@/components/Icon';
import { useAccent } from '@/hooks/useAccent';
import { useInsets } from '@/hooks/useInsets';
import { useScreenSize } from '@/hooks/useScreenSize';
import { useT } from '@/i18n';
import type { NoteKind } from '@/lib/releaseNotes';
import { localized, type WhatsNew } from '@/lib/whatsNew';
import { useSettings } from '@/store/settings';
import { colors, fontSize, radius, spacing, themed, useTheme } from '@/theme';

/** The screenshots' own shape (they are cut to it, see the release notes). */
const SHOT_RATIO = 1080 / 1350;

export function WhatsNewSheet({
  visible,
  news,
  mode,
  megabytes,
  onUpdate,
  onClose,
}: {
  visible: boolean;
  news: WhatsNew | null | undefined;
  mode: 'update' | 'updated';
  /** The download, said only on mobile data (as the prompt did). */
  megabytes?: number;
  onUpdate?: () => void;
  onClose: () => void;
}) {
  useTheme();
  const t = useT();
  const accent = useAccent();
  const insets = useInsets();
  const language = useSettings((s) => s.language);
  const { width, height } = useScreenSize();
  const [page, setPage] = useState(0);
  const [allOpen, setAllOpen] = useState(false);
  if (!news) return null;

  const highlights = news.highlights;
  // The picture as large as it can be while the card's words and the button
  // still fit under it.
  const shotH = Math.min(height * 0.4, (width - spacing.xl * 2) / SHOT_RATIO);
  const shotW = shotH * SHOT_RATIO;
  const notes = news.notes;
  const label: Record<NoteKind, string> = {
    added: t('New features'),
    changed: t('Changes'),
    fixed: t('Fixes'),
  };
  const kinds = (['added', 'changed', 'fixed'] as const).filter((k) => notes && notes[k].length > 0);

  return (
    <Modal visible={visible} animationType="slide" statusBarTranslucent onRequestClose={onClose}>
      <View style={[styles.root, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
        <View style={styles.header}>
          <View style={styles.flex}>
            <Text style={styles.title}>{t("What's new")}</Text>
            <Text style={styles.subtitle}>{t('Resonus {version}', { version: news.version })}</Text>
          </View>
          <Pressable hitSlop={12} accessibilityRole="button" accessibilityLabel={t('Close')} onPress={onClose}>
            <Icon name="close" size={26} color={colors.text} />
          </Pressable>
        </View>

        <ScrollView style={styles.flex} contentContainerStyle={{ paddingBottom: spacing.xl }}>
          {highlights.length > 0 ? (
            <>
              <ScrollView
                horizontal
                pagingEnabled
                showsHorizontalScrollIndicator={false}
                onMomentumScrollEnd={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / width))}
              >
                {highlights.map((h, i) => (
                  <View key={i} style={[styles.card, { width }]}>
                    <View style={[styles.shot, { width: shotW, height: shotH }]}>
                      <Image
                        source={typeof h.image === 'number' ? h.image : { uri: h.image }}
                        style={{ width: shotW, height: shotH }}
                        contentFit="cover"
                        transition={150}
                      />
                    </View>
                    <Text style={styles.cardTitle}>{localized(h.title, language)}</Text>
                    <Text style={styles.cardBody}>{localized(h.body, language)}</Text>
                  </View>
                ))}
              </ScrollView>
              {highlights.length > 1 ? (
                <View style={styles.dots} accessibilityLabel={`${page + 1} / ${highlights.length}`}>
                  {highlights.map((_, i) => (
                    <View key={i} style={[styles.dot, i === page && { backgroundColor: accent, width: 18 }]} />
                  ))}
                </View>
              ) : null}
            </>
          ) : null}

          {kinds.length > 0 ? (
            <View style={styles.all}>
              {/* Every line, for whoever wants them, but folded: the cards are
                  what most people will read, and a wall of bullets under them
                  made the page look like the list it replaced. Open from the
                  start when there are no cards to read instead. */}
              {highlights.length > 0 ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ expanded: allOpen }}
                  style={({ pressed }) => [styles.allToggle, pressed && { opacity: 0.6 }]}
                  onPress={() => setAllOpen((v) => !v)}
                >
                  <Text style={styles.allToggleText}>{t('See all changes')}</Text>
                  <Icon name={allOpen ? 'chevron-up' : 'chevron-down'} size={20} color={colors.textSecondary} />
                </Pressable>
              ) : null}
              {allOpen || highlights.length === 0
                ? kinds.map((k) => (
                    <View key={k} style={styles.section}>
                      <Text style={styles.sectionLabel}>{label[k]}</Text>
                      {notes![k].map((line, i) => (
                        <View key={i} style={styles.item}>
                          <Text style={styles.bullet}>•</Text>
                          <Text style={styles.itemText}>{line}</Text>
                        </View>
                      ))}
                    </View>
                  ))
                : null}
            </View>
          ) : null}
        </ScrollView>

        <View style={styles.footer}>
          {mode === 'update' ? (
            <>
              <Pressable
                accessibilityRole="button"
                style={({ pressed }) => [styles.primary, { backgroundColor: accent }, pressed && { opacity: 0.8 }]}
                onPress={onUpdate}
              >
                <Text style={styles.primaryText}>{megabytes ? `${t('Update')} · ${megabytes} MB` : t('Update')}</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                style={({ pressed }) => [styles.secondary, pressed && { opacity: 0.6 }]}
                onPress={onClose}
              >
                <Text style={styles.secondaryText}>{t('Not now')}</Text>
              </Pressable>
            </>
          ) : (
            <Pressable
              accessibilityRole="button"
              style={({ pressed }) => [styles.primary, { backgroundColor: accent }, pressed && { opacity: 0.8 }]}
              onPress={onClose}
            >
              <Text style={styles.primaryText}>{t('Got it')}</Text>
            </Pressable>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = themed((colors) => ({
  root: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.lg,
    paddingBottom: spacing.md,
    gap: spacing.md,
  },
  title: { color: colors.text, fontSize: fontSize.xxl, fontWeight: '700' },
  subtitle: { color: colors.textSecondary, fontSize: fontSize.sm, marginTop: 2 },
  card: { paddingHorizontal: spacing.xl, paddingTop: spacing.sm, alignItems: 'center' },
  shot: {
    borderRadius: radius.xl,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.surfaceHighlight,
    backgroundColor: colors.surface,
  },
  cardTitle: {
    alignSelf: 'stretch',
    color: colors.text,
    fontSize: fontSize.xl,
    fontWeight: '700',
    marginTop: spacing.lg,
  },
  cardBody: {
    alignSelf: 'stretch',
    color: colors.textSecondary,
    fontSize: fontSize.md,
    lineHeight: 22,
    marginTop: spacing.sm,
  },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6, marginTop: spacing.lg },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.surfaceHighlight },
  all: { paddingHorizontal: spacing.xl, marginTop: spacing.lg, gap: spacing.md },
  allToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.surfaceHighlight,
  },
  allToggleText: { color: colors.text, fontSize: fontSize.md, fontWeight: '500' },
  section: { gap: spacing.xs },
  sectionLabel: { color: colors.text, fontSize: fontSize.sm, fontWeight: '600', marginBottom: 2 },
  item: { flexDirection: 'row', gap: spacing.sm },
  bullet: { color: colors.textSecondary, fontSize: fontSize.sm, lineHeight: 20 },
  itemText: { flex: 1, color: colors.textSecondary, fontSize: fontSize.sm, lineHeight: 20 },
  footer: { paddingHorizontal: spacing.xl, paddingTop: spacing.md, paddingBottom: spacing.md, gap: spacing.xs },
  primary: { height: 52, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  primaryText: { color: colors.onAccent, fontSize: fontSize.md, fontWeight: '600' },
  secondary: { height: 44, alignItems: 'center', justifyContent: 'center' },
  secondaryText: { color: colors.textSecondary, fontSize: fontSize.md, fontWeight: '500' },
}));
