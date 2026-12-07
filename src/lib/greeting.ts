/** Home's greeting by the time of day, in one place so the previews say what Home says. */
import type { TFunction } from '@/i18n';
import { greetingHours } from '@/i18n/languages';
import type { Language } from '@/store/settings';

export function timeGreeting(t: TFunction, language: Language, hour = new Date().getHours()): string {
  const [morning, afternoon, evening] = greetingHours(language);
  return hour >= morning && hour < afternoon
    ? t('Good morning')
    : hour >= afternoon && hour < evening
      ? t('Good afternoon')
      : hour >= evening
        ? t('Good evening')
        : t('Good night');
}
