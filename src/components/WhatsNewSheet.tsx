/**
 * What a release brings, over the whole screen: its highlights as cards to
 * swipe through (a screenshot, a title, a sentence or two), and under them
 * every line of its changelog, folded away.
 *
 * Two ways in. Before updating (`mode="update"`) it is the question the update
 * prompt asks, with Update at the bottom. Afterwards it is not shown again on
 * its own (it was read before the download): Settings › About › What's new
 * opens it (`mode="view"`) for the version installed, with only the X to close.
 *
 * The cards and the lines are the release's own words, in English.
 */
import { Image } from 'expo-image';
import { useRef, useState } from 'react';
import { Linking, Pressable, ScrollView, Text, View } from 'react-native';

import Icon from '@/components/Icon';
import { PageModal } from '@/components/PageModal';
import { useAccent } from '@/hooks/useAccent';
import { useInsets } from '@/hooks/useInsets';
import { useScreenSize } from '@/hooks/useScreenSize';
import { useT } from '@/i18n';
import type { NoteKind } from '@/lib/releaseNotes';
import type { WhatsNew } from '@/lib/whatsNew';
import { colors, fontSize, radius, spacing, themed, useTheme } from '@/theme';

/** The screenshots' own shape (they are cut to it, see the release notes). */
const SHOT_RATIO = 1080 / 1350;
/** How much of the next screenshot shows at the right edge. */
const PEEK = 48;

