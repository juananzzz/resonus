/**
 * Whether the lines a text was laid out in cut a word in two. Android breaks
 * a word that is wider than the line wherever it runs out of room, with no
 * hyphen, so "Adult Contemporary" on a narrow card came out as "Adult Cont" /
 * "emporary". A line that ends in a space, or a next one that starts with one,
 * met at a gap between words; any other boundary landed inside one.
 */
export function cutsAWord(lines: string[]): boolean {
  for (let i = 0; i < lines.length - 1; i++) {
    const here = lines[i];
    const next = lines[i + 1];
    if (!here || !next) continue;
    if (/[\s\-/]$/.test(here) || /^\s/.test(next)) continue;
    return true;
  }
  return false;
}

/**
 * Whether a text came out whole in the lines it was laid out in: no word cut
 * in two, and nothing cut off at the end. Android may report either one for a
 * word too wide for its line: the word split with no hyphen, or, with a line
 * limit, the last line ending in "…" before the word does.
 */
export function laidOutWhole(lines: string[], text: string): boolean {
  if (cutsAWord(lines)) return false;
  return lines.join('').replace(/\s+/g, ' ').trim() === text.replace(/\s+/g, ' ').trim();
}
