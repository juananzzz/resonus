/**
 * Downloads under way, cut short or failed, one file per profile.
 *
 * Written when a download starts and when it ends, not with each song: the
 * catalog already knows which songs arrived. What is still here when the app
 * opens is what it was doing when it closed.
 */
import * as FileSystem from 'expo-file-system/legacy';
import { create } from 'zustand';

import { type DownloadJob, type DownloadJobs, jobAfter, parseJobs } from '@/lib/downloadJobs';
import { hashKey } from '@/lib/localLibrary';
import { profileScopeId, useAuthStore } from '@/store/auth';

const DIR = `${FileSystem.documentDirectory}download-jobs/`;

export function downloadJobsFile(scope: string): string {
  return `${DIR}${scope}.json`;
}

export function jobScope(): string {
  return hashKey(profileScopeId());
}

interface DownloadJobsState {
  /** By profile: a download outlives a change of profile. */
  byScope: Record<string, DownloadJobs>;
}

export const useDownloadJobs = create<DownloadJobsState>(() => ({ byScope: {} }));

const NONE: DownloadJobs = {};

/** The active profile's. */
export function useMyDownloadJobs(): DownloadJobs {
  useAuthStore((s) => s.auth);
  const scope = jobScope();
  return useDownloadJobs((s) => s.byScope[scope] ?? NONE);
}

const loading = new Map<string, Promise<void>>();

export function loadDownloadJobs(scope: string): Promise<void> {
  let work = loading.get(scope);
  if (!work) {
    work = (async () => {
      const raw = await FileSystem.readAsStringAsync(downloadJobsFile(scope)).catch(() => '');
      const saved = raw ? parseJobs(raw) : {};
      // One started while this was being read is the newer of the two.
      useDownloadJobs.setState((s) => ({
        byScope: { ...s.byScope, [scope]: { ...saved, ...s.byScope[scope] } },
      }));
    })();
    loading.set(scope, work);
  }
  return work;
}

/** Writes go one after another, each with whatever there is by then. */
let writing: Promise<unknown> = Promise.resolve();

function save(scope: string): void {
  writing = writing.then(async () => {
    await loadDownloadJobs(scope);
    const jobs = Object.values(useDownloadJobs.getState().byScope[scope] ?? {});
    try {
      if (jobs.length === 0) {
        await FileSystem.deleteAsync(downloadJobsFile(scope), { idempotent: true });
        return;
      }
      await FileSystem.makeDirectoryAsync(DIR, { intermediates: true }).catch(() => {});
      await FileSystem.writeAsStringAsync(downloadJobsFile(scope), JSON.stringify(jobs));
    } catch {
      // It downloads all the same; it just would not resume.
    }
  });
}

function put(scope: string, key: string, job: DownloadJob | null): void {
  useDownloadJobs.setState((s) => {
    const jobs = { ...s.byScope[scope] };
    if (job) jobs[key] = job;
    else delete jobs[key];
    return { byScope: { ...s.byScope, [scope]: jobs } };
  });
  save(scope);
}

export async function startJob(scope: string, job: DownloadJob): Promise<void> {
  await loadDownloadJobs(scope);
  put(scope, job.key, job);
}

export function endJob(scope: string, key: string, end: Parameters<typeof jobAfter>[1]): void {
  const job = useDownloadJobs.getState().byScope[scope]?.[key];
  if (job) put(scope, key, jobAfter(job, end));
}

export function dropJob(scope: string, key: string): void {
  if (useDownloadJobs.getState().byScope[scope]?.[key]) put(scope, key, null);
}

/** Every profile's, with the downloads they belong to. */
export async function dropAllJobs(): Promise<void> {
  useDownloadJobs.setState((s) => ({
    byScope: Object.fromEntries(Object.keys(s.byScope).map((k) => [k, {}])),
  }));
  writing = writing.then(() =>
    FileSystem.deleteAsync(DIR, { idempotent: true }).catch(() => {}),
  );
  await writing;
}
