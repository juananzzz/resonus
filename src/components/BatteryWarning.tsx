/**
 * Warns, on startup, that Android's battery optimization is restricting the
 * app — the usual reason playback dies in the background, a download stalls or
 * the sleep timer fires late.
 *
 * Asked once per launch, not once ever: the system re-restricts an app by
 * itself after a while without opening it, so «Later» has to mean later.
 * «Don't remind me» is the one that stops it for good (a switch in Settings ›
 * Playback brings it back).
 *
 * Once per launch is counted here, not per mount. This is only on screen with a
 * profile open, so leaving one and going back in builds it again, and it used
 * to ask again on the way: at that moment the settings still on hand are the
 * ones of the profile that left, or the factory ones, and either way the answer
 * given a minute ago was not among them. Turning the warning off, or answering
 * «Don't remind me», did not survive the round trip.
 */
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { useT } from '@/i18n';
import { isBatteryOptimized, openBatterySettings } from '@/lib/batteryOpt';
import { usePlayHistory } from '@/store/playHistory';
import { useSettings } from '@/store/settings';
import { Dialog } from './Dialog';

/** Whether this launch has already had its answer, whatever it was. */
let asked = false;

export function BatteryWarning() {
  const t = useT();
  const enabled = useSettings((s) => s.batteryWarning);
  const setEnabled = useSettings((s) => s.setBatteryWarning);
  const hydrated = useSettings((s) => s.hydrated);
  const historyRead = usePlayHistory((s) => s.hydrated);
  const [visible, setVisible] = useState(false);

  // Only once the settings are read from disk: before that `batteryWarning` is
  // its default (on), and someone who had turned it off would see it anyway.
  useEffect(() => {
    // Settings that arrive after it opened (a profile's own, read late) have
    // the last word.
    if (!enabled) setVisible(false);
    if (asked || !hydrated || !historyRead || !enabled || !isBatteryOptimized()) return;
    asked = true;
    // Nothing played yet: a first run is no time for it, the next launch is.
    if (usePlayHistory.getState().entries.length > 0) setVisible(true);
  }, [hydrated, historyRead, enabled]);

  // Coming back from the system screen: if it was granted there, the dialog
  // has nothing left to say, so it closes itself instead of waiting for an
  // answer that no longer matters.
  useEffect(() => {
    if (!visible) return;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active' && !isBatteryOptimized()) setVisible(false);
    });
    return () => sub.remove();
  }, [visible]);

  return (
    <Dialog
      visible={visible}
      title={t('Battery optimization is on')}
      message={t(
        'Android may stop playback in the background, interrupt downloads or delay the sleep timer. Allowing unrestricted battery use fixes it.',
      )}
      confirmLabel={t('Open settings')}
      neutral={{
        label: t("Don't remind me"),
        onPress: () => {
          setEnabled(false);
          setVisible(false);
        },
      }}
      onCancel={() => setVisible(false)}
      onConfirm={() => {
        setVisible(false);
        openBatterySettings();
      }}
    />
  );
}
