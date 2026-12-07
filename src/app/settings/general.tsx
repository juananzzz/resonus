/**
 * Settings › General: how the app behaves as an app, whatever is playing —
 * where it opens, whether it vibrates, whether the screen stays on, and the
 * warning about Android putting it to sleep. They were spread across Home &
 * tabs and the end of the playback screen, under headings ("Interface",
 * "System") that said where they lived rather than what they did.
 *
 * Privacy is here too: incognito and the search history are about the app
 * keeping a record of you, not about any one service.
 */
import { useState } from 'react';
import { Text } from 'react-native';

import { Dialog } from '@/components/Dialog';
import {
  SelectList,
  SettingRow,
  settingsStyles,
  SettingsGroup,
  SettingsPage,
  SettingsScroll,
  SwitchList,
} from '@/components/SettingsUI';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { useRecentSearches } from '@/store/recentSearches';
import { type DefaultTab, useSettings } from '@/store/settings';
import { useToast } from '@/store/toast';
import { useTheme } from '@/theme';

export default function GeneralSettings() {
  // Repaints on a change of appearance or accent: a stack keeps this screen
  // mounted while you are on another one, out of reach of anything else.
  useTheme();
  const t = useT();
  const defaultTab = useSettings((s) => s.defaultTab);
  const setDefaultTab = useSettings((s) => s.setDefaultTab);
  const hapticsEnabled = useSettings((s) => s.hapticsEnabled);
  const setHapticsEnabled = useSettings((s) => s.setHapticsEnabled);
  const keepScreenAwake = useSettings((s) => s.keepScreenAwake);
  const setKeepScreenAwake = useSettings((s) => s.setKeepScreenAwake);
  const batteryWarning = useSettings((s) => s.batteryWarning);
  const setBatteryWarning = useSettings((s) => s.setBatteryWarning);
  const saveSearchHistory = useSettings((s) => s.saveSearchHistory);
  const setSaveSearchHistory = useSettings((s) => s.setSaveSearchHistory);
  const incognito = useSettings((s) => s.incognito);
  const setIncognito = useSettings((s) => s.setIncognito);
  const recentCount = useRecentSearches((s) => s.items.length);
  const clearRecent = useRecentSearches((s) => s.clear);
  // What the confirmation is for: the clear button, or the switch turned off
  // (which clears too, so it asks the same).
  const [confirmClear, setConfirmClear] = useState<false | 'clear' | 'off'>(false);

  return (
    <SettingsPage title={t('General')}>
      <SettingsScroll>
        <SettingsGroup>
          <SelectList<DefaultTab>
            label={t('Open the app on')}
            options={[
              { value: 'index', label: t('Home') },
              { value: 'search', label: t('Search') },
              { value: 'explore', label: t('Explore') },
              { value: 'library', label: t('Your library') },
            ]}
            value={defaultTab}
            onChange={setDefaultTab}
          />
          <SwitchList
            options={[
              {
                label: t('Haptic feedback'),
                value: hapticsEnabled,
                onChange: (v: boolean) => {
                  setHapticsEnabled(v);
                  // Vibrates on enable: it is the proof it works.
                  if (v) haptic('medium');
                },
              },
              { label: t('Keep screen on'), value: keepScreenAwake, onChange: setKeepScreenAwake },
              { label: t('Warn about battery optimization'), value: batteryWarning, onChange: setBatteryWarning },
            ]}
          />
        </SettingsGroup>

        <Text style={settingsStyles.sectionTitle}>{t('Privacy')}</Text>
        <SettingsGroup>
          <SwitchList
            options={[
              {
                label: t('Incognito'),
                description: t(
                  'Nothing is scrobbled, shown on Discord or kept in your history and searches.',
                ),
                value: incognito,
                onChange: setIncognito,
              },
              {
                label: t('Save search history'),
                description: t('Turning it off also clears it.'),
                value: saveSearchHistory,
                onChange: (v: boolean) => {
                  // Turning it off deletes what is saved: asked first, unless
                  // there is nothing to lose.
                  if (!v && recentCount > 0) setConfirmClear('off');
                  else setSaveSearchHistory(v);
                },
              },
            ]}
          />
          <SettingRow
            label={t('Clear search history')}
            icon="trash-outline"
            disabled={recentCount === 0}
            onPress={() => setConfirmClear('clear')}
          />
        </SettingsGroup>
      </SettingsScroll>

      <Dialog
        visible={!!confirmClear}
        title={t('Clear search history?')}
        message={t('Your recent searches will be removed.')}
        confirmLabel={confirmClear === 'off' ? t('Turn off') : t('Clear')}
        destructive
        onCancel={() => setConfirmClear(false)}
        onConfirm={() => {
          if (confirmClear === 'off') setSaveSearchHistory(false);
          setConfirmClear(false);
          clearRecent();
          useToast.getState().show(t('Search history cleared'));
        }}
      />
    </SettingsPage>
  );
}
