/**
 * Settings › General: how the app behaves as an app, whatever is playing —
 * where it opens, whether it vibrates, whether the screen stays on, and the
 * warning about Android putting it to sleep. They were spread across Home &
 * tabs and the end of the playback screen, under headings ("Interface",
 * "System") that said where they lived rather than what they did.
 */
import {
  SelectList,
  SettingsGroup,
  SettingsPage,
  SettingsScroll,
  SwitchList,
} from '@/components/SettingsUI';
import { useT } from '@/i18n';
import { haptic } from '@/lib/haptics';
import { type DefaultTab, useSettings } from '@/store/settings';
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
      </SettingsScroll>
    </SettingsPage>
  );
}
