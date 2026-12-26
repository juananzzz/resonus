/**
 * The app's icons: Phosphor, spoken to in Ionicons names.
 *
 * Every screen was written against Ionicons, whose names say both what the
 * icon is and whether it is filled (`heart`) or drawn in outline
 * (`heart-outline`). `icon-map.json` keeps that vocabulary and says which
 * Phosphor icon, and which of its two weights, answers to each name, so the
 * call sites stay as they were. A name the map doesn't know is drawn by
 * Ionicons, which is what a new icon looks like until it is added there and
 * `pnpm icons` is run.
 */
import { createIconSet } from '@expo/vector-icons';
import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps } from 'react';

import MAP from './icon-map.json';
import { FILL, REGULAR } from './iconGlyphs';
import { iconSize, look } from '@/theme';
import { iconIn } from '@/theme/advanced';

const Regular = createIconSet(REGULAR, 'phosphor', require('../../assets/fonts/Phosphor.ttf'));
const Fill = createIconSet(FILL, 'phosphor-fill', require('../../assets/fonts/Phosphor-Fill.ttf'));

const map = MAP as unknown as Record<string, [string, 'r' | 'f']>;

/** Filled or not is what these say (a favourite, a rating), so no theme changes them. */
const SAYS_IT_FILLED = /^(heart|star|pin|arrow-down-circle|cloud-done)/;

type Props = ComponentProps<typeof Ionicons>;

/** Whether there is a drawing by that name (docs/THEMES.md: Ionicons'). */
export const hasIcon = (name: string) => name in map || name in Ionicons.glyphMap;

export default function Icon({ name: asked, size: askedSize, ...rest }: Props) {
  const name = iconIn(look().advanced.icons, asked as string, hasIcon) as Props['name'];
  const props = typeof askedSize === 'number' ? { ...rest, size: iconSize(askedSize) } : rest;
  const to = map[name as string];
  if (!to) return <Ionicons name={name} {...props} />;
  const { icons } = look();
  const [glyph, own] = to;
  // A theme can ask for one weight throughout, where the glyph has it.
  const weight = SAYS_IT_FILLED.test(name as string) ? own : icons === 'filled' && glyph in FILL ? 'f' : icons === 'outline' && glyph in REGULAR ? 'r' : own;
  return weight === 'f' ? <Fill name={glyph} {...props} /> : <Regular name={glyph} {...props} />;
}

/** The names `Icon` takes, for props typed as `keyof typeof Icon.glyphMap`. */
Icon.glyphMap = Ionicons.glyphMap;
