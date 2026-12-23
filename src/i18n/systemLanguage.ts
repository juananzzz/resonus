/**
 * Which of our languages the phone is set to, for a first start that has no
 * language saved yet. Someone who never picks one follows the phone; picking
 * one in settings saves it and that wins from then on.
 */

/** The language in `codes` that best fits a locale tag like `es-MX`, if any. */
export function matchLanguage<C extends string>(tag: string, codes: readonly C[]): C | undefined {
  const t = tag.replace(/_/g, '-').toLowerCase();
  const exact = codes.find((c) => c.toLowerCase() === t);
  if (exact) return exact;
  const [base, ...rest] = t.split('-');
  // Traditional Chinese is not ours to offer in Simplified.
  if (base === 'zh' && rest.some((p) => p === 'hant' || p === 'tw' || p === 'hk' || p === 'mo')) return undefined;
  return codes.find((c) => c.toLowerCase().split('-')[0] === base);
}

/** The phone's locale tag, or '' where it can't be read. */
export function systemLocale(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().locale ?? '';
  } catch {
    return '';
  }
}
