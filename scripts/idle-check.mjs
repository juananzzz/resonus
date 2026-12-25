/**
 * Whether the app rests when nothing happens on screen.
 *
 *   npm run idle-check [-- <device serial>]
 *
 * Needs Resonus open on a device or emulator, signed in and with something in
 * the queue. It opens each screen over Home with music playing, lets it settle
 * and measures the JS thread. A screen that keeps it busy fails: that is a
 * render loop or a timer nobody stopped, and it is battery.
 */
import { execFileSync } from 'node:child_process';

const PKG = 'com.juananzzz.resonus';
const ROUTES = ['', 'explore', 'library', 'search', 'favorites', 'history', 'radio', 'player', 'queue', 'lyrics', 'settings/player', 'settings/home-navigation'];
const SETTLE_MS = 3000;
const MEASURE_MS = 2000;
/** Share of one core. At rest it is under 30 % even in a development build; a loop is 90 or more. */
const LIMIT = 50;

const serial = process.argv[2] ?? 'emulator-5554';
const adb = (...args) => execFileSync('adb', ['-s', serial, 'shell', ...args], { encoding: 'utf8' });
const wait = (ms) => new Promise((done) => setTimeout(done, ms));

/** CPU the JS thread has used, in hundredths of a second. */
function jsTicks() {
  const pid = adb('pidof', PKG).trim();
  const line = adb(`cat /proc/${pid}/task/*/stat 2>/dev/null`).split('\n').find((l) => l.includes('(mqt_v_js)'));
  if (!line) throw new Error('No JS thread: is Resonus open?');
  const after = line.slice(line.lastIndexOf(')') + 2).split(' ');
  return Number(after[11]) + Number(after[12]);
}

async function busyShare() {
  const start = Date.now();
  const before = jsTicks();
  await wait(MEASURE_MS);
  return ((jsTicks() - before) * 1000) / (Date.now() - start);
}

let failed = 0;
adb('input', 'keyevent', '126'); // play
try {
  for (const route of ROUTES) {
    adb(`am start -a android.intent.action.VIEW -d 'resonus:///${route}' ${PKG} >/dev/null 2>&1`);
    await wait(SETTLE_MS);
    let share = await busyShare();
    // Once more before calling it: a cover or an answer may have just landed.
    if (share > LIMIT) share = await busyShare();
    if (share > LIMIT) failed += 1;
    console.log(`${share > LIMIT ? '✗' : '✓'} ${(route || 'home').padEnd(26)} ${share.toFixed(0)} %`);
  }
} finally {
  adb('input', 'keyevent', '127'); // pause
}
if (failed) {
  console.error(`${failed} screen(s) keep the JS thread over ${LIMIT} % with nothing happening.`);
  process.exit(1);
}
