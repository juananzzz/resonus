/**
 * The list of switches that drags into another order, in the settings that
 * lay a screen out (Home & tabs, Android Auto). It goes inside a
 * `ScrollViewContainer`, which tells a drag from a scroll.
 */
import { Pressable, Switch, Text, View } from 'react-native';
import {
  NestedReorderableList,
  type ReorderableListReorderEvent,
  useReorderableDrag,
} from 'react-native-reorderable-list';

import Icon from '@/components/Icon';
import { settingsStyles } from '@/components/SettingsUI';
import { useAccent } from '@/hooks/useAccent';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { colors, fontSize, radius, spacing, themed } from '@/theme';

/** The title over a list, given as `label` so the settings search finds it. */
export function ListTitle({ label }: { label: string }) {
  return <Text style={settingsStyles.sectionTitle}>{label}</Text>;
}

interface DragItem {
  key: string;
  enabled: boolean;
}

/** One row of a list that drags: the grip, what it is, and its switch. */
export function DragRow({
  label,
  icon,
  enabled,
  fixed,
  disabled,
  onToggle,
}: {
  label: string;
  icon?: keyof typeof Icon.glyphMap;
  enabled: boolean;
  /** Always there: said in words where the switch would be. */
  fixed?: boolean;
  disabled?: boolean;
  onToggle: (value: boolean) => void;
}) {
  const t = useT();
  const drag = useReorderableDrag();
  const accent = useAccent();
  return (
    <View style={[styles.row, disabled && { opacity: 0.5 }]}>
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
      {icon ? <Icon name={icon} size={20} color={colors.textSecondary} /> : null}
      <Text style={styles.label}>{label}</Text>
      {fixed ? (
        <Text style={styles.fixed}>{t('Always shown')}</Text>
      ) : (
        <Switch
          value={enabled}
          onValueChange={onToggle}
          disabled={disabled}
          trackColor={{ false: colors.control, true: accent }}
          thumbColor={enabled ? colors.knobOn : colors.knob}
        />
      )}
    </View>
  );
}

/**
 * A list that drags, inside the panel's scroll. `visible` is what is drawn;
 * a reorder writes the order back into `all`, leaving the rows that are not
 * drawn (a server's, on a local profile) where they were.
 */
export function DragList<T extends DragItem>({
  all,
  visible = all,
  onReorder,
  row,
}: {
  all: T[];
  visible?: T[];
  onReorder: (next: T[]) => void;
  row: (item: T) => React.ReactElement;
}) {
  return (
    <NestedReorderableList
      data={visible}
      scrollEnabled={false}
      keyExtractor={(item) => item.key}
      renderItem={({ item }) => row(item)}
      onReorder={({ from, to }: ReorderableListReorderEvent) => {
        const moved = visible.slice();
        const [item] = moved.splice(from, 1);
        moved.splice(to, 0, item);
        const shown = new Set(visible.map((v) => v.key));
        let i = 0;
        onReorder(all.map((v) => (shown.has(v.key) ? moved[i++] : v)));
      }}
    />
  );
}

const styles = themed((colors) => ({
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
  label: { flex: 1, color: colors.text, fontSize: fontSize.md },
  // Where the switch would be, in the voice of something that is not a control.
  fixed: { color: colors.textMuted, fontSize: fontSize.xs },
}));
