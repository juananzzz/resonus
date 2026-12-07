/**
 * Development builds only: a button at the top of Home that walks through an
 * update as somebody would see it, with the news not released yet
 * (`release-notes/unreleased/`): the question as it comes when a new version
 * is out. Pressing Update stands in for the download and install, and then
 * shows what the updated app says on its first run.
 */
import { useState } from 'react';
import { Pressable, Text } from 'react-native';

import Icon from '@/components/Icon';
import { UpdatedScreen } from '@/components/UpdatedScreen';
import { WhatsNewSheet } from '@/components/WhatsNewSheet';
import { currentVersion } from '@/lib/appUpdate';
import { sampleWhatsNew } from '@/lib/whatsNewSample';
import { useToast } from '@/store/toast';
import { colors, fontSize, radius, spacing, themed, useTheme } from '@/theme';

export function WhatsNewTest() {
  useTheme();
  const [open, setOpen] = useState(false);
  const [updated, setUpdated] = useState<string | null>(null);
  const [news] = useState(sampleWhatsNew);
  return (
    <>
      <Pressable
        accessibilityRole="button"
        style={({ pressed }) => [styles.button, pressed && { opacity: 0.6 }]}
        onPress={() => setOpen(true)}
      >
        <Icon name="sparkles-outline" size={18} color={colors.text} />
        <Text style={styles.text}>Test: update available</Text>
      </Pressable>
      <WhatsNewSheet
        visible={open}
        news={news}
        mode="update"
        megabytes={57}
        onUpdate={() => {
          setOpen(false);
          useToast.getState().show('Test: downloading and installing…');
          // What the new version opens with, once the install is done.
          setTimeout(() => setUpdated(currentVersion()), 1800);
        }}
        onClose={() => setOpen(false)}
      />
      <UpdatedScreen
        version={updated}
        from="0.8.7"
        onWhatsNew={() => {
          setUpdated(null);
          setOpen(true);
        }}
        onClose={() => setUpdated(null)}
      />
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
