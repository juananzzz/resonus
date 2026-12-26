/**
 * Text cut to so many bytes, never through the middle of a character. File
 * names are limited to 255 bytes, not letters: an accented one takes two, a
 * Japanese one three and an emoji four.
 */
export function clipBytes(text: string, max: number): string {
  let bytes = 0;
  let out = '';
  for (const char of text) {
    const code = char.codePointAt(0)!;
    bytes += code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
    if (bytes > max) break;
    out += char;
  }
  return out;
}
