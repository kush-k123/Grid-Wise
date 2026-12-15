type AiGoalQuota = { day: string; count: number };
export type AiGoalQuotaBucket = { key: string; scope: "network" | "shared" };

const serverState = globalThis as typeof globalThis & {
  __gridwiseAiGoalUsage?: Map<string, AiGoalQuota>;
  __gridwiseAiGoalLocks?: Map<string, Promise<void>>;
};

const usageByBucket = (serverState.__gridwiseAiGoalUsage ??= new Map());
const locksByBucket = (serverState.__gridwiseAiGoalLocks ??= new Map());

/** Prefer Cloudflare's edge-provided client address; never trust a caller-supplied identity. */
export async function quotaBucketFromRequestHeaders(headers: Headers): Promise<AiGoalQuotaBucket> {
  const address = headers.get("cf-connecting-ip")?.trim();
  if (!address || address.length > 128) {
    return { key: "unidentified-clients", scope: "shared" };
  }
  try {
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(address));
    const hash = [...new Uint8Array(digest)]
      .map((byte) => byte.toString(16).padStart(2, "0"))
      .join("");
    return { key: `network:${hash}`, scope: "network" };
  } catch {
    return { key: "unidentified-clients", scope: "shared" };
  }
}

export function localDayKey(timeZone: string, now = new Date()): string {
  let parts: Intl.DateTimeFormatPart[];
  try {
    parts = new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(now);
  } catch {
    throw new Error("The browser time zone is invalid. Reload and try again.");
  }
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values["year"]}-${values["month"]}-${values["day"]}`;
}

export async function withQuotaLock<T>(bucketKey: string, task: () => Promise<T>): Promise<T> {
  const prior = locksByBucket.get(bucketKey) ?? Promise.resolve();
  let release = () => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const queued = prior.then(() => gate);
  locksByBucket.set(bucketKey, queued);
  await prior;
  try {
    return await task();
  } finally {
    release();
    if (locksByBucket.get(bucketKey) === queued) locksByBucket.delete(bucketKey);
  }
}

export function successfulAiGoalsForDay(bucketKey: string, day: string): number {
  const record = usageByBucket.get(`${bucketKey}:${day}`);
  return record?.day === day ? record.count : 0;
}

export function recordSuccessfulAiGoal(bucketKey: string, day: string): number {
  const key = `${bucketKey}:${day}`;
  const count = successfulAiGoalsForDay(bucketKey, day) + 1;
  usageByBucket.set(key, { day, count });
  return count;
}
