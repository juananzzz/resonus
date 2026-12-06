/**
 * Settings › Player › Customize: the player's looks with a preview that never
 * leaves the screen.
 *
 * On the list of settings the preview headed the page, and most of what it
 * shows is set further down, where it had scrolled away. Here it stays at the
 * top at full size, and the settings sit under it in chips, one part of the
 * player each, few enough that none of them scrolls. A tap on a part of the
 * preview opens its chip: the thing to change is where the finger already is.
 *
 * The list stays as it was, with every one of these on it, so the search in
 * Settings still finds them. What a picture cannot show (the cover's gestures,
 * animated covers, the queue, lyrics) is only there.
 */
import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { canBlurBars } from '@/components/BarBlur';
import {
  MiniHomePreview,
  PHONE_H,
  PHONE_W,
  PlayerScreenPreview,
  type PreviewZone,
} from '@/components/PlayerPreview';
import { BackChevron } from '@/components/BackChevron';
import { SelectList, SettingsGroup, SettingsSafeArea, SwitchList } from '@/components/SettingsUI';
import { useAccent } from '@/hooks/useAccent';
import { useLocalProfile } from '@/hooks/useLocalProfile';
import { useScreenBottomPadding } from '@/hooks/useScreenBottomPadding';
import { centredPadding, useScreenSize } from '@/hooks/useScreenSize';
import { useT } from '@/i18n';
import { useAuthStore } from '@/store/auth';
import {
  type MiniPlayerButtons,
  type PlayerButtonKey,
  type PlayerButtonsLayout,
  type ScreenBackground,
  useSettings,
} from '@/store/settings';
import { fontSize, radius, spacing, themed, useTheme } from '@/theme';

type Chip = 'background' | 'elements' | 'controls' | 'bottom' | 'mini';

const CHIPS: { key: Chip; label: string }[] = [
  { key: 'background', label: 'Background' },
  { key: 'elements', label: 'Elements' },
  { key: 'controls', label: 'Buttons' },
  { key: 'bottom', label: 'Bottom row' },
  { key: 'mini', label: 'Mini player' },
];

/** Which chip a tap on each part of the preview opens. */
const ZONE_CHIP: Record<PreviewZone, Chip> = {
  screen: 'background',
  info: 'elements',
  controls: 'controls',
  bottom: 'bottom',
};
const CHIP_ZONE: Partial<Record<Chip, PreviewZone>> = {
  background: 'screen',
  elements: 'info',
  controls: 'controls',
  bottom: 'bottom',
};

/** The bottom row's buttons, by the names the Bottom row screen gives them. */
const BUTTON_LABEL: Record<PlayerButtonKey, string> = {
  devices: 'Devices',
  lyrics: 'Lyrics',
  speed: 'Playback speed',
  sleep: 'Sleep timer',
  queue: 'Queue',
};

/**
 * Share of the screen the preview takes; the chips get the rest, which holds
 * the longest chip's rows on a phone at a size a thumb can hit without care.
 * The mini player and the navigation bar stay off this screen (`isBareScreen`)
 * so that rest is all theirs.
 */
const STAGE_SHARE = 0.55;

