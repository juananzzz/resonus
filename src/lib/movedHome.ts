/**
 * Paths into the app's own folder, after that folder has moved.
 *
 * iOS gives the app another container with an update, a sideload refresh or a
 * restored backup. The files go along, but what was written down as a full path
 * points at the old one: every download looked gone, and playing one dropped it
 * from the catalog. Pure, so it runs on Node; `appHome` is what the app calls.
 */
const MARK = '/Containers/Data/Application/';
const OLD_HOME = /file:\/\/[^"\s]*?\/Containers\/Data\/Application\/[0-9A-F-]{36}\/Documents\//gi;

/** Text with every path into an old home pointing at this one. */
export function movedText(text: string, home: string): string {
  return text.includes(MARK) ? text.replace(OLD_HOME, () => home) : text;
}

interface Db {
  getFirstAsync<T>(sql: string, params: string[]): Promise<T | null>;
  runAsync(sql: string, params: string[]): Promise<unknown>;
}

/** The same for columns of a database, given as table and column. */
export async function movedColumns(db: Db, columns: [string, string][], home: string): Promise<void> {
  for (const [table, col] of columns) {
    // One old home per turn: a row can be from any update before this one.
    for (let turn = 0; turn < 20; turn++) {
      const row = await db.getFirstAsync<{ v: string }>(
        `SELECT ${col} AS v FROM ${table} WHERE instr(replace(${col}, ?, ''), ?) > 0 LIMIT 1`,
        [home, MARK],
      );
      const old = row?.v.match(OLD_HOME)?.find((h) => h !== home);
      if (!old) break;
      await db.runAsync(`UPDATE ${table} SET ${col} = replace(${col}, ?, ?) WHERE instr(${col}, ?) > 0`, [
        old,
        home,
        old,
      ]);
    }
  }
}
