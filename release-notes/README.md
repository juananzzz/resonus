# Release highlights

The cards of the app's What's new screen, one folder per version.

- `unreleased/` holds the next release's cards while it is being written, like `## [Unreleased]` in the changelog. When the version is tagged, rename it to the version number (`0.9.0/`, no `v`).
- `highlights.json` lists 3 to 5 cards. Each has an `image` (a file in the same folder), a `title` and a `body`, written in `en`, and in `es` and `ca` where they are available. The app falls back to English.
- Screenshots are 1080×1350 crops of the app, saved as webp at 720 px wide, about 30 KB each.

The release workflow attaches the folder's files to the GitHub release, and the app reads them from there by tag (`src/lib/whatsNew.ts`). The full list of changes still comes from the release body, which is that version's changelog section.
