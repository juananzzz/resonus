/** `movedHome` with this phone's folder. Only iOS moves it: nothing is looked at elsewhere. */
import { documentDirectory } from 'expo-file-system/legacy';
import type { SQLiteDatabase } from 'expo-sqlite';
import { Platform } from 'react-native';

import { movedColumns, movedText } from './movedHome';

const home = Platform.OS === 'ios' ? documentDirectory : null;

export function homeText(text: string): string {
  return home ? movedText(text, home) : text;
}

/** Call when opening a database that keeps paths, before anything reads it. */
export async function homeColumns(db: SQLiteDatabase, columns: [string, string][]): Promise<void> {
  if (home) await movedColumns(db, columns, home);
}