export function WhatsNewSheet({
  visible,
  news,
  mode,
  megabytes,
  progress,
  onUpdate,
  onClose,
}: {
  visible: boolean;
  news: WhatsNew | null | undefined;
  mode: 'update' | 'view';
  /** The download, said only on mobile data (as the prompt did). */
  megabytes?: number;
  /** While the update downloads, how far (0–1): the button turns into its
   *  progress, on this same screen, and Not now into Cancel. */
  progress?: number | null;
  onUpdate?: () => void;
  onClose: () => void;
}) {
  useTheme();
  const t = useT();
  const accent = useAccent();
  const insets = useInsets();
  const { width, height } = useScreenSize();
  const [page, setPage] = useState(0);
  const [allOpen, setAllOpen] = useState(false);
  const [toggled, setToggled] = useState<Partial<Record<NoteKind, boolean>>>({});
  // Opening the list brings it into view: unfolded below the fold, it looked
  // as if the button did nothing.
  const scroll = useRef<ScrollView>(null);
  const allY = useRef(0);
  if (!news) return null;

  const highlights = news.highlights;
  // The picture as large as it can be while the card's words and the button
  // still fit under it, and narrow enough that the next one shows at the edge:
  // that sliver is what says there are more to swipe to.
  const shotW = Math.min(width - spacing.xl * 2 - PEEK, height * 0.4 * SHOT_RATIO);
  const shotH = shotW / SHOT_RATIO;
  const step = shotW + spacing.md;
  const current = highlights[Math.min(page, highlights.length - 1)];
  const notes = news.notes;
  const label: Record<NoteKind, string> = {
    added: t('New features'),
    changed: t('Changes'),
    fixed: t('Fixes'),
  };
  const kinds = (['added', 'changed', 'fixed'] as const).filter((k) => notes && notes[k].length > 0);

  return (
    <PageModal visible={visible} fullScreen onRequestClose={onClose}>
      <View style={[styles.root, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
        <View style={styles.header}>
          <Text style={[styles.title, styles.flex]} numberOfLines={1} adjustsFontSizeToFit>
            {t("What's new in {version}", { version: news.version })}
          </Text>
          <Pressable hitSlop={12} accessibilityRole="button" accessibilityLabel={t('Close')} onPress={onClose}>
            <Icon name="close" size={26} color={colors.text} />
          </Pressable>
        </View>

        <ScrollView ref={scroll} style={styles.flex} contentContainerStyle={{ paddingBottom: spacing.xl }}>
          {highlights.length > 0 ? (
            <>
              {/* Only the pictures swipe; the words under them follow the one
                  in front. With the text in the card it moved off with it, and
                  the dots had to sit under three lines of it. */}
              <ScrollView
                horizontal
                decelerationRate="fast"
                snapToInterval={step}
                disableIntervalMomentum
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.shots}
                scrollEventThrottle={16}
                onScroll={(e) => {
                  const p = Math.max(
                    0,
                    Math.min(highlights.length - 1, Math.round(e.nativeEvent.contentOffset.x / step)),
                  );
                  if (p !== page) setPage(p);
                }}
              >
                {highlights.map((h, i) => (
                  <View key={i} style={[styles.shot, { width: shotW, height: shotH }]}>
                    <Image
                      source={typeof h.image === 'number' ? h.image : { uri: h.image }}
                      style={{ width: shotW, height: shotH }}
                      contentFit="cover"
                      transition={150}
                    />
                  </View>
                ))}
              </ScrollView>
              {highlights.length > 1 ? (
                <View style={styles.dots} accessibilityLabel={`${page + 1} / ${highlights.length}`}>
                  {highlights.map((_, i) => (
                    <View key={i} style={[styles.dot, i === page && { backgroundColor: accent, width: 22 }]} />
                  ))}
                </View>
              ) : null}
              <View style={styles.card}>
                <Text style={styles.cardTitle}>{current.title}</Text>
                <Text style={styles.cardBody}>{current.body}</Text>
              </View>
            </>
          ) : null}

          {kinds.length > 0 ? (
            <View style={styles.all} onLayout={(e) => (allY.current = e.nativeEvent.layout.y)}>
              {/* Every line, for whoever wants them, but folded: the cards are
                  what most people will read, and a wall of bullets under them
                  made the page look like the list it replaced. Open from the
                  start when there are no cards to read instead. */}
              {highlights.length > 0 ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ expanded: allOpen }}
                  style={({ pressed }) => [styles.allToggle, pressed && { opacity: 0.6 }]}
                  onPress={() => {
                    const opening = !allOpen;
                    setAllOpen(opening);
                    if (opening) setTimeout(() => scroll.current?.scrollTo({ y: allY.current, animated: true }), 60);
                  }}
                >
                  <Text style={styles.allToggleText}>{allOpen ? t('Hide all changes') : t('See all changes')}</Text>
                  <Icon name={allOpen ? 'chevron-up' : 'chevron-down'} size={20} color={colors.textSecondary} />
                </Pressable>
              ) : null}
              {allOpen || highlights.length === 0
                ? kinds.map((k, n) => {
                    // The first one open, which is what is new; the changes and
                    // fixes are long lists, there for whoever wants them.
                    const open = toggled[k] ?? n === 0;
                    return (
                      <View key={k} style={styles.section}>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityState={{ expanded: open }}
                          style={({ pressed }) => [styles.sectionToggle, pressed && { opacity: 0.6 }]}
                          onPress={() => setToggled((s) => ({ ...s, [k]: !open }))}
                        >
                          <Text style={styles.sectionLabel}>{label[k]}</Text>
                          <Text style={styles.sectionCount}>{notes![k].length}</Text>
                          <View style={styles.flex} />
                          <Icon name={open ? 'chevron-up' : 'chevron-down'} size={18} color={colors.textSecondary} />
                        </Pressable>
                        {open
                          ? notes![k].map((line, i) => (
                              <View key={i} style={styles.item}>
                                <Text style={styles.bullet}>•</Text>
                                <Text style={styles.itemText}>{line}</Text>
                              </View>
                            ))
                          : null}
                      </View>
                    );
                  })
                : null}
            </View>
          ) : null}

          {/* The release itself, for its downloads and the whole text. */}
          <Pressable
            accessibilityRole="link"
            style={({ pressed }) => [styles.link, pressed && { opacity: 0.6 }]}
            onPress={() => void Linking.openURL(news.pageUrl)}
          >
            <Icon name="logo-github" size={20} color={colors.textSecondary} />
            <Text style={styles.linkText}>{t('View on GitHub')}</Text>
            <Icon name="open-outline" size={16} color={colors.textSecondary} />
          </Pressable>
        </ScrollView>

        {mode === 'update' ? (
          <View style={styles.footer}>
            <>
              {progress != null ? (
                // The button fills as the download goes: the same place the
                // tap was, so there is nothing new to find.
                <View
                  accessibilityRole="progressbar"
                  accessibilityValue={{ min: 0, max: 100, now: Math.round(progress * 100) }}
                  style={[styles.primary, styles.progressTrack]}
                >
                  <View
                    style={[styles.progressFill, { width: `${Math.round(progress * 100)}%`, backgroundColor: accent }]}
                  />
                  <Text style={styles.progressText}>
                    {progress > 0 ? `${t('Downloading…')} ${Math.round(progress * 100)}%` : t('Downloading…')}
                  </Text>
                </View>
              ) : (
                <Pressable
                  accessibilityRole="button"
                  style={({ pressed }) => [styles.primary, { backgroundColor: accent }, pressed && { opacity: 0.8 }]}
                  onPress={onUpdate}
                >
                  <Text style={styles.primaryText}>{megabytes ? `${t('Update')} · ${megabytes} MB` : t('Update')}</Text>
                </Pressable>
              )}
              <Pressable
                accessibilityRole="button"
                style={({ pressed }) => [styles.secondary, pressed && { opacity: 0.6 }]}
                onPress={onClose}
              >
                <Text style={styles.secondaryText}>{progress != null ? t('Cancel') : t('Not now')}</Text>
              </Pressable>
            </>
          </View>
        ) : null}
      </View>
    </PageModal>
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
  shots: { paddingHorizontal: spacing.xl, gap: spacing.md, paddingTop: spacing.sm },
  card: { paddingHorizontal: spacing.xl },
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
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 8, marginTop: spacing.md },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.surfaceHighlight },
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
  sectionToggle: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.sm },
  sectionLabel: { color: colors.text, fontSize: fontSize.md, fontWeight: '600' },
  sectionCount: { color: colors.textMuted, fontSize: fontSize.sm },
  item: { flexDirection: 'row', gap: spacing.sm },
  bullet: { color: colors.textSecondary, fontSize: fontSize.sm, lineHeight: 20 },
  itemText: { flex: 1, color: colors.textSecondary, fontSize: fontSize.sm, lineHeight: 20 },
  link: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginHorizontal: spacing.xl,
    marginTop: spacing.lg,
    paddingVertical: spacing.sm,
  },
  linkText: { color: colors.textSecondary, fontSize: fontSize.md },
  footer: { paddingHorizontal: spacing.xl, paddingTop: spacing.md, paddingBottom: spacing.md, gap: spacing.xs },
  primary: { height: 52, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  progressTrack: { backgroundColor: colors.surfaceHighlight, overflow: 'hidden' },
  progressFill: { position: 'absolute', left: 0, top: 0, bottom: 0 },
  progressText: { color: colors.text, fontSize: fontSize.md, fontWeight: '600' },
  primaryText: { color: colors.onAccent, fontSize: fontSize.md, fontWeight: '600' },
  secondary: { height: 44, alignItems: 'center', justifyContent: 'center' },
  secondaryText: { color: colors.textSecondary, fontSize: fontSize.md, fontWeight: '500' },
}));