export default function CustomizePlayer() {
  useTheme();
  const t = useT();
  const accent = useAccent();
  const { width } = useScreenSize();
  const bottomPad = useScreenBottomPadding();
  const [chip, setChip] = useState<Chip>('background');
  const [bodyH, setBodyH] = useState(0);
  // As tall as its share allows, less a hairline of air, and never wider
  // than the screen.
  const scale =
    bodyH > 0
      ? Math.min((bodyH * STAGE_SHARE - spacing.xs * 2) / PHONE_H, (width - spacing.lg * 2) / PHONE_W)
      : 0;

  const local = useLocalProfile();
  const canRate = useAuthStore((s) => !!s.auth && s.auth.serverType !== 'jellyfin');
  // The whole store: a page of settings repaints on any of them anyway.
  const s = useSettings();

  const options = (() => {
    switch (chip) {
      case 'background':
        // The same rows, order and words as the Player page, so the two read
        // as one set of settings in two places.
        return (
          <SettingsGroup>
            <SwitchList
              options={[
                {
                  label: t('Full-bleed artwork'),
                  description: t('Static covers in portrait. Replaces the background below; animated covers are set further down.'),
                  value: s.playerFullBleed,
                  onChange: s.setPlayerFullBleed,
                },
              ]}
            />
            <SelectList<ScreenBackground>
              label={t('Player background')}
              options={[
                { value: 'none', label: t('Plain') },
                { value: 'color', label: t('Cover color') },
                { value: 'cover', label: t('Blurred cover') },
              ]}
              value={s.playerBackground}
              onChange={s.setPlayerBackground}
            />
            <SwitchList
              options={[
                {
                  label: t('Fit cover art'),
                  description: t('Shows the whole cover even when it is not square.'),
                  value: s.fitCoverArt,
                  onChange: s.setFitCoverArt,
                },
              ]}
            />
          </SettingsGroup>
        );
      case 'elements':
        return (
          <SettingsGroup>
            <SwitchList
              options={[
                { label: t('Show album & year'), value: s.showAlbumInfo, onChange: s.setShowAlbumInfo },
                { label: t('Show quality label'), value: s.showAudioQuality, onChange: s.setShowAudioQuality },
                ...(canRate ? [{ label: t('Show rating'), value: s.showRating, onChange: s.setShowRating }] : []),
                ...(local
                  ? []
                  : [{ label: t('Show artist card'), value: s.showArtistCard, onChange: s.setShowArtistCard }]),
              ]}
            />
          </SettingsGroup>
        );
      case 'controls':
        return (
          <SettingsGroup>
            <SwitchList
              options={[
                { label: t('Swap favorite and menu'), value: s.swapPlayerButtons, onChange: s.setSwapPlayerButtons },
              ]}
            />
            <SelectList
              label={t('Skip buttons')}
              options={[
                { value: 0, label: t('No') },
                { value: 5, label: '5 s' },
                { value: 10, label: '10 s' },
                { value: 30, label: '30 s' },
              ]}
              value={s.seekButtonsSec}
              onChange={s.setSeekButtonsSec}
            />
          </SettingsGroup>
        );
      case 'bottom':
        return (
          <SettingsGroup>
            <SelectList<PlayerButtonsLayout>
              label={t('Arrangement')}
              value={s.playerButtonsLayout}
              onChange={s.setPlayerButtonsLayout}
              options={[
                { value: 'centered', label: t('Grouped in the middle') },
                { value: 'spread', label: t('Spread across the width') },
                { value: 'split', label: t('Devices on the left') },
              ]}
            />
            <SwitchList
              options={s.playerButtons.map((b) => ({
                label: t(BUTTON_LABEL[b.key]),
                value: b.enabled,
                onChange: (v: boolean) => s.setPlayerButton(b.key, v),
              }))}
            />
          </SettingsGroup>
        );
      case 'mini':
        return (
          <SettingsGroup>
            <SwitchList
              options={[
                { label: t('Colored mini player'), value: s.miniPlayerColorBackground, onChange: s.setMiniPlayerColorBackground },
                // Android draws the blur from Android 12 on (see `BarBlur`).
                ...(canBlurBars
                  ? [{ label: t('Mini player blur'), value: s.blurMiniPlayer, onChange: s.setBlurMiniPlayer }]
                  : []),
                { label: t('Pill-shaped mini player'), value: s.miniPlayerPills, onChange: s.setMiniPlayerPills },
                { label: t('Show progress bar'), value: s.miniPlayerProgress, onChange: s.setMiniPlayerProgress },
              ]}
            />
            <SelectList<MiniPlayerButtons>
              label={t('Buttons next to play')}
              options={[
                { value: 'favorite', label: t('Favorite') },
                { value: 'next', label: t('Next') },
                { value: 'previousNext', label: t('Previous and next') },
                { value: 'none', label: t('None') },
              ]}
              value={s.miniPlayerButtons}
              onChange={s.setMiniPlayerButtons}
            />
          </SettingsGroup>
        );
    }
  })();

  const label = (key: Chip) => t(CHIPS.find((c) => c.key === key)!.label);

  return (
    <SettingsSafeArea>
      {/* No title bar: the preview is the page, and the height a header took
          is what it needs. The way back floats in the corner, beside the
          phone, where nothing else is. */}
      <View style={{ flex: 1 }} onLayout={(e) => setBodyH(e.nativeEvent.layout.height)}>
        <BackChevron size={28} style={styles.back} />
        <View style={[styles.stage, { height: bodyH * STAGE_SHARE }]}>
          {scale > 0 ? (
            chip === 'mini' ? (
              <MiniHomePreview scale={scale} />
            ) : (
              <PlayerScreenPreview
                scale={scale}
                zone={CHIP_ZONE[chip]}
                onZone={(z) => setChip(ZONE_CHIP[z])}
                zoneLabel={(z) => label(ZONE_CHIP[z])}
              />
            )
          ) : null}
        </View>
        <View style={styles.panel}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.chipRow}
            contentContainerStyle={[styles.chips, { paddingHorizontal: centredPadding(width, spacing.lg) }]}
          >
            {CHIPS.map((c) => {
              const on = c.key === chip;
              return (
                <Pressable
                  key={c.key}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: on }}
                  style={[styles.chip, on && { backgroundColor: accent }]}
                  onPress={() => setChip(c.key)}
                >
                  <Text style={[styles.chipText, on && styles.chipTextOn]}>{t(c.label)}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
          {/* Scrolls only where a phone is short or the type is large: on most
              it holds a chip's few rows without moving. */}
          <ScrollView
            contentContainerStyle={{
              paddingHorizontal: centredPadding(width, spacing.lg),
              paddingBottom: bottomPad,
              gap: spacing.sm,
            }}
          >
            {options}
          </ScrollView>
        </View>
      </View>
    </SettingsSafeArea>
  );
}

const styles = themed((colors) => ({
  stage: { alignItems: 'center', justifyContent: 'center' },
  back: { position: 'absolute', top: spacing.md, left: spacing.lg, zIndex: 1 },
  // The page's own ground, as on every settings screen: the rows' cards are
  // the surface colour and would vanish into a panel of the same one.
  panel: {
    flex: 1,
    backgroundColor: colors.background,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    paddingTop: spacing.sm,
  },
  chipRow: { flexGrow: 0, marginBottom: spacing.xs },
  chips: { gap: spacing.sm },
  chip: {
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceHighlight,
  },
  chipText: { color: colors.textSecondary, fontSize: fontSize.sm, fontWeight: '500' },
  chipTextOn: { color: colors.onAccent },
}));
