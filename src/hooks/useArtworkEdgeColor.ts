import { Image } from 'expo-image';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as FileSystem from 'expo-file-system/legacy';
import { useEffect, useState } from 'react';

import { CACHED_COVER } from '@/api/data';
import { isManualOffline } from '@/api/netGate';
import { readableArtworkColor } from '@/lib/artworkColors';
import { cacheWrite } from '@/lib/boundedCache';
import { colors, useThemeMode } from '@/theme';

const samples = new Map<string, Promise<string | undefined>>();

async function sampleEdge(uri: string, edge: 'top' | 'bottom'): Promise<string | undefined> {
  const marked = uri.startsWith(CACHED_COVER);
  const url = marked ? uri.slice(CACHED_COVER.length) : uri;
  const cached = await Image.getCachePathAsync(url).catch(() => null);
  if (!cached && !url.startsWith('file://') && (marked || isManualOffline())) return;
  const local = cached ? `file://${cached.replace(/^file:\/\//, '')}` : url;
  const context = ImageManipulator.manipulate(local);
  let file: string | undefined;
  try {
    const original = await context.renderAsync();
    if (edge === 'top') context.crop({ originX: 0, originY: 0, width: original.width, height: Math.min(12, original.height) });
    original.release();
    context.resize(edge === 'top' ? { width: 96, height: 4 } : { width: 96 });
    const small = await context.renderAsync();
    const stripContext = ImageManipulator.manipulate(small);
    try {
      const stripHeight = edge === 'top' ? small.height : Math.max(1, Math.round(small.height * 0.12));
      stripContext.crop({ originX: 0, originY: small.height - stripHeight, width: small.width, height: stripHeight });
      const strip = await stripContext.renderAsync();
      try {
        file = (await strip.saveAsync({ format: SaveFormat.PNG })).uri;
        const { getColors } = await import('react-native-image-colors');
        const palette = await getColors(file, { fallback: colors.background, cache: false, quality: 'highest' });
        return palette.platform === 'ios' ? palette.background : palette.dominant;
      } finally { strip.release(); }
    } finally { stripContext.release(); small.release(); }
  } finally {
    context.release();
    if (file) await FileSystem.deleteAsync(file, { idempotent: true }).catch(() => {});
  }
}

/** What has been read, so a cover seen before has its colour on the first frame. */
const known = new Map<string, string>();
const CAP = 64;
const RETRY_MS = 1000;

function readEdge(uri: string, edge: 'top' | 'bottom'): Promise<string | undefined> {
  const key = `${edge}:${uri}`;
  let task = samples.get(key);
  if (!task) {
    task = sampleEdge(uri, edge).catch(() => undefined);
    samples.set(key, task);
    if (samples.size > CAP) samples.delete(samples.keys().next().value!);
    void task.then((color) => {
      if (color) cacheWrite(known, key, color, CAP);
      // A miss may succeed once the cover has arrived or the network returns.
      else samples.delete(key);
    });
  }
  return task;
}

/** Reads both edges of a cover about to be shown, once its picture is on the phone. */
export function useWarmArtworkEdges(uri?: string): void {
  useEffect(() => {
    if (!uri) return;
    // After the player's own loading of the next cover, to read that copy.
    const timer = setTimeout(() => {
      void readEdge(uri, 'top');
      void readEdge(uri, 'bottom');
    }, 1500);
    return () => clearTimeout(timer);
  }, [uri]);
}

/**
 * Bottom 12% or the top 12 source pixels, retaining the edge hue for themed text.
 * While a new cover is being read the last colour stays, instead of the page's.
 */
export function useArtworkEdgeColor(uri?: string, edge: 'top' | 'bottom' = 'bottom', preserveBrightness = false): string {
  return useArtworkEdge(uri, edge, preserveBrightness).color;
}

/** The same, and whether it is the cover's own yet: `known` is false only while the first one is read. */
export function useArtworkEdge(
  uri?: string,
  edge: 'top' | 'bottom' = 'bottom',
  preserveBrightness = false,
): { color: string; known: boolean } {
  const mode = useThemeMode();
  const key = uri ? `${edge}:${uri}` : undefined;
  const [sample, setSample] = useState<{ key: string; color: string }>();
  useEffect(() => {
    if (!uri || !key) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    // A cover still on its way cannot be read yet: asked again, less and less often.
    const read = (wait: number) => {
      void readEdge(uri, edge).then((color) => {
        if (!active) return;
        if (color) setSample({ key, color });
        else if (wait <= RETRY_MS * 16) timer = setTimeout(() => read(wait * 2), wait);
      });
    };
    read(RETRY_MS);
    return () => {
      active = false;
      if (timer) clearTimeout(timer);
    };
  }, [uri, edge, key]);
  const read = key ? (known.get(key) ?? (sample?.key === key ? sample.color : undefined)) : undefined;
  const [last, setLast] = useState(read);
  if (read && read !== last) setLast(read);
  const color = key ? (read ?? last) : undefined;
  if (!color) return { color: colors.background, known: !key };
  return { color: preserveBrightness ? color : readableArtworkColor(color, mode), known: true };
}
