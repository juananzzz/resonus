/**
 * What sharing some lines of a song's lyrics sends: the lines, in the song's
 * order whatever order they were picked in, and who they are by. Pure, for the
 * lyrics screen and its tests.
 */

/**
 * The lines picked, top to bottom, then "— Title · Artist". Lines with nothing
 * to read (the ♪ rows of an instrumental gap) are left out rather than sent as
 * blank lines, and an index outside the lyrics is ignored.
 */
export function lyricsShareText(
  lines: readonly { value: string }[],
  picked: Iterable<number>,
  title?: string,
  artist?: string,
): string {
  const text = [...new Set(picked)]
    .filter((i) => Number.isInteger(i) && i >= 0 && i < lines.length)
    .sort((a, b) => a - b)
    .map((i) => lines[i].value.trim())
    .filter((line) => line.length > 0)
    .join('\n');
  const by = [title?.trim(), artist?.trim()].filter(Boolean).join(' · ');
  if (!by) return text;
  return text ? `${text}\n\n— ${by}` : `— ${by}`;
}
