/** Themes in and out as `.json` files, to share them (`theme/custom`, docs/THEMES.md). */
import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import { themeFile, themeFromFile, type CustomTheme } from '@/theme/custom';

/** Far more than a theme takes: past this it is some other file. */
const MAX_BYTES = 100_000;

/** Writes the file and opens the share sheet; false when there is none. */
export async function shareTheme(theme: CustomTheme): Promise<boolean> {
  if (!(await Sharing.isAvailableAsync())) return false;
  const slug = theme.name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'theme';
  const file = new File(Paths.cache, `resonus-theme-${slug}.json`);
  file.create({ overwrite: true });
  file.write(themeFile(theme));
  await Sharing.shareAsync(file.uri, { mimeType: 'application/json', UTI: 'public.json' });
  return true;
}

/** Asks for a file. Null when nothing was picked; throws when it is no theme. */
export async function pickTheme(): Promise<CustomTheme | null> {
  const result = await DocumentPicker.getDocumentAsync({
    // Anything: chat apps hand a .json back as `application/octet-stream`.
    type: '*/*',
    copyToCacheDirectory: true,
    multiple: false,
  });
  if (result.canceled || !result.assets?.[0]) return null;
  const file = new File(result.assets[0].uri);
  const theme = (file.size ?? 0) <= MAX_BYTES ? themeFromFile(await file.text()) : null;
  if (!theme) throw new Error('Not a Resonus theme');
  return theme;
}
