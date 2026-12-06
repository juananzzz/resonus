/**
 * Settings › Appearance, one component per part, shared by the list and by
 * its Customize screen, which shows each part beside a preview of an album.
 * One copy of each row, so the two screens cannot drift apart; the settings
 * search reads this file as part of the screen that imports it (see
 * `scripts/settings-index.mjs`).
 */
import { useRouter } from 'expo-router';

import { SelectList, SettingRow, SettingsGroup, SwitchList } from '@/components/SettingsUI';
import { useT } from '@/i18n';
import { useAuthStore } from '@/store/auth';
import {
  APP_FONT_LABELS,
  LANGUAGE_NAMES,
  useSettings,
  type CoverCorners,
  type SwipeAction,
} from '@/store/settings';
import { type BorderStyle } from '@/theme';

/**
 * The corners of covers and of everything else. With `links`, the rows that
 * open Language, Theme and Font head the same card, as on the list.
 */
export function CornersSettings({ links = false }: { links?: boolean }) {
  const router = useRouter();
  const t = useT();
  const language = useSettings((s) => s.language);
  const themeMode = useSettings((s) => s.themeMode);
  const appFont = useSettings((s) => s.appFont);
  const coverCorners = useSettings((s) => s.coverCorners);
  const setCoverCorners = useSettings((s) => s.setCoverCorners);
  const borderStyle = useSettings((s) => s.borderStyle);
  const setBorderStyle = useSettings((s) => s.setBorderStyle);
  const themeModeLabel = {
    system: t('System'),
    dark: t('Dark'),
    light: t('Light'),
    schedule: t('Scheduled'),
  }[themeMode];
  return (
    <SettingsGroup>
      {links ? (
        <SettingRow
          label={t('Language')}
          description={LANGUAGE_NAMES[language]}
          chevron
          onPress={() => router.push('/settings/language')}
        />
      ) : null}
      {links ? (
        <SettingRow
          label={t('Theme')}
          description={themeModeLabel}
          chevron
          onPress={() => router.push('/settings/theme')}
        />
      ) : null}
      {links ? (
        <SettingRow
          label={t('Font')}
          description={APP_FONT_LABELS[appFont]}
          chevron
          onPress={() => router.push('/settings/font')}
        />
      ) : null}
      <SelectList<CoverCorners>
        label={t('Cover corners')}
        options={[
          { value: 'square', label: t('Square') },
          { value: 'rounded', label: t('Rounded') },
          { value: 'round', label: t('More rounded') },
        ]}
        value={coverCorners}
        onChange={setCoverCorners}
      />
      <SelectList<BorderStyle>
        label={t('Corners')}
        description={t('Round corners everywhere, or flatter ones')}
        options={[
          { value: 'round', label: t('Round') },
          { value: 'pointier', label: t('Pointier') },
        ]}
        value={borderStyle}
        onChange={setBorderStyle}
      />
    </SettingsGroup>
  );
}

/** What each song row of a list shows, and whether a list shows its description. */
export function ListSettings() {
  const t = useT();
  // Same rule as the player's rating row: no ratings on Jellyfin or locally.
  const canRate = useAuthStore((s) => !!s.auth && s.auth.serverType !== 'jellyfin');
  const showListArtwork = useSettings((s) => s.showListArtwork);
  const setShowListArtwork = useSettings((s) => s.setShowListArtwork);
  const showSongDuration = useSettings((s) => s.showSongDuration);
  const setShowSongDuration = useSettings((s) => s.setShowSongDuration);
  const showListRating = useSettings((s) => s.showListRating);
  const setShowListRating = useSettings((s) => s.setShowListRating);
  const showExplicitTag = useSettings((s) => s.showExplicitTag);
  const setShowExplicitTag = useSettings((s) => s.setShowExplicitTag);
  const showPlaylistDescription = useSettings((s) => s.showPlaylistDescription);
  const setShowPlaylistDescription = useSettings((s) => s.setShowPlaylistDescription);
  return (
    <SettingsGroup>
      <SwitchList
        options={[
          { label: t('Show artwork'), value: showListArtwork, onChange: setShowListArtwork },
          { label: t('Show song duration'), value: showSongDuration, onChange: setShowSongDuration },
          ...(canRate ? [{ label: t('Show rating'), value: showListRating, onChange: setShowListRating }] : []),
          { label: t('Show explicit tag'), value: showExplicitTag, onChange: setShowExplicitTag },
          { label: t('Show description'), value: showPlaylistDescription, onChange: setShowPlaylistDescription },
        ]}
      />
    </SettingsGroup>
  );
}

/** What an album page's header carries. */
export function AlbumPageSettings() {
  const t = useT();
  const showArtistPhoto = useSettings((s) => s.showArtistPhoto);
  const setShowArtistPhoto = useSettings((s) => s.setShowArtistPhoto);
  const showDiscHeaders = useSettings((s) => s.showDiscHeaders);
  const setShowDiscHeaders = useSettings((s) => s.setShowDiscHeaders);
  const showGenreChips = useSettings((s) => s.showGenreChips);
  const setShowGenreChips = useSettings((s) => s.setShowGenreChips);
  const albumFullBleed = useSettings((s) => s.albumFullBleed);
  const setAlbumFullBleed = useSettings((s) => s.setAlbumFullBleed);
  return (
    <SettingsGroup>
      <SwitchList
        options={[
          { label: t('Show artist photo'), value: showArtistPhoto, onChange: setShowArtistPhoto },
          { label: t('Show disc titles'), value: showDiscHeaders, onChange: setShowDiscHeaders },
          { label: t('Show genres'), value: showGenreChips, onChange: setShowGenreChips },
          {
            label: t('Full-bleed album artwork'),
            description: t('The cover takes the full width and fades into the page.'),
            value: albumFullBleed,
            onChange: setAlbumFullBleed,
          },
        ]}
      />
    </SettingsGroup>
  );
}

/** What a swipe across a song row does, each way. */
export function GestureSettings() {
  const t = useT();
  const swipeAction = useSettings((s) => s.swipeAction);
  const setSwipeAction = useSettings((s) => s.setSwipeAction);
  const swipeLeftAction = useSettings((s) => s.swipeLeftAction);
  const setSwipeLeftAction = useSettings((s) => s.setSwipeLeftAction);
  const swipeOptions: { value: SwipeAction; label: string }[] = [
    { value: 'off', label: t('Off') },
    { value: 'queue', label: t('Add to queue') },
    { value: 'next', label: t('Play next') },
    { value: 'favorite', label: t('Add to favorites') },
    { value: 'menu', label: t('More options') },
  ];
  return (
    <SettingsGroup>
      <SelectList<SwipeAction>
        label={t('Swipe right')}
        options={swipeOptions}
        value={swipeAction}
        onChange={setSwipeAction}
      />
      <SelectList<SwipeAction>
        label={t('Swipe left')}
        options={swipeOptions}
        value={swipeLeftAction}
        onChange={setSwipeLeftAction}
      />
    </SettingsGroup>
  );
}
