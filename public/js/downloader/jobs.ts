export type DownloadJob = {
  id: string;
  tempFileName: string;
  fileName: string;
  fullPath: string;
  targetFolder: string;
  dir: string;
  downloadUrl: string;
  downloadHeaders: Record<string, string>;
  url: string;
  type: string;
  title: string | null | undefined;
  sourceUrl: string | null | undefined;
  platform: string;
  meta: { headers?: Record<string, string>; title?: string; thumbnail?: string | null; type?: string };
  bytes: number;
  total: number;
};

export type QueuedFile = {
  url: string;
  type: string;
  title: string;
  sourceUrl: string;
  headers?: Record<string, string>;
};

/** The files of a batch or playlist that are not finished yet */
export type DownloadQueue = { id: string; title: string; limit: number; files: QueuedFile[] };

const JOBS = "mori_download_jobs";
const QUEUES = "mori_download_queues";

function read(key: string) {
  try {
    const list = JSON.parse(localStorage.getItem(key) || "[]");
    return Array.isArray(list) ? list : [];
  } catch (_) {
    return [];
  }
}

function store(key: string, list: unknown[]) {
  try {
    localStorage.setItem(key, JSON.stringify(list));
  } catch (_) {}
}

/** Downloads that can continue after the app was closed */
export const getJobs = (): DownloadJob[] => read(JOBS);

export function saveJob(job: DownloadJob) {
  store(JOBS, [...getJobs().filter((j) => j.tempFileName !== job.tempFileName), job]);
}

export function removeJob(tempFileName: string) {
  const jobs = getJobs();
  const rest = jobs.filter((j) => j.tempFileName !== tempFileName);
  if (rest.length !== jobs.length) store(JOBS, rest);
}

export const isSameFile = (a: Pick<DownloadJob, "sourceUrl" | "type" | "title">, b: typeof a) =>
  a.sourceUrl === b.sourceUrl && a.type === b.type && a.title === b.title;

export const getQueues = (): DownloadQueue[] => read(QUEUES);

export function saveQueue(title: string, limit: number, files: QueuedFile[]) {
  const id = `queue_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  store(QUEUES, [...getQueues(), { id, title, limit, files }]);
  return id;
}

export function removeQueue(id: string) {
  store(QUEUES, getQueues().filter((q) => q.id !== id));
}

export function removeQueuedFile(id: string, file: QueuedFile) {
  const queues = getQueues();
  for (const q of queues) {
    if (q.id === id) q.files = q.files.filter((f) => !(f.url === file.url && isSameFile(f, file)));
  }
  store(QUEUES, queues.filter((q) => q.files.length));
}

/** Runs up to `limit` tasks at a time. A paused task gives its place to the next one, and the phone may sleep while all are paused. */
export function runPool<T>(
  items: T[],
  limit: number,
  run: (item: T, index: number, onPause: (paused: boolean) => void) => Promise<void>,
  stopped: () => boolean,
  awake: { hold(): void; release(): void },
  delayMs = () => 0,
): Promise<void> {
  return new Promise((resolve) => {
    let next = 0;
    let finished = 0;
    let active = 0;
    const start = async (index: number) => {
      let paused = false;
      const onPause = (value: boolean) => {
        if (value === paused) return;
        paused = value;
        active += value ? -1 : 1;
        fill();
      };
      active++;
      try {
        await run(items[index], index, onPause);
      } catch (e) {
        console.error("Queued download failed:", e);
      }
      if (next < items.length && !stopped()) await new Promise((r) => setTimeout(r, delayMs()));
      if (!paused) active--;
      finished++;
      fill();
    };
    const fill = () => {
      while (active < Math.max(1, limit) && next < items.length && !stopped()) start(next++);
      if (active > 0) awake.hold();
      else awake.release();
      if (finished === next && (next === items.length || stopped())) resolve();
    };
    fill();
  });
}
