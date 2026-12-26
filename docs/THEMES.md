# Making a theme

A theme is a `.json` file. It changes the colors, the shapes and the player. There is no editor in the app: write the file in any text editor, bring it in, look at it and change it again.

1. In the app, go to **Settings › Appearance › Custom themes**, pick the theme that is closest to what you want and tap **Share theme**. That file has every key.
2. Edit it and send it back to the phone.
3. Tap **Import theme**. A theme with the same `name` replaces the one you had, so you can repeat this as many times as you need.

Only `background` is required. What is missing, or has a value that does not exist, is the same as in the app without a theme. Colors are always `#RRGGBB`.

```json
{
  "resonusTheme": 1,
  "name": "Night train",
  "background": "#0E1420",
  "surface": "#182133",
  "text": "#E8EEF9",
  "accent": "#FFB454",
  "corners": 20,
  "progress": "wave"
}
```

A whole theme with its own tabs, Home and screens: [night-radio.json](themes/night-radio.json).

## Colors

| Key | What it paints |
| --- | --- |
| `background` | Behind every screen. A light one makes it a light theme |
| `background2` | The second color of the gradient, the glow or the pattern |
| `surface` | Cards, menus and bars |
| `text` | Text and icons. The greys are worked out from it |
| `accent` | What is playing, what is on, the main buttons |

The rest are worked out from those five. To set one yourself, put it inside `colors`:

```json
"colors": { "onAccent": "#FFFFFF", "nav": "#101010" }
```

| Key in `colors` | What it paints |
| --- | --- |
| `surfaceHighlight`, `border` | Chips and fields, dividing lines |
| `textSecondary`, `textMuted`, `textTime` | Artist names, small print, times |
| `onAccent`, `onInverse` | Icon or text over the accent, over the text color |
| `control`, `knob` | A switch that is off, and the knob of any |
| `line` | The line round cards and covers |
| `nav`, `navText` | Navigation bar and its icons |
| `mini`, `miniText` | Mini player and its text |
| `player` | Background of the player |
| `progress`, `progressTrack` | Progress bar: played and left |
| `playButton`, `playIcon` | Play button of the player |
| `snackbar`, `onSnackbar` | Messages at the bottom |
| `danger`, `success` | Deleting and errors, things that went well |

## Shapes

| Key | Values |
| --- | --- |
| `ground` | `flat`, `gradient`, `glow`, `dots`, `grid`, `lines` |
| `corners` | 0 to 28. At 0 everything is square |
| `border` | 0 to 3, the line round cards and covers |
| `shadow` | `none`, `soft`, `hard`, `glow` |
| `font` | `app` (the one in Settings), `serif`, `mono`, `condensed`, `casual`, `script` |
| `headingFont` | `same` or any of the ones above but `app` |
| `headings` | `normal`, `upper` |
| `icons` | `mixed`, `filled`, `outline` |
| `cover` | `square`, `soft`, `round`, `circle`, `vinyl` |
| `cards` | `plain`, `boxed` |
| `cardSize` | 70 to 140, per cent, the cards on Home |
| `pages` | `cover`, `theme`: whether albums, playlists and artists take the color of the cover |

## Bars

| Key | Values |
| --- | --- |
| `nav` | `app` (the one in Settings), `solid`, `floating` |
| `navLabels` | `true`, `false` |
| `navMark` | How the current tab is marked: `text`, `accent`, `pill`, `dot` |
| `mini` | `app` (the one in Settings), `card`, `accent` |

## Player

| Key | Values |
| --- | --- |
| `playerBack` | `app` (the one in Settings), `theme` |
| `order` | The pieces from top to bottom: `cover`, `title`, `progress`, `controls`, `buttons` |
| `hidden` | The pieces that are not shown, for example `["buttons"]` |
| `coverSize` | 40 to 100, per cent |
| `spin` | `true`, `false`: whether the `vinyl` cover turns |
| `align` | `left`, `center` |
| `play` | `circle`, `square`, `pill`, `outline`, `bare` |
| `playColor` | `app`, `accent`, `text` |
| `progress` | `app`, `thin`, `thick`, `wave`, `blocks`, `dots` |

## Layout

Everything about what is where goes inside `layout`. All of it is optional.

### Tabs: `tabs`

