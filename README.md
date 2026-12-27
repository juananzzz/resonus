<p align="center">
  <img src="./assets/images/icon-transparent.png" width="120" alt="Resonus icon" />
</p>

<h1 align="center">Resonus</h1>

<p align="center">
  A clean music player for your self-hosted server, and your local files.
  <br />
  Android, with an experimental iOS build.
</p>

<p align="center">
  <a href="https://github.com/juananzzz/resonus/releases/latest"><img src="./assets/images/badges/download.svg" height="28" alt="Download APK" /></a>
  <a href="https://altdirect.app/?url=https://raw.githubusercontent.com/juananzzz/resonus/main/Source.json"><img src="./assets/images/badges/altsource.svg" height="28" alt="iOS via AltStore" /></a>
</p>

<p align="center">
  <a href="https://www.navidrome.org"><img src="https://img.shields.io/badge/Navidrome-1F2A44?style=for-the-badge" alt="Works with Navidrome" /></a>
  <a href="https://opensubsonic.netlify.app"><img src="https://img.shields.io/badge/OpenSubsonic-2E7D32?style=for-the-badge" alt="Works with OpenSubsonic" /></a>
  <a href="https://jellyfin.org"><img src="https://img.shields.io/badge/Jellyfin-00A4DC?style=for-the-badge" alt="Works with Jellyfin" /></a>
  <a href="https://ampache.org"><img src="https://img.shields.io/badge/Ampache-E8590C?style=for-the-badge" alt="Works with Ampache" /></a>
  <br />
  <a href="https://github.com/juananzzz/resonus/releases"><img src="https://img.shields.io/github/downloads/juananzzz/resonus/total?style=for-the-badge&logo=github&logoColor=white&label=downloads" alt="GitHub downloads" /></a>
  <a href="https://discord.gg/pecE8MTPVr"><img src="https://img.shields.io/badge/Discord-5865F2?style=for-the-badge&logo=discord&logoColor=white" alt="Discord" /></a>
  <a href="https://ko-fi.com/juananzzz"><img src="https://img.shields.io/badge/Ko--fi-FF5E5B?style=for-the-badge&logo=kofi&logoColor=white" alt="Support on Ko-fi" /></a>
</p>

---

## Download

You need a Navidrome, OpenSubsonic, Jellyfin or Ampache server, or just music files on your device.

### Android

