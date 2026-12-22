/**
 * The photo behind the screens (Settings › Appearance › Theme): picking one
 * and where it is kept. As with the custom font, settings hold the file's name
 * and never its path, which changes on iOS with an update.
 */
import { File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

/** Enough for a phone's width with no blur, and little to blur with it. */
const WIDTH = 720;

export function backdropUri(name: string): string {
  return new File(Paths.document, name).uri;
}

/** The new photo's name, or null when none was chosen. Throws if it can't be read. */
export async function pickBackdrop(previous: string | null): Promise<string | null> {
  const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
  const asset = res.assets?.[0];
  if (res.canceled || !asset) return null;
  const context = ImageManipulator.manipulate(asset.uri);
  if (!asset.width || asset.width > WIDTH) context.resize({ width: WIDTH });
  const image = await context.renderAsync();
  const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.85 });
  // A new name each time, so the image cache never shows the old one.
  const name = `backdrop-${Date.now()}.jpg`;
  new File(saved.uri).move(new File(Paths.document, name));
  if (previous) removeBackdrop(previous);
  return name;
}

export function removeBackdrop(name: string): void {
  try {
    new File(Paths.document, name).delete();
  } catch {
    // Already gone.
  }
}

/** The colour a little further round the wheel, to go with the one picked. */
export function companion(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => c / 255);
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  const h = !d ? 0 : max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  const s = max ? d / max : 0;
  const f = (k: number) => {
    const x = (k + h + 50 / 60) % 6;
    return Math.round(255 * max * (1 - s * Math.max(0, Math.min(x, 4 - x, 1))));
  };
  return `#${[f(5), f(3), f(1)].map((c) => c.toString(16).padStart(2, '0')).join('')}`;
}
