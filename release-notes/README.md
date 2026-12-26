# Release highlights

The cards of the app's What's new screen, one folder per version.

- `unreleased/` holds the next release's cards while it is being written, like `## [Unreleased]` in the changelog. When the version is tagged, rename it to the version number (`0.9.0/`, no `v`).
- `highlights.json` lists the cards, as many as the release needs, the biggest news first. Each has an `image` (a file in the same folder), a `title` and a `body`, in English only: release news is not translated.
- Screenshots are 1080×1350 crops of the app, saved as webp at 720 px wide, about 30 KB each.

The app reads the folder straight from the repository at the version's tag (`src/lib/whatsNew.ts`), so the GitHub release carries only the app. The full list of changes still comes from the release body, which is that version's changelog section.
