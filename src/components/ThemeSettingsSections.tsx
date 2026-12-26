/**
 * The Theme, Background, Accent color and Font chips of Settings › Appearance:
 * the mode (dark, light, the phone's own or by the clock); what is behind the
 * screens; the accent colour of whichever mode is on screen, each keeping its
 * own; and the app's font, a bundled one or a
 * file of the listener's. All of it applies the moment it is chosen, to the
 * whole app, the preview beside it included.
 */
import * as DocumentPicker from 'expo-document-picker';
import * as Font from 'expo-font';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { ColorPickerDialog } from '@/components/ColorPickerDialog';
import { Dialog } from '@/components/Dialog';
import Icon from '@/components/Icon';
import { SegmentedTabs, SelectList, SettingRow, SettingsGroup, SliderRow, SwitchList } from '@/components/SettingsUI';
import { useT } from '@/i18n';
import { pickBackdrop } from '@/lib/backdrop';
import { importCustomFont, removeCustomFontFiles } from '@/lib/customFont';
import { systemAccentAvailable } from '@/lib/materialYou';
import {
  ACCENT_CHOICES,
  ACCENT_OPTIONS,
  ART_ACCENTS,
  APP_FONT_LABELS,
  ART_DEEP_OPTIONS,
  ART_OPTIONS,
  type AppFont,
  BACKDROP_BLUR_MAX,
  BACKDROP_INTENSITY_MAX,
  BACKDROP_INTENSITY_MIN,
  type BackdropColorStyle,
  type BackdropKind,
  type TextSize,
  useSettings,
} from '@/store/settings';
import { useToast } from '@/store/toast';
import {
  BACKGROUND_TINTS,
  fontSize,
  groundOf,
  PLAIN_ACCENT,
  radius,
  spacing,
  themed,
  type BackgroundTint,
  type ThemePreference,
  useTheme,
  useThemeMode,
} from '@/theme';

/** The hours a scheduled theme can change at. */
const HOURS = Array.from({ length: 24 }, (_, h) => ({
  value: h,
  label: `${String(h).padStart(2, '0')}:00`,
}));

/** In the order they are offered, the default first. */
const TINTS: { key: BackgroundTint; name: string }[] = [
  { key: 'blue', name: 'Blue' },
  { key: 'neutral', name: 'Neutral' },
  { key: 'purple', name: 'Purple' },
  { key: 'green', name: 'Green' },
  { key: 'warm', name: 'Warm' },
  { key: 'teal', name: 'Teal' },
  { key: 'rose', name: 'Rose' },
  { key: 'olive', name: 'Olive' },
];