The navigation bar, in order, up to 7. Each one is a name, or an object with `to`, `label` and `icon`:

```json
"tabs": ["index", { "to": "late", "label": "Late jazz", "icon": "moon" }, "library"]
```

`to` is one of the screens of the theme (below) or: `index` (Home), `search`, `library`, `explore`, `options` (Settings), `browse-albums`, `browse-artists`, `browse-songs`, `browse-genres`, `browse-podcasts`, `browse-radio`.

`icon` is any name from [Ionicons](https://ionic.io/ionicons), without `-outline`. Home is added when neither it nor Settings is there, so there is always a way back.

### Your own screens: `screens`

Up to 5. They open from a tab or from a button.

```json
"screens": [{ "id": "late", "title": "After midnight", "blocks": [ ... ] }]
```

`home` is the same list of blocks, for Home.

| Block | What it takes |
| --- | --- |
| `"discover"` | Any shelf of Home by its name: `quickGrid`, `chips`, `discover`, `radios`, `playlists`, `recentlyAdded`, `newReleases`, `recentlyPlayed`, `mostPlayed`, `mostPlayedSongs`, `recentSongs`, `randomSongs`, `randomAlbums`, `randomArtists`, `savedQueues`, `podcasts`, `nextEpisode` |
| `{ "type": "shelf" }` | The same with `name` and a `title` of your own |
| `{ "type": "albums" }` | `from`: `newest`, `recent`, `frequent`, `random`, `byYear`, `highest`, `favorites`, `genre` (with `genre`) |
| `{ "type": "songs" }` | `from`: `frequent`, `recent`, `random`, `favorites`, `genre` (with `genre`), `playlist` (with `playlist`, its name) |
| `{ "type": "artists" }` | `from`: `random`, `favorites`, `all` |
| `{ "type": "playlists" }` | |
| `{ "type": "text" }` | `text`, `size`: `small`, `medium`, `large`, `huge`, and `align` |
| `{ "type": "buttons" }` | `items`, like the tabs, and `columns` (1 to 4). They can also open `queue`, `history`, `favorites`, `settings`, `player`, `lyrics`, or start `shuffle` |
| `{ "type": "line" }`, `{ "type": "space" }` | A line, or a gap of `size` |

Albums, songs, artists and playlists also take `title`, `count` (1 to 60), `shape` (`row`, `grid`, `list`) and `columns` (1 to 5, for the grid).

### Artist page: `artist`

| Key | Values |
| --- | --- |
| `header` | `photo`, `round`, `none` |
| `photoHeight` | 50 to 160, per cent |
| `align` | `left`, `center` |
| `albums` | `row`, `grid` |
| `order`, `hidden` | `popular`, `albums`, `appearsOn`, `about`, `similar` |

### Album and playlist page: `album`

| Key | Values |
| --- | --- |
| `coverSize` | 0 to 130, per cent. 0 leaves it out |
| `align` | `left`, `center` |
| `hidden` | `artist`, `description`, `info`, `genres` |

### Leaving things out: `hide`

| Value | What goes |
| --- | --- |
| `homeTitle`, `homeCards` | The title of Home; the Jam, Wrapped and other devices cards |
| `showAll` | The "Show all" next to a shelf |
| `songMenu`, `songArtist`, `songNumber` | In lists: the three dots (holding the song still opens the menu), the artist, the number |
| `miniButton`, `miniProgress` | In the mini player: its button, its progress line |
| `playerSource`, `playerTimes`, `playerHeart` | In the player: where it is playing from, the times, the heart |

### Calling things something else: `labels`

Any text of the app, in English or as you read it, and what to say instead:

```json
"labels": { "Popular": "The hits", "Your library": "Mine" }
```

## The fine print: `advanced`

For whoever wants to look after every detail. Nothing here has a setting in the app: it only exists in the file. All of it is optional, and what you leave out stays as it is.

```json
"advanced": {
  "sizes": { "space": 130, "navHeight": 72 },
  "text": { "huge": { "size": 46, "weight": 800, "spacing": -1 }, "small": { "font": "mono" } },
  "parts": { "chip": { "corners": 0, "border": 1 }, "button": { "shadow": "hard" } },
  "icons": { "home": "planet", "heart": "flame" },
  "rows": { "lines": [["title"], ["album", "year"]], "right": ["plays"] }
}
```

### Measures: `sizes`

| Key | Values |
| --- | --- |
| `space` | 50 to 180, per cent: every gap and margin |
| `side` | 4 to 40: the margin at the sides of a screen |
| `icons` | 70 to 150, per cent |
| `navHeight`, `navIcon`, `navText` | 44 to 90, 16 to 40 and 8 to 16: the navigation bar, its icons and its names |

### Letters: `text`

One block for each size of text in the app: `tiny` (12, small print), `small` (14, artist names), `normal` (16, song titles), `heading` (20, the title of a shelf), `title` (24, the name of a screen, the song in the player) and `huge` (32, Home, albums and artists). Each one takes:

| Key | Values |
| --- | --- |
| `size` | From 8 to twice its own |
| `weight` | 100 to 900, by hundreds |
| `spacing` | -2 to 8, between letters |
| `upper`, `italic` | `true`, `false` |
| `font` | The same as `font` above |
| `color` | A color |

### Piece by piece: `parts`

`card` (boxes and groups), `box` (fields and tiles), `chip` (filters), `button` (the ones in the accent), `sheet` (menus), `row` (songs in a list), `cover`, `nav`, `mini` and `play` (the player's button). Each one takes `background`, `corners` (0 to 60), `border` (0 to 6), `borderColor` and `shadow`, and wins over what the rest of the theme says.

### Icons: `icons`

The icon of the app and the one to draw instead, both by their [Ionicons](https://ionic.io/ionicons) name without `-outline`: `"heart": "flame"` changes the full heart and the empty one. The ones you see most: `home`, `search`, `library`, `disc`, `settings`, `play`, `pause`, `play-skip-back`, `play-skip-forward`, `shuffle`, `repeat`, `heart`, `ellipsis-horizontal`, `list`, `people`, `mic`, `layers`, `download`, `time`.

### Player: `player`

| Key | Values |
| --- | --- |
| `controls` | Which ones and in what order: `shuffle`, `previous`, `back`, `play`, `forward`, `next`, `repeat`. `play` is added if it is not there. `back` and `forward` only show with the seek buttons on in Settings |
| `spread` | `between`, `around`, `center`, `left`, `right` |
| `gap` | 0 to 60, between them |
| `playSize`, `skipSize`, `smallSize` | 40 to 130, 18 to 64 and 14 to 48: play, previous and next, shuffle and repeat |
| `buttons` | The row at the bottom: `devices`, `lyrics`, `speed`, `sleep`, `jam`, `queue` |
| `buttonSize` | 16 to 40 |
| `titleSize`, `artistSize` | 12 to 48 and 10 to 32 |

### Songs in a list: `rows`

| Key | Values |
| --- | --- |
| `left` | `number`, `cover`, in the order you want |
| `lines` | Up to 4 lines of text, each one a list of `title`, `artist`, `album`, `year`, `genre`, `duration`, `plays` |
| `right` | `heart`, `rating`, `duration`, `plays`, `year`, `menu` |
| `separator` | What goes between two things of a line, up to 5 letters |
| `cover`, `padding` | 24 to 96 and 0 to 32 |

What a song does not have is left out.

### Movement: `motion`

`speed` is 0 to 300, per cent: 200 is twice as fast and 0 takes the animations away. `screens` is how a screen comes in: `app`, `fade`, `slide`, `rise`, `none`.

### Lyrics: `lyrics`

`size` (14 to 60), `weight`, `align` (`left`, `center`), `upper`, `color` for the line being sung and `rest` for the others.

## When something is wrong

- Something that does not exist, or a number out of range, is left out or brought into range, and the rest of the theme works. The app shows a list with each place and what was there.
- If the file is not valid JSON (a comma missing, a quote left open), the app says on which line.
- No theme can shut you out of Settings, where it is taken off. Without a Settings tab the button is on Home, and a text or a bar whose color could not be told from what is behind is changed.

Themes to look at and take apart: [riso](themes/riso.json), [cassette](themes/cassette.json), [newsprint](themes/newsprint.json), [game boy](themes/pocket.json) [abyss](themes/abyss.json) and [orchard](themes/orchard.json).

If the text or the accent does not stand out enough from the background, the app says so when the theme is imported and leaves it as you wrote it.
