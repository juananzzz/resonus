/**
 * Settings › Appearance, one component per part, shared by the list and by
 * its Customize screen, which shows each part beside a preview of an album.
 * One copy of each row, so the two screens cannot drift apart; the settings
 * search reads this file as part of the screen that imports it (see
 * `scripts/settings-index.mjs`).
 */
import { SelectList, SettingsGroup, SwitchList } from '@/components/SettingsUI';
import { useT } from '@/i18n';
import { useAuthStore } from '@/store/auth';
import {
  useSettings,
  type CoverCorners,
  type ListDensity,
  type SwipeAction,
} from '@/store/settings';
import { type BorderStyle } from '@/theme';
import type { AlbumVersionDisplay } from '@/lib/albumVersion';

/**
 * The corners of covers and of everything else, under the Corners chip,
 * which is what tells them apart: "Covers" and "Rest of the app".
 */
export function CornersSettings() {
  const t = useT();
  const coverCorners = useSettings((s) => s.coverCorners);
  const setCoverCorners = useSettings((s) => s.setCoverCorners);
  const borderStyle = useSettings((s) => s.borderStyle);
  const setBorderStyle = useSettings((s) => s.setBorderStyle);
  return (
    <SettingsGroup>
      <SelectList<CoverCorners>
        label={t('Covers')}
        options={[
          { value: 'square', label: t('Square') },
          { value: 'rounded', label: t('Rounded') },
          { value: 'round', label: t('More rounded') },
        ]}
        value={coverCorners}
        onChange={setCoverCorners}
      />
      <SelectList<BorderStyle>
        label={t('Rest of the app')}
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
  const playlistCoverColor = useSettings((s) => s.playlistCoverColor);
  const setPlaylistCoverColor = useSettings((s) => s.setPlaylistCoverColor);
  const listDensity = useSettings((s) => s.listDensity);
  const setListDensity = useSettings((s) => s.setListDensity);
  return (
    <SettingsGroup>
      <SelectList<ListDensity>
        label={t('Density')}
        options={[
          { value: 'compact', label: t('Compact') },
          { value: 'comfortable', label: t('Comfortable') },
          { value: 'spacious', label: t('Spacious') },
        ]}
        value={listDensity}
        onChange={setListDensity}
      />
      <SwitchList
        options={[
          { label: t('Show artwork'), value: showListArtwork, onChange: setShowListArtwork },
          { label: t('Show song duration'), value: showSongDuration, onChange: setShowSongDuration },
          ...(canRate ? [{ label: t('Show rating'), value: showListRating, onChange: setShowListRating }] : []),
          { label: t('Show explicit tag'), value: showExplicitTag, onChange: setShowExplicitTag },
          { label: t('Show description'), value: showPlaylistDescription, onChange: setShowPlaylistDescription },
          { label: t('Playlist cover color'), value: playlistCoverColor, onChange: setPlaylistCoverColor },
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
  const albumBlurredCover = useSettings((s) => s.albumBlurredCover);
  const setAlbumBlurredCover = useSettings((s) => s.setAlbumBlurredCover);
  const albumCoverColor = useSettings((s) => s.albumCoverColor);
  const setAlbumCoverColor = useSettings((s) => s.setAlbumCoverColor);
  const blurred = albumBlurredCover && !albumFullBleed;
  const albumVersion = useSettings((s) => s.albumVersion);
  const setAlbumVersion = useSettings((s) => s.setAlbumVersion);
  return (
    <SettingsGroup>
      <SelectList<AlbumVersionDisplay>
        label={t('Album version')}
        options={[
          { value: 'inline', label: t('After the name') },
          { value: 'below', label: t('Under the name') },
          { value: 'hide', label: t('Hide') },
        ]}
        value={albumVersion}
        onChange={setAlbumVersion}
      />
      <SwitchList
        options={[
          { label: t('Show artist photo'), value: showArtistPhoto, onChange: setShowArtistPhoto },
          { label: t('Show disc titles'), value: showDiscHeaders, onChange: setShowDiscHeaders },
          { label: t('Show genres'), value: showGenreChips, onChange: setShowGenreChips },
          { label: t('Full-bleed album artwork'), value: albumFullBleed, onChange: setAlbumFullBleed },
          // The wide cover already fills the top with its own colour.
          {
            label: t('Blurred cover background'),
            value: blurred,
            onChange: setAlbumBlurredCover,
            disabled: albumFullBleed,
          },
          // The blurred cover takes its place.
          { label: t('Cover color'), value: albumCoverColor && !blurred, onChange: setAlbumCoverColor, disabled: blurred },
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