/** The backgrounds, each drawn as the card grey it gives in the appearance on screen. */
function TintSwatches({
  value,
  onPick,
  dimmed,
  light,
}: {
  value: BackgroundTint;
  onPick: (tint: BackgroundTint) => void;
  dimmed: boolean;
  light: boolean;
}) {
  const t = useT();
  return (
    <View style={[styles.swatches, dimmed && styles.dimmed]}>
      {TINTS.map(({ key, name }) => {
        const active = key === value;
        return (
          <Pressable
            key={key}
            onPress={() => onPick(key)}
            accessibilityRole="button"
            accessibilityLabel={t(name)}
            accessibilityState={{ selected: active }}
            style={[
              styles.swatch,
              styles.tintSwatch,
              { backgroundColor: BACKGROUND_TINTS[key][light ? 'light' : 'dark'].surfaceHighlight },
              active && styles.swatchActive,
            ]}
          >
            {active ? <Icon name="checkmark" size={24} color={light ? '#000' : '#FFF'} /> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

/** The row of colours. Which appearance it is picking for is the one on screen;
 *  see the note where it is used. */
function Swatches({
  options = ACCENT_OPTIONS,
  value,
  onPick,
  disabled,
  paint,
}: {
  options?: { name: string; color: string }[];
  value: string;
  onPick: (hex: string) => void;
  /** While the wallpaper's accent is in force: the tick still says what comes
   *  back when it goes off, but nothing here applies. */
  disabled?: boolean;
  /** What a colour ends up as where it is used, when that is not itself. */
  paint?: (hex: string) => string;
}) {
  const t = useT();
  return (
    <View
      style={[styles.swatches, disabled && styles.swatchesOff]}
      pointerEvents={disabled ? 'none' : 'auto'}
    >
      {options.map((opt) => {
        const active = opt.color.toLowerCase() === value.toLowerCase();
        return (
          <Pressable
            key={opt.color}
            onPress={() => onPick(opt.color)}
            accessibilityRole="button"
            accessibilityLabel={t(opt.name)}
            style={[styles.swatch, { backgroundColor: paint?.(opt.color) ?? opt.color }, styles.ringed, active && styles.swatchActive]}
          >
            {/* The swatches are the colours as named — the vivid ones — in
                both appearances. What the light theme paints with is a darkened version
                of whichever one is picked (see `readableOn` in the theme):
                the same colour, taken down to where it can be read on
                white. */}
            {active ? <Icon name="checkmark" size={24} color={tickOn(paint?.(opt.color) ?? opt.color)} /> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

/** Black or white, whichever reads on `hex`. */
function tickOn(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  const y = 0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255);
  return y > 140 ? '#000' : '#FFF';
}

/** The user's own colour, and the way into making or changing it. */
function CustomSwatch({
  color,
  active,
  onPick,
  onEdit,
}: {
  color: string;
  active: boolean;
  onPick: () => void;
  onEdit: () => void;
}) {
  const t = useT();
  const colors = useTheme();
  return (
    <View style={styles.swatches}>
      {color ? (
        <Pressable
          onPress={onPick}
          accessibilityRole="button"
          accessibilityLabel={t('Custom color')}
          accessibilityState={{ selected: active }}
          style={[styles.swatch, { backgroundColor: color }, styles.ringed, active && styles.swatchActive]}
        >
          {active ? <Icon name="checkmark" size={24} color={tickOn(color)} /> : null}
        </Pressable>
      ) : null}
      <Pressable
        onPress={onEdit}
        accessibilityRole="button"
        accessibilityLabel={color ? t('Edit custom color') : t('Create custom color')}
        style={[styles.swatch, styles.tintSwatch, { backgroundColor: colors.surfaceHighlight }]}
      >
        <Icon name={color ? 'create-outline' : 'add'} size={24} color={colors.text} />
      </Pressable>
    </View>
  );
}

/** What is behind every screen: the flat grey, a photo or a colour. */
export function BackgroundSettings() {
  const mode = useThemeMode();
  const t = useT();
  const toast = useToast((s) => s.show);
  const kind = useSettings((s) => s.backdrop);
  const setKind = useSettings((s) => s.setBackdrop);
  const photo = useSettings((s) => s.backdropPhoto);
  const setPhoto = useSettings((s) => s.setBackdropPhoto);
  const color = useSettings((s) => s.backdropColor);
  const setColor = useSettings((s) => s.setBackdropColor);
  const colorStyle = useSettings((s) => s.backdropColorStyle);
  const setColorStyle = useSettings((s) => s.setBackdropColorStyle);
  const pureBlack = useSettings((s) => s.pureBlack);
  const backgroundTint = useSettings((s) => s.backgroundTint);
  const setBackgroundTint = useSettings((s) => s.setBackgroundTint);
  const blur = useSettings((s) => s.backdropBlur);
  const setBlur = useSettings((s) => s.setBackdropBlur);
  const intensity = useSettings((s) => s.backdropIntensity);
  const setIntensity = useSettings((s) => s.setBackdropIntensity);
  const [picking, setPicking] = useState(false);
  const [mixing, setMixing] = useState(false);
  const preset = [...ACCENT_OPTIONS, ...ART_OPTIONS, ...ART_DEEP_OPTIONS].some((o) => o.color.toLowerCase() === color.toLowerCase());

  async function choose() {
    if (picking) return;
    setPicking(true);
    try {
      const name = await pickBackdrop(photo);
      if (!name) return;
      setPhoto(name);
      setKind('photo');
    } catch {
      toast(t("Couldn't open the photo"));
    } finally {
      setPicking(false);
    }
  }

  return (
    <>
      <SegmentedTabs<BackdropKind>
        value={kind}
        // Without a photo yet there is nothing to show: it asks for one first.
        onChange={(next) => (next === 'photo' && !photo ? void choose() : setKind(next))}
        options={[
          { value: 'none', label: t('None::background') },
          { value: 'photo', label: t('Photo') },
          { value: 'color', label: t('Color') },
        ]}
      />
      <View style={styles.gap} />
      {kind === 'none' ? (
        <>
          <Text style={styles.subLabel}>{t('Tone')}</Text>
          {/* Still pickable with pure black, for when it is turned off; dimmed
              so it is clear it is not what is on screen. */}
          <TintSwatches
            value={backgroundTint}
            onPick={setBackgroundTint}
            dimmed={mode !== 'light' && pureBlack}
            light={mode === 'light'}
          />
        </>
      ) : (
        <>
          {kind === 'color' ? (
            <>
              <SelectList<BackdropColorStyle>
                collapsible={false}
                value={colorStyle}
                onChange={setColorStyle}
                options={[
                  { value: 'plain', label: t('Plain') },
                  { value: 'gradient', label: t('Gradient') },
                ]}
              />
              <View style={styles.gap} />
              {/* Plain, each is the shade it leaves behind the text, so the one
                  ticked is the one on screen. */}
              <Swatches value={color} onPick={setColor} paint={colorStyle === 'plain' ? groundOf : undefined} />
              <Text style={[styles.subLabel, styles.secondSubLabel]}>Resonus</Text>
              <Swatches
                options={mode !== 'light' && colorStyle === 'plain' ? ART_DEEP_OPTIONS : ART_OPTIONS}
                value={color}
                onPick={setColor}
                paint={colorStyle === 'plain' ? groundOf : undefined}
              />
              <View style={styles.gap} />
              <CustomSwatch
                color={preset ? '' : colorStyle === 'plain' ? groundOf(color) : color}
                active={!preset}
                onPick={() => {}}
                onEdit={() => setMixing(true)}
              />
              <View style={styles.gap} />
            </>
          ) : null}
          {kind === 'color' && colorStyle === 'plain' ? null : (
          <SettingsGroup>
            {kind === 'photo' ? (
              <SettingRow label={t('Change photo')} icon="image-outline" onPress={() => void choose()} />
            ) : null}
            {kind === 'photo' ? (
              <SliderRow
                label={t('Blur')}
                value={blur}
                max={BACKDROP_BLUR_MAX}
                step={5}
                formatValue={(v) => `${Math.round((v / BACKDROP_BLUR_MAX) * 100)} %`}
                onChange={setBlur}
              />
            ) : null}
            <SliderRow
              label={t('Intensity')}
              value={intensity}
              min={BACKDROP_INTENSITY_MIN}
              max={BACKDROP_INTENSITY_MAX}
              step={5}
              formatValue={(v) => `${Math.round((v / BACKDROP_INTENSITY_MAX) * 100)} %`}
              onChange={setIntensity}
            />
          </SettingsGroup>
          )}
        </>
      )}
      {mixing ? (
        <ColorPickerDialog
          initialColor={color}
          onCancel={() => setMixing(false)}
          onSave={(hex) => {
            setMixing(false);
            setColor(hex);
          }}
        />
      ) : null}
    </>
  );
}

export function ThemeSettings() {
  // Repaints on a change of appearance or accent: a stack keeps this screen
  // mounted while you are on another one, out of reach of anything else.
  useThemeMode();
  const t = useT();
  const themeMode = useSettings((s) => s.themeMode);
  const setThemeMode = useSettings((s) => s.setThemeMode);
  const themeLightFrom = useSettings((s) => s.themeLightFrom);
  const setThemeLightFrom = useSettings((s) => s.setThemeLightFrom);
  const themeDarkFrom = useSettings((s) => s.themeDarkFrom);
  const setThemeDarkFrom = useSettings((s) => s.setThemeDarkFrom);
  const pureBlack = useSettings((s) => s.pureBlack);
  const setPureBlack = useSettings((s) => s.setPureBlack);

  return (
    <>
        {/* "Mode" and not "Appearance": Appearance is the screen this sits
            on, and two headings with the same word read as a mistake. */}
        <Text style={styles.label}>{t('Mode')}</Text>
        <SelectList<ThemePreference>
          collapsible={false}
          value={themeMode}
          onChange={setThemeMode}
          options={[
            { value: 'system', label: t('System') },
            { value: 'dark', label: t('Dark') },
            { value: 'light', label: t('Light') },
            { value: 'schedule', label: t('Scheduled') },
          ]}
        />
        {themeMode === 'schedule' ? (
          <>
            <View style={styles.gap} />
            <SettingsGroup>
              <SelectList<number>
                label={t('Light from')}
                options={HOURS}
                value={themeLightFrom}
                onChange={setThemeLightFrom}
              />
              <SelectList<number>
                label={t('Dark from')}
                options={HOURS}
                value={themeDarkFrom}
                onChange={setThemeDarkFrom}
              />
            </SettingsGroup>
          </>
        ) : null}
        {/* A variant of dark rather than a fourth mode, so following the
            system still works with it. */}
        <View style={styles.gap} />
        <SwitchList
          options={[
            {
              label: t('Pure black'),
              // It only changes the dark theme: with Light picked it has
              // nothing to do, so it greys out and says why (#114).
              description: themeMode === 'light' ? t('Only for the dark theme') : undefined,
              value: pureBlack,
              onChange: setPureBlack,
              disabled: themeMode === 'light',
            },
          ]}
        />

    </>
  );
}

export function AccentSettings() {
  // The appearance on screen is the one being given a colour.
  const mode = useThemeMode();
  const t = useT();
  const accentColor = useSettings((s) => s.accentColor);
  const accentColorLight = useSettings((s) => s.accentColorLight);
  const setAccentColor = useSettings((s) => s.setAccentColor);
  const customAccentColor = useSettings((s) => s.customAccentColor);
  const setCustomAccentColor = useSettings((s) => s.setCustomAccentColor);
  const systemAccent = useSettings((s) => s.systemAccent);
  const setSystemAccent = useSettings((s) => s.setSystemAccent);
  const [pickerOpen, setPickerOpen] = useState(false);
  const accent = mode === 'light' ? accentColorLight : accentColor;
  // The swatches go grey rather than away while the wallpaper decides: they
  // are the choice kept underneath for when the switch goes back off.
  const usingSystem = systemAccentAvailable && systemAccent;

  return (
    <>
        {/* One row, and it belongs to the appearance you are looking at: each
            keeps its own colour, so switching mode brings back the one chosen
            there rather than repainting it with the other's. Nothing has to say
            so on screen — the ticked swatch is already the answer. */}
        {/* Only where there is a wallpaper accent to take (Android 12 and up):
            a switch that can do nothing is a question with no answer. */}
        {systemAccentAvailable ? (
          <>
            <SwitchList
              options={[
                {
                  label: t('Use the system colors'),
                  description: t('The accent Android takes from the wallpaper'),
                  value: systemAccent,
                  onChange: setSystemAccent,
                },
              ]}
            />
            <View style={styles.gap} />
          </>
        ) : null}
        <Text style={styles.subLabel}>{t('Palette')}</Text>
        <Swatches
          options={ACCENT_CHOICES}
          value={accent}
          onPick={(hex) => setAccentColor(hex, mode)}
          paint={(hex) => (hex === PLAIN_ACCENT && mode === 'light' ? '#000000' : hex)}
          disabled={usingSystem}
        />
        <Text style={[styles.subLabel, styles.secondSubLabel]}>Resonus</Text>
        <Swatches
          options={ART_ACCENTS}
          value={accent}
          onPick={(hex) => setAccentColor(hex, mode)}
          disabled={usingSystem}
        />
        <Text style={[styles.subLabel, styles.secondSubLabel]}>{t('Custom::color')}</Text>
        <View
          style={usingSystem && styles.swatchesOff}
          pointerEvents={usingSystem ? 'none' : 'auto'}
        >
        <CustomSwatch
          color={customAccentColor}
          active={!!customAccentColor && customAccentColor.toLowerCase() === accent.toLowerCase()}
          onPick={() => setAccentColor(customAccentColor, mode)}
          onEdit={() => setPickerOpen(true)}
        />
        </View>
        {pickerOpen ? (
          <ColorPickerDialog
            initialColor={customAccentColor || accent}
            onCancel={() => setPickerOpen(false)}
            onSave={(hex) => {
              setPickerOpen(false);
              setCustomAccentColor(hex);
              setAccentColor(hex, mode);
            }}
          />
        ) : null}
    </>
  );
}

export function FontSettings() {
  useTheme();
  const t = useT();
  const appFont = useSettings((s) => s.appFont);
  const setAppFont = useSettings((s) => s.setAppFont);
  const customFontFamily = useSettings((s) => s.customFontFamily);
  const customFontUri = useSettings((s) => s.customFontUri);
  const setCustomFont = useSettings((s) => s.setCustomFont);
  const textSize = useSettings((s) => s.textSize);
  const setTextSize = useSettings((s) => s.setTextSize);
  const [picking, setPicking] = useState(false);
  const [fontError, setFontError] = useState(false);

  const options: { value: AppFont; label: string }[] = (
    (Object.keys(APP_FONT_LABELS) as AppFont[]).filter((v) => v !== 'custom')
  ).map((value) => ({
    value,
    label: value === 'system' ? `${APP_FONT_LABELS.system} (${t('default')})` : APP_FONT_LABELS[value],
  }));

  async function pickFont() {
    if (picking) return;
    setPicking(true);
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ['font/ttf', 'font/otf', 'application/x-font-ttf', 'application/x-font-otf',
          'application/font-sfnt', 'application/x-openfont', 'font/opentype',
          'font/sfnt', 'application/octet-stream'],
        copyToCacheDirectory: true,
        multiple: false,
      });
      if (result.canceled || !result.assets?.[0]) return;
      const asset = result.assets[0];
      const { family, file } = await importCustomFont(asset.uri, asset.name);
      setCustomFont(family, file);
      setAppFont('custom');
    } catch {
      setFontError(true);
    } finally {
      setPicking(false);
    }
  }

  function removeCustomFont() {
    setCustomFont(null, null);
    setAppFont('system');
    void removeCustomFontFiles();
  }

  // Only "Active" when it really is: a font that failed to load (a missing
  // file, say) leaves the app on the system font.
  const customActive = appFont === 'custom' && !!customFontFamily && Font.isLoaded(customFontFamily);

  return (
    <>
        <SettingsGroup>
          <SelectList<TextSize>
            label={t('Text size')}
            description={t("On top of your phone's own text size.")}
            options={[
              { value: 'small', label: t('Small::text size') },
              { value: 'normal', label: `${t('Normal')} (${t('default')})` },
              { value: 'large', label: t('Large::text size') },
              { value: 'xlarge', label: t('Extra large') },
            ]}
            value={textSize}
            onChange={setTextSize}
          />
        </SettingsGroup>
        <SelectList options={options} value={appFont} onChange={setAppFont} collapsible={false} />
        <SettingsGroup>
          <SettingRow
            label={APP_FONT_LABELS.custom}
            description={
              customActive
                ? customFontUri?.split('/').pop() ?? t('Loaded')
                : t('Load a .ttf or .otf file')
            }
            icon="color-filter-outline"
            right={customActive ? t('Active') : undefined}
            onPress={pickFont}
          />
          {appFont === 'custom' && customFontFamily ? (
            <SettingRow
              label={t('Remove custom font')}
              destructive
              onPress={removeCustomFont}
            />
          ) : null}
        </SettingsGroup>
        <Dialog
          visible={fontError}
          title={t("Couldn't load the font")}
          message={t('Make sure the file is a valid .ttf or .otf font.')}
          confirmLabel={t('Choose another file')}
          onCancel={() => setFontError(false)}
          onConfirm={() => {
            setFontError(false);
            // Once the sheet is out of the way of the picker.
            setTimeout(() => void pickFont(), 200);
          }}
        />
    </>
  );
}


const styles = themed((colors) => ({
  label: {
    color: colors.textSecondary,
    fontSize: fontSize.sm,
    fontWeight: '500',
    marginBottom: spacing.md,
  },
  subLabel: { color: colors.textMuted, fontSize: fontSize.xs, marginBottom: spacing.sm },
  secondSubLabel: { marginTop: spacing.lg },
  gap: { height: spacing.md },
  swatches: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.lg },
  swatchesOff: { opacity: 0.35 },
  swatch: {
    width: 56,
    height: 56,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  swatchActive: { borderWidth: 4, borderColor: colors.text },
  // On a page of a colour like theirs they would melt into it.
  ringed: { borderWidth: 1.5, borderColor: colors.text },
  tintSwatch: { borderWidth: 1, borderColor: colors.textMuted },
  dimmed: { opacity: 0.4 },
}));
