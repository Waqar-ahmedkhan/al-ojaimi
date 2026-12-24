import type { ProjectDetailDto } from "@/types/pms";

interface CacheEntry {
  data: ProjectDetailDto;
  refreshKey: number;
}

const projectCache = new Map<string, CacheEntry>();
const inflightFetches = new Map<string, Promise<ProjectDetailDto | null>>();

export function getCachedProject(
  projectId: string,
  refreshKey: number
): ProjectDetailDto | null {
  const entry = projectCache.get(projectId);
  if (!entry || entry.refreshKey !== refreshKey) return null;
  return entry.data;
}

export function fetchProjectDetail(
  projectId: string,
  refreshKey: number,
  forceRefresh = false
): Promise<ProjectDetailDto | null> {
  if (!forceRefresh) {
    const cached = getCachedProject(projectId, refreshKey);
    if (cached) return Promise.resolve(cached);
  }

  const inflightKey = `${projectId}:${refreshKey}:${forceRefresh ? "force" : "soft"}`;
  const existing = inflightFetches.get(inflightKey);
  if (existing) return existing;

  const promise = fetch(`/api/projects/${encodeURIComponent(projectId)}`, {
    cache: "no-store",
  })
    .then(async (res) => {
      if (!res.ok) return null;
      const json: ProjectDetailDto = await res.json();
      // Drop entries from older refreshKeys to prevent unbounded stale memory
      for (const [key, val] of projectCache.entries()) {
        if (val.refreshKey !== refreshKey) projectCache.delete(key);
      }
      projectCache.set(projectId, { data: json, refreshKey });
      return json;
    })
    .catch(() => null)
    .finally(() => {
      inflightFetches.delete(inflightKey);
    });

  inflightFetches.set(inflightKey, promise);
  return promise;
}
