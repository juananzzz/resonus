/**
 * The Custom themes chip of Settings › Appearance: the ones that come with the
 * app, the ones brought in from a file, and the ways in and out. Making one is
 * done outside, in the file itself (docs/THEMES.md).
 */
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Dialog } from '@/components/Dialog';
import Icon from '@/components/Icon';
import { SettingRow, SettingsGroup } from '@/components/SettingsUI';
import { useT } from '@/i18n';
import { pickTheme, shareTheme } from '@/lib/themeFiles';
import { useSettings } from '@/store/settings';
import { useToast } from '@/store/toast';
import { familyOf, fontSize, spacing, themed } from '@/theme';
import type { Problem } from '@/theme/check';
import { BASE_THEME, findTheme, inkOn, lineOf, PRESETS, unreadable, type CustomTheme } from '@/theme/custom';

/** A theme as a small card in its own colours, corners and font. */
function ThemeCard({ theme, active, onPress }: { theme: CustomTheme; active: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={theme.name}
      accessibilityState={{ selected: active }}
      style={[styles.outer, active && styles.outerActive]}
    >
      <View style={[styles.inner, { backgroundColor: theme.background }]}>
        <View
          style={[
            styles.sample,
            { backgroundColor: theme.surface, borderRadius: theme.corners * 0.7 },
            theme.border > 0 && { borderWidth: theme.border, borderColor: lineOf(theme) },
          ]}
        >
          <View
            style={{
              width: 26,
              height: 26,
              backgroundColor: theme.accent,
              borderRadius: theme.cover === 'circle' || theme.cover === 'vinyl' ? 13 : theme.corners * 0.4,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {active ? <Icon name="checkmark" size={18} color={inkOn(theme.accent)} /> : null}
          </View>
          <Text
            numberOfLines={1}
            style={[
              styles.name,
              { color: theme.text, fontFamily: familyOf(theme.font) },
              theme.headings === 'upper' && { textTransform: 'uppercase' },
            ]}
          >
            {theme.name}
          </Text>
        </View>
      </View>
    </Pressable>
  );
}

/** Past these it is another file altogether, or one to look at on a computer. */
const PROBLEMS_SHOWN = 30;

export function CustomThemeSettings() {
  const t = useT();
  const toast = useToast((s) => s.show);
  const own = useSettings((s) => s.customThemes);
  const setOwn = useSettings((s) => s.setCustomThemes);
  const id = useSettings((s) => s.customThemeId);
  const setId = useSettings((s) => s.setCustomThemeId);
  const [busy, setBusy] = useState(false);
  // Kept while the sheet slides out, or it would empty on its way.
  const [report, setReport] = useState<{ open: boolean; problems: Problem[] }>({ open: false, problems: [] });
  const on = findTheme(id, own);
  const mine = own.some((x) => x.id === id);

  async function bring() {
    if (busy) return;
    setBusy(true);
    try {
      const got = await pickTheme();
      if (!got) return;
      if (!('theme' in got)) {
        toast(got.line === null ? t('That file is not a Resonus theme') : t('There is a typo on line {line} of the file', { line: got.line }));
        return;
      }
      const { theme, problems } = got;
      // The same name again is the next version of it: it takes its place, so
      // somebody making one does not end up with twenty.
      const old = own.find((x) => x.name === theme.name);
      const next = old ? { ...theme, id: old.id } : theme;
      setOwn(old ? own.map((x) => (x.id === old.id ? next : x)) : [...own, next]);
      setId(next.id);
      if (problems.length > 0) setReport({ open: true, problems });
      else if (unreadable(next)) toast(t('Some of this theme may be hard to read'));
    } catch {
      toast(t('That file is not a Resonus theme'));
    } finally {
      setBusy(false);
    }
  }

  function remove() {
    const before = own;
    const was = id;
    setId(null);
    setOwn(own.filter((x) => x.id !== was));
    const undo = t('Undo');
    toast(t('Theme removed'), {
      label: undo,
      run: () => {
        setOwn(before);
        setId(was);
      },
    });
  }

  return (
    <>
      <View style={styles.grid}>
        <ThemeCard theme={BASE_THEME} active={!on} onPress={() => setId(null)} />
        {[...PRESETS, ...own].map((theme) => (
          <ThemeCard key={theme.id} theme={theme} active={on?.id === theme.id} onPress={() => setId(theme.id)} />
        ))}
      </View>
      <View style={styles.gap} />
      <SettingsGroup>
        <SettingRow
          label={t('Import theme')}
          description={t('From a .json file')}
          icon="download-outline"
          onPress={() => void bring()}
        />
        <SettingRow
          label={t('Share theme')}
          description={t('As a file you can also edit and import back')}
          icon="share-outline"
          onPress={() => void shareTheme(on ?? BASE_THEME).catch(() => toast(t("Couldn't share the theme")))}
        />
        {mine ? <SettingRow label={t('Remove theme')} icon="trash-outline" destructive onPress={remove} /> : null}
      </SettingsGroup>
      <Dialog
        visible={report.open}
        title={t('Some of this theme was left out')}
        message={t('The rest is on. This is what the file has wrong:')}
        confirmLabel={t('Done')}
        told
        onCancel={() => setReport((r) => ({ ...r, open: false }))}
        onConfirm={() => setReport((r) => ({ ...r, open: false }))}
      >
        <ScrollView style={styles.problems}>
          {report.problems.slice(0, PROBLEMS_SHOWN).map((p) => (
            <View key={`${p.path}${p.value}`} style={styles.problem}>
              <Text style={styles.path}>{p.path}</Text>
              <Text style={styles.value}>{p.used ? `${p.value} → ${p.used}` : p.value}</Text>
            </View>
          ))}
          {report.problems.length > PROBLEMS_SHOWN ? (
            <Text style={styles.value}>{t('And {count} more', { count: report.problems.length - PROBLEMS_SHOWN })}</Text>
          ) : null}
        </ScrollView>
      </Dialog>
    </>
  );
}

/** Over the settings a theme decides while it is on: why they do nothing. */
export function CustomThemeNotice() {
  const t = useT();
  const own = useSettings((s) => s.customThemes);
  const id = useSettings((s) => s.customThemeId);
  const setId = useSettings((s) => s.setCustomThemeId);
  const on = findTheme(id, own);
  if (!on) return null;
  // Through a name, or the settings search takes it for a setting.
  const label = t('Turn off the theme “{name}”', { name: on.name });
  return (
    <>
      <SettingsGroup>
        <SettingRow
          label={label}
          description={t('It decides these settings while it is on')}
          icon="color-palette-outline"
          onPress={() => setId(null)}
        />
      </SettingsGroup>
      <View style={styles.gap} />
    </>
  );
}

const styles = themed((colors) => ({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  outer: { width: '48%', flexGrow: 1, borderRadius: 16, padding: 3, borderWidth: 2, borderColor: colors.border },
  outerActive: { borderColor: colors.accent },
  inner: { borderRadius: 11, padding: spacing.sm, borderWidth: StyleSheet.hairlineWidth, borderColor: 'transparent' },
  sample: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.sm },
  name: { flex: 1, fontSize: fontSize.sm, fontWeight: '500' },
  gap: { height: spacing.lg },
  problems: { maxHeight: 260 },
  problem: { paddingVertical: spacing.xs },
  path: { color: colors.text, fontSize: fontSize.sm },
  value: { color: colors.textSecondary, fontSize: fontSize.xs },
}));
