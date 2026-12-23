/** The invite as a QR code: black on white whatever the theme, or readers miss it. */
import { memo, useMemo } from 'react';
import { PixelRatio, View } from 'react-native';

import { qrRows } from '@/lib/qr';
import { radius } from '@/theme';

export const JamQr = memo(function JamQr({ text, size }: { text: string; size: number }) {
  const rows = useMemo(() => qrRows(text), [text]);
  if (!rows) return null;
  // Whole pixels per square, so no hairlines show between them.
  const cell = Math.floor((size / (rows.length + 6)) * PixelRatio.get()) / PixelRatio.get();
  return (
    <View style={{ backgroundColor: '#fff', padding: cell * 3, borderRadius: radius.lg }}>
      {rows.map((row, y) => (
        <View key={y} style={{ flexDirection: 'row', height: cell, width: cell * row.length }}>
          {runs(row).map(({ at, length }) => (
            <View
              key={at}
              style={{
                position: 'absolute',
                left: at * cell,
                width: length * cell,
                height: cell,
                backgroundColor: '#000',
              }}
            />
          ))}
        </View>
      ))}
    </View>
  );
});

/** Neighbouring dark squares as one: a third of the views. */
function runs(row: boolean[]): { at: number; length: number }[] {
  const out: { at: number; length: number }[] = [];
  row.forEach((on, i) => {
    if (!on) return;
    const last = out[out.length - 1];
    if (last && last.at + last.length === i) last.length++;
    else out.push({ at: i, length: 1 });
  });
  return out;
}
