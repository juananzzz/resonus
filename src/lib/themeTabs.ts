/**
 * The tabs of the bar: the ones of the settings, or the ones of the theme that
 * is on when it brings its own (`theme/layout`).
 */
import type Icon from '@/components/Icon';
import type { TFunction } from '@/i18n';
import { OWN_TABS, TABS, type TabSegment } from '@/lib/tabOrigin';
import { look } from '@/theme';
import type { GoTo } from '@/theme/layout';

type IconName = keyof typeof Icon.glyphMap;

export interface BarTab {
  segment: TabSegment;
  href: string;
  label: string;
  /** Said as it is, not translated: a theme's own words. */
  own?: string;
  icon: string;
}

/** The place a theme's own screen has among the tabs, or undefined. */
export function ownTabOf(id: string): TabSegment | undefined {
  const i = look().layout.screens.findIndex((s) => s.id === id);
  return i < 0 ? undefined : OWN_TABS[i];
}

const PAGE: Record<string, { label: string; icon: string }> = {
  queue: { label: 'Queue', icon: 'layers' },
  history: { label: 'History', icon: 'time' },
  favorites: { label: 'Favorites', icon: 'heart' },
  settings: { label: 'Settings', icon: 'settings' },
  player: { label: 'Player', icon: 'play' },
  lyrics: { label: 'Lyrics', icon: 'mic' },
  shuffle: { label: 'Shuffle', icon: 'shuffle' },
};

/** Where a name in a theme leads. */
export function hrefOf(to: string): string {
  const own = ownTabOf(to);
  return own ? `/${own}` : (TABS.find((x) => x.segment === to)?.href ?? `/${to}`);
}

export function iconOf(item: GoTo): IconName {
  const icon = item.icon ?? TABS.find((x) => x.segment === item.to)?.icon ?? PAGE[item.to]?.icon ?? 'albums';
  return icon as IconName;
}

export function labelOf(item: GoTo, t: TFunction): string {
  const screen = look().layout.screens.find((s) => s.id === item.to);
  return (
    item.label ?? screen?.title ?? t(TABS.find((x) => x.segment === item.to)?.label ?? PAGE[item.to]?.label ?? item.to)
  );
}

/** The theme's tabs, or null when it leaves them to the settings. */
export function themeTabs(t: TFunction): BarTab[] | null {
  const { tabs } = look().layout;
  if (tabs.length === 0) return null;
  return tabs.map((tab) => ({
    segment: ownTabOf(tab.to) ?? (tab.to as TabSegment),
    href: hrefOf(tab.to),
    label: '',
    own: labelOf(tab, t),
    icon: iconOf(tab),
  }));
}