Get the latest APK from the [Releases](https://github.com/juananzzz/resonus/releases/latest) page and install it on your Android device.

Requires Android 7.0 or newer. Not on F-Droid yet.

### iOS (experimental)

Download the `.ipa` from the [Releases](https://github.com/juananzzz/resonus/releases/latest)
page and sideload it with AltStore, Sideloadly or similar, or
[add Resonus as an AltSource](https://altdirect.app/?url=https://raw.githubusercontent.com/juananzzz/resonus/main/Source.json)
to get updates. The build is unsigned, so it is not on the App Store or TestFlight.

Not available on iOS yet: CarPlay, casting, the equalizer and gapless playback.

## Screenshots

| Home | Player | Lyrics |
| :---: | :---: | :---: |
| <img src="./assets/screenshots/framed/dark-home.webp" width="250" alt="Home" /> | <img src="./assets/screenshots/framed/dark-player.webp" width="250" alt="Player" /> | <img src="./assets/screenshots/framed/lyrics.webp" width="250" alt="Synced lyrics" /> |

| Album | Artist | Library |
| :---: | :---: | :---: |
| <img src="./assets/screenshots/framed/dark-album.webp" width="250" alt="Album" /> | <img src="./assets/screenshots/framed/artist.webp" width="250" alt="Artist" /> | <img src="./assets/screenshots/framed/dark-library.webp" width="250" alt="Library" /> |

| Queue | Wrapped | Appearance |
| :---: | :---: | :---: |
| <img src="./assets/screenshots/framed/queue.webp" width="250" alt="Queue" /> | <img src="./assets/screenshots/framed/wrapped.webp" width="250" alt="Your year's Wrapped" /> | <img src="./assets/screenshots/framed/appearance.webp" width="250" alt="Appearance settings" /> |

## Features

<details>
<summary><b>Servers and local music</b>: Navidrome, OpenSubsonic, Jellyfin, Ampache, or no server at all</summary>

- **Navidrome / OpenSubsonic / Jellyfin / Ampache**: multi-profile login, multi-library support, plus several server addresses with automatic switching
- **Local mode**: play music straight from your device or a folder, no server needed
- **Queue sync across devices**

</details>

<details>
<summary><b>Listening</b>: gapless, equalizer, lyrics, radio, podcasts, casting, Jam</summary>

- **Sound**: gapless, crossfade, built-in equalizer, ReplayGain normalization, playback speed
- **Controls**: queue with undo, shuffle, repeat, sleep timer, background & lock-screen controls
- **Autoplay & mixes**: keep the music going with similar songs, or start a mix from any track
- **Synced lyrics**: karaoke view with tap-to-seek, word-by-word highlighting (TTML and enhanced LRC), full-screen mode, optional lookup on [LRCLIB](https://lrclib.net) and [lrc.red](https://lrc.red)
- **Internet radio**: browse and manage your stations, in a grid or as rows
- **Artist radios**: mixes around the artists you listen to, on Home
- **Podcasts**: search for a show or paste its feed, no server needed; download episodes, favorite them and queue them
- **Cast to speakers**: Chromecast, UPnP/DLNA renderers and Sonos, with room grouping; local music streams to them too
- **Jam**: on Navidrome, people on the same server hear the same song at the same time, each on their own phone, with a shared queue to add to and vote on
- **Android Auto** (experimental)
- **Scrobbling**: plays reach Last.fm or ListenBrainz through your server, with your own rules for when a song counts
- **Discord**: show what you're playing on your Discord profile
- **Home screen widget** with the current song and controls

</details>

<details>
<summary><b>Library and downloads</b>: offline mode, transcoded downloads, ratings, Wrapped</summary>

- **Offline mode**: your favorites, playlists and albums stay browsable with no connection; downloaded songs play, the rest show grayed out, and it switches automatically when the server is unreachable
- **Downloads**: albums, playlists, an artist's whole discography or single songs, in original quality or transcoded
- **Organize**: folders for your playlists, multi-select (queue, playlist or download in batch), star ratings, pinned items, play history
- **Your year's Wrapped**: stories of your year and a shareable poster of your top artists, songs, minutes and genre, all made on the phone

</details>

<details>
<summary><b>Personalization</b>: themes, Home and player layout, tablets, 16 languages</summary>

- **Themes**: dark, light, the phone's own or on a schedule, with a palette of accent colors, one of your own or your wallpaper's (Material You)
- **Make it yours**: reorder and show/hide Home sections, chips and tabs, app fonts, lyrics size, mini player buttons, swipe actions and more
- **Cover styles**: show the player's cover as a vinyl, a CD, a CD case or a cassette
- **Settings backup**: export your settings to a file and import them on another phone
- **Landscape and tablet layouts**
- **Updates from the app**: it tells you when a new version is out and installs it, with what's new
- **In 16 languages**, see [Translations](#translations)

</details>

## FAQ

The questions that come up most often are answered in
[docs/FAQ.md](./docs/FAQ.md), starting with how to get Resonus to show up in
Android Auto. The app links to it too, from Settings › About.

## Translations

New languages are welcome, see [TRANSLATING.md](./TRANSLATING.md).

<a href="./TRANSLATING.md"><img src="https://raw.githubusercontent.com/juananzzz/resonus/i18n-status/translations.svg" alt="Translation progress per language" /></a>

## Community

Join the [Discord server](https://discord.gg/pecE8MTPVr) to share feedback,
report bugs, ask questions, or just follow along with development.

## Contributing

Contributions are welcome. See [CONTRIBUTING.md](./CONTRIBUTING.md) for how to
set up the project, run it on an emulator, and open a pull request.

## Support

Resonus is free and open source, built in my spare time. If you enjoy it and
want to help me keep working on it, you can buy me a coffee on
[Ko-fi](https://ko-fi.com/juananzzz).

## License

Resonus is licensed under the [GNU General Public License v3.0 or later](./LICENSE).
