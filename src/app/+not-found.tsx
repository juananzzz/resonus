/** A link to a screen that does not exist: an old one, or one mistyped. */
import { useRouter } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

import Icon from '@/components/Icon';
import { useT } from '@/i18n';
import { fontSize, radius, spacing, themed } from '@/theme';

export default function NotFound() {
  const t = useT();
  const router = useRouter();
  return (
    <View style={styles.root}>
      <Icon name="search-outline" size={40} color={styles.text.color} />
      <Text style={styles.text}>{t('This screen does not exist.')}</Text>
      <Pressable
        accessibilityRole="button"
        style={({ pressed }) => [styles.button, pressed && { opacity: 0.7 }]}
        onPress={() => router.replace('/')}
      >
        <Text style={styles.buttonText}>{t('Go to Home')}</Text>
      </Pressable>
    </View>
  );
}

const styles = themed((colors) => ({
  root: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.lg,
    padding: spacing.xl,
    backgroundColor: colors.page,
  },
  text: { color: colors.textSecondary, fontSize: fontSize.md, textAlign: 'center' },
  button: {
    backgroundColor: colors.cardHighlight,
    borderRadius: radius.pill,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.xl,
  },
  buttonText: { color: colors.text, fontSize: fontSize.md, fontWeight: '600' },
}));
