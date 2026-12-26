/**
 * What of a theme's file did not make it into the theme, to say it to whoever
 * wrote it: a key that does not exist, a value that is not one, a number that
 * was brought into range. Found by comparing the two, so nothing the readers
 * learn to take has to be written down again here.
 */

export interface Problem {
  /** Where in the file: `advanced.sizes.space`, `layout.tabs[2]`. */
  path: string;
  /** What it says there, short. */
  value: string;
  /** What was used instead, when it is another value of the same thing. */
  used?: string;
}

type Raw = Record<string, unknown>;

/** The app's own, or a mark of the format. */
const IGNORED = new Set(['id', 'resonusTheme']);

const isObj = (v: unknown): v is Raw => !!v && typeof v === 'object' && !Array.isArray(v);

const short = (v: unknown): string => {
  const s = JSON.stringify(v) ?? String(v);
  return s.length > 32 ? `${s.slice(0, 31)}…` : s;
};

const same = (a: unknown, b: unknown) =>
  a === b || (typeof a === 'string' && typeof b === 'string' && a.trim().toLowerCase() === b.toLowerCase());

/** Whether an entry of a list is this one of the entries that were kept. */
function matches(raw: unknown, kept: unknown): boolean {
  if (isObj(kept)) {
    if (typeof raw === 'string') return kept.to === raw || kept.name === raw;
    return isObj(raw) && ['type', 'to', 'id'].every((k) => !(k in kept) || same(raw[k], kept[k]));
  }
  if (Array.isArray(kept)) return (Array.isArray(raw) ? raw : [raw]).some((x) => kept.includes(x));
  return same(raw, kept);
}

function compare(raw: unknown, kept: unknown, path: string, out: Problem[]): void {
  if (Array.isArray(raw) && Array.isArray(kept)) {
    const plain = kept.every((x) => typeof x !== 'object');
    let from = 0;
    raw.forEach((x, i) => {
      // A list of words may come out in another order; one of things may not.
      const at = kept.findIndex((k, j) => (plain || j >= from) && matches(x, k));
      if (at < 0) out.push({ path: `${path}[${i + 1}]`, value: short(x) });
      else {
        if (typeof x === 'object') compare(x, kept[at], `${path}[${i + 1}]`, out);
        if (!plain) from = at + 1;
      }
    });
    return;
  }
  if (isObj(raw)) {
    for (const [key, v] of Object.entries(raw)) {
      const at = path ? `${path}.${key}` : key;
      if (!path && IGNORED.has(key)) continue;
      const own = isObj(kept) && Object.prototype.hasOwnProperty.call(kept, key) ? kept[key] : undefined;
      if (own !== undefined) compare(v, own, at, out);
      // An empty block says nothing, so nothing of it is missing.
      else if (!isObj(v) || Object.keys(v).length === 0) {
        if (!isObj(v)) out.push({ path: at, value: short(v) });
      } else compare(v, undefined, at, out);
    }
    return;
  }
  if (!same(raw, kept)) {
    const used = typeof kept === typeof raw && kept !== undefined && !isObj(kept) ? short(kept) : undefined;
    out.push({ path, value: short(raw), ...(used ? { used } : null) });
  }
}

/** Every place where the theme is not what its file says. */
export function problemsOf(raw: unknown, theme: unknown): Problem[] {
  const out: Problem[] = [];
  compare(raw, theme, '', out);
  return out;
}

/** The icons a file names that there is no drawing for. */
export function unknownIcons(raw: unknown, exists: (name: string) => boolean): Problem[] {
  const out: Problem[] = [];
  const walk = (v: unknown, path: string) => {
    if (Array.isArray(v)) v.forEach((x, i) => walk(x, `${path}[${i + 1}]`));
    else if (isObj(v)) {
      for (const [key, x] of Object.entries(v)) {
        const at = path ? `${path}.${key}` : key;
        if (key === 'icon' && typeof x === 'string' && !exists(x)) out.push({ path: at, value: short(x) });
        else if (path === 'advanced' && key === 'icons' && isObj(x)) {
          for (const [from, to] of Object.entries(x)) {
            if (!exists(from)) out.push({ path: at, value: short(from) });
            else if (typeof to === 'string' && !exists(to)) out.push({ path: `${at}.${from}`, value: short(to) });
          }
        } else walk(x, at);
      }
    }
  };
  walk(raw, '');
  return out;
}

/** The line where a text stops being JSON, or null when it is. */
export function brokenLine(text: string): number | null {
  let i = 0;
  const fail = (): never => {
    throw i;
  };
  const blank = () => {
    while (i < text.length && /[\s\uFEFF]/.test(text[i])) i++;
  };
  const word = (pattern: RegExp) => {
    pattern.lastIndex = i;
    const m = pattern.exec(text);
    if (!m) return fail();
    i += m[0].length;
  };
  const string = () => word(/"(?:[^"\\\n]|\\.)*"/y);
  const list = (close: string, item: () => void) => {
    i++;
    blank();
    if (text[i] === close) return void i++;
    for (;;) {
      blank();
      item();
      blank();
      if (text[i] === close) return void i++;
      if (text[i] !== ',') fail();
      i++;
    }
  };
  const value = (): void => {
    blank();
    if (text[i] === '{') {
      list('}', () => {
        string();
        blank();
        if (text[i] !== ':') fail();
        i++;
        value();
      });
    } else if (text[i] === '[') list(']', value);
    else if (text[i] === '"') string();
    else word(/true|false|null|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/y);
  };
  try {
    value();
    blank();
    if (i < text.length) fail();
    return null;
  } catch (at) {
    if (typeof at !== 'number') throw at;
    // A missing comma is noticed on the next line: point at the one before.
    const before = text.slice(0, at).trimEnd();
    return before.split('\n').length;
  }
}
