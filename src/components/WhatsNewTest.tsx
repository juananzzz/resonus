/**
 * Development builds only: a button at the top of Home that walks through an
 * update as somebody would see it, with the news not released yet
 * (`release-notes/unreleased/`). First the question, as when a new version is
 * out; pressing Update then stands in for the download and shows the screen
 * the new version opens with.
 */
import { useState } from 'react';
import { Pressable, Text } from 'react-native';

import Icon from '@/components/Icon';
import { WhatsNewSheet } from '@/components/WhatsNewSheet';
import { sampleWhatsNew } from '@/lib/whatsNewSample';
import { useToast } from '@/store/toast';
import { colors, fontSize, radius, spacing, themed, useTheme } from '@/theme';

export function WhatsNewTest() {
  useTheme();
  const [mode, setMode] = useState<'update' | 'updated' | null>(null);
  const [news] = useState(sampleWhatsNew);
  return (
    <>
      <Pressable
        accessibilityRole="button"
        style={({ pressed }) => [styles.button, pressed && { opacity: 0.6 }]}
        onPress={() => setMode('update')}
      >
        <Icon name="sparkles-outline" size={18} color={colors.text} />
        <Text style={styles.text}>Test: update available</Text>
      </Pressable>
      <WhatsNewSheet
        visible={mode === 'update'}
        news={news}
        mode="update"
        megabytes={57}
        onUpdate={() => {
          setMode(null);
          useToast.getState().show('Test: downloading and installing…');
          setTimeout(() => setMode('updated'), 1800);
        }}
        onClose={() => setMode(null)}
      />
      <WhatsNewSheet visible={mode === 'updated'} news={news} mode="updated" onClose={() => setMode(null)} />
    </>
  );
}

const styles = themed((colors) => ({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    alignSelf: 'flex-start',
    marginHorizontal: spacing.lg,
    marginTop: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceHighlight,
  },
  text: { color: colors.text, fontSize: fontSize.sm, fontWeight: '500' },
}));
