/**
 * The bottom row's settings, shared by its own screen (Settings › Player ›
 * Bottom row) and by Customize's chip for it: how the row is arranged, what
 * the devices button says, and the list of buttons, drawn in the order they
 * sit in and dragged into a new one.
 *
 * Read by the settings search as part of the Bottom row screen (see
 * `scripts/settings-index.mjs`), which is where a result for them leads.
 */
import Icon from '@/components/Icon';
import { Pressable, Switch, Text, View } from 'react-native';
import { useReorderableDrag } from 'react-native-reorderable-list';

import { SelectList, SwitchList } from '@/components/SettingsUI';
import { useAccent } from '@/hooks/useAccent';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { useSettings, type PlayerButton, type PlayerButtonKey } from '@/store/settings';
import { colors, fontSize, radius, spacing, themed } from '@/theme';

/** The icon each one wears in the player, so the list reads like the row. */
const BUTTONS: Record<PlayerButtonKey, { label: string; icon: keyof typeof Icon.glyphMap }> = {
  devices: { label: 'Devices', icon: 'laptop-outline' },
  lyrics: { label: 'Lyrics', icon: 'mic-outline' },
  speed: { label: 'Playback speed', icon: 'speedometer-outline' },
  sleep: { label: 'Sleep timer', icon: 'moon-outline' },
  queue: { label: 'Queue', icon: 'layers-outline' },
};

/** How the row is laid out, and whether the devices button names the output. */
export function BottomRowOptions() {
  const t = useT();
  const layout = useSettings((s) => s.playerButtonsLayout);
  const setLayout = useSettings((s) => s.setPlayerButtonsLayout);
  const showLocalOutput = useSettings((s) => s.showLocalOutput);
  const setShowLocalOutput = useSettings((s) => s.setShowLocalOutput);
  return (
    <View style={styles.options}>
      <SelectList
        label={t('Arrangement')}
        value={layout}
        onChange={setLayout}
        options={[
          { value: 'centered', label: t('Grouped in the middle') },
          { value: 'spread', label: t('Spread across the width') },
          { value: 'split', label: t('Devices on the left') },
        ]}
      />
      {/* A cast target is always named: it is the way back to the phone.
          The phone's own output only if asked for (#274). */}
      <SwitchList
        options={[
          {
            label: t('Name the headphones or speaker'),
            description: t(
              'The devices button shows the Bluetooth or wired device the phone is playing through.',
            ),
            value: showLocalOutput,
            onChange: setShowLocalOutput,
          },
        ]}
      />
      <Text style={styles.hint}>{t('Drag to reorder, toggle to show or hide.')}</Text>
    </View>
  );
}

/** One button of the row: the grip that drags it, what it is, and whether it shows. */
export function PlayerButtonRow({ button }: { button: PlayerButton }) {
  const t = useT();
  const drag = useReorderableDrag();
  const setPlayerButton = useSettings((s) => s.setPlayerButton);
  const accent = useAccent();
  const { label, icon } = BUTTONS[button.key];
  return (
    <View style={styles.row}>
      <Pressable
        hitSlop={8}
        onPressIn={() => {
          haptic('medium');
          drag();
        }}
        accessibilityRole="button"
        accessibilityLabel={t('Reorder')}
      >
        <Icon name="reorder-two" size={24} color={colors.textSecondary} />
      </Pressable>
      <Icon name={icon} size={22} color={colors.textSecondary} />
      <View style={styles.text}>
        <Text style={styles.label}>{t(label)}</Text>
      </View>
      <Switch
        value={button.enabled}
        onValueChange={(v) => setPlayerButton(button.key, v)}
        trackColor={{ false: colors.control, true: accent }}
        thumbColor={colors.knob}
      />
    </View>
  );
}

/** The new order after a drag, for `setPlayerButtons`. */
export function movedButtons(buttons: PlayerButton[], from: number, to: number): PlayerButton[] {
  const next = buttons.slice();
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
}

const styles = themed((colors) => ({
  options: { marginBottom: spacing.sm, gap: spacing.sm },
  hint: { color: colors.textMuted, fontSize: fontSize.xs, marginTop: spacing.xs },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    marginBottom: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
  },
  text: { flex: 1 },
  label: { color: colors.text, fontSize: fontSize.md },
}));
