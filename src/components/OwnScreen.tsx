/**
 * A screen a theme brings, in one of the places kept for them among the tabs
 * (`(tabs)/custom-1`…). Its title over its blocks, and pulled down it asks
 * again like Home does.
 */
import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { RefreshControl, ScrollView, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Blocks } from '@/components/Blocks';
import { EmptyState } from '@/components/EmptyState';
import { useScreenBottomPadding } from '@/hooks/useScreenBottomPadding';
import { useScrollTopOnReselect } from '@/hooks/useScrollTopOnReselect';
import { useT } from '@/i18n';
import { OWN_TABS } from '@/lib/tabOrigin';
import { colors, fontSize, look, spacing, themed, tracking, useTheme } from '@/theme';

export function OwnScreen({ place }: { place: number }) {
  useTheme();
  const t = useT();
  const scrollRef = useRef<ScrollView>(null);
  useScrollTopOnReselect(OWN_TABS[place], scrollRef);
  const bottomPad = useScreenBottomPadding();
  const queryClient = useQueryClient();
  const [refreshing, setRefreshing] = useState(false);
  const [reshuffleKey, setReshuffleKey] = useState(0);
  const screen = look().layout.screens[place];

  async function onRefresh() {
    setRefreshing(true);
    await queryClient.invalidateQueries();
    setReshuffleKey((k) => k + 1);
    setRefreshing(false);
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={{ paddingTop: spacing.md, paddingBottom: bottomPad }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.accent} />}
      >
        {screen ? (
          <>
            <Text style={styles.title} numberOfLines={1}>
              {screen.title}
            </Text>
            <Blocks blocks={screen.blocks} reshuffleKey={reshuffleKey} />
          </>
        ) : (
          // The theme that had it was taken off with it open.
          <EmptyState icon="albums-outline" title={t('Nothing here yet')} />
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = themed((colors) => ({
  safe: { flex: 1, backgroundColor: colors.page },
  title: {
    color: colors.text,
    fontSize: fontSize.xxl,
    letterSpacing: tracking.display,
    paddingHorizontal: spacing.lg,
    marginBottom: spacing.lg,
  },
}));
