#!/usr/bin/env node
/**
 * The body of a GitHub release: that version's section of CHANGELOG.md with
 * every heading but the first folded, and the Discord server under it.
 *
 *   node scripts/github-notes.mjs 0.8.13 > release-notes.md
 *
 * The headings stay as markdown inside the <summary>, on lines of their own:
 * the app reads this same text for its update prompt (`parseReleaseNotes`), in
 * versions already out too, and looks for them there.
 */
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export function githubNotes(changelog, version) {
  const lines = changelog.split(/\r?\n/);
  const from = lines.findIndex((l) => l.startsWith(`## [${version}]`));
  if (from === -1) return null;
  const length = lines.slice(from + 1).findIndex((l) => l.startsWith('## ['));
  const section = lines.slice(from + 1, length === -1 ? undefined : from + 1 + length).join('\n').trim();
  const body = section
    .split(/^(?=### )/m)
    .map((part, i) => {
      const [heading, ...rest] = part.trim().split('\n');
      if (i === 0 || !heading.startsWith('### ')) return part.trim();
      return `<details>\n<summary>\n\n${heading}\n\n</summary>\n\n${rest.join('\n').trim()}\n\n</details>`;
    })
    .join('\n\n');
  return `${body}\n\n**Discord**: https://discord.gg/pecE8MTPVr\n`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const version = process.argv[2]?.replace(/^v/, '');
  const notes = version && githubNotes(readFileSync('CHANGELOG.md', 'utf8'), version);
  if (!notes) {
    console.error(`CHANGELOG.md has no section for ${version}`);
    process.exit(1);
  }
  process.stdout.write(notes);
}
