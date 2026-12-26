/** Under a button that is on, when the accent is black or white and its icon
 *  would look the same as when it is off. */
import { View } from 'react-native';

import { colors, useTheme } from '@/theme';

export function OnDot({ on }: { on: boolean }) {
  useTheme();
  if (!on || !colors.accentPlain) return null;
  return (
    <View
      pointerEvents="none"
      style={{
        position: 'absolute',
        alignSelf: 'center',
        bottom: -8,
        width: 5,
        height: 5,
        borderRadius: 3,
        backgroundColor: colors.accent,
      }}
    />
  );
}
