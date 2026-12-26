/** Themes in and out as `.json` files, to share them (`theme/custom`, docs/THEMES.md). */
import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import { hasIcon } from '@/components/Icon';
import { brokenLine, unknownIcons, type Problem } from '@/theme/check';
import { readThemeFile, themeFile, type CustomTheme } from '@/theme/custom';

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

export type Picked =
  | { theme: CustomTheme; problems: Problem[] }
  /** Not JSON: the line where it stops being it. */
  | { line: number }
  /** JSON, but no theme. */
  | { line: null };

/** Asks for a file. Null when nothing was picked. */
export async function pickTheme(): Promise<Picked | null> {
  const result = await DocumentPicker.getDocumentAsync({
    // Anything: chat apps hand a .json back as `application/octet-stream`.
    type: '*/*',
    copyToCacheDirectory: true,
    multiple: false,
  });
  if (result.canceled || !result.assets?.[0]) return null;
  const file = new File(result.assets[0].uri);
  if ((file.size ?? 0) > MAX_BYTES) return { line: null };
  const text = await file.text();
  // Something else altogether has no line worth pointing at.
  if (!/^[\s\uFEFF]*\{/.test(text)) return { line: null };
  const read = readThemeFile(text);
  if (!read) return { line: brokenLine(text) };
  return { theme: read.theme, problems: [...read.problems, ...unknownIcons(read.raw, hasIcon)] };
}
