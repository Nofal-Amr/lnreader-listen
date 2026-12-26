import { z } from 'zod';

const text = z.string().max(8192);
const date = z.string().max(64).nullable();
const chapterSchema = z.object({
  path: text.min(1),
  name: text,
  position: z.number().int().nullable(),
  chapterNumber: z.number().finite().nullable(),
  scanlator: text.nullable(),
  progress: z.number().min(0).max(100).nullable(),
  unread: z.boolean().nullable(),
  bookmark: z.boolean().nullable(),
  readTime: date,
});
const novelSchema = z.object({
  pluginId: text.min(1),
  path: text.min(1),
  name: text,
  cover: text.nullable(),
  chapters: z.array(chapterSchema).max(100000),
});
export const snapshotSchema = z.object({
  version: z.literal(1),
  novels: z.array(novelSchema).max(10000),
});
export type SyncSnapshot = z.infer<typeof snapshotSchema>;
export type SyncChapter = z.infer<typeof chapterSchema>;

export const novelKey = (n: { pluginId: string; path: string }) =>
  JSON.stringify([n.pluginId, n.path]);

// MVP is deliberately additive: no remote deletes or local download state.
export function mergeChapter(
  local: SyncChapter,
  remote: SyncChapter,
): SyncChapter {
  return {
    ...local,
    progress:
      local.progress === null && remote.progress === null
        ? null
        : Math.max(local.progress ?? 0, remote.progress ?? 0),
    unread: local.unread !== false && remote.unread !== false,
    bookmark: local.bookmark === true || remote.bookmark === true,
    readTime:
      [local.readTime, remote.readTime]
        .filter((v): v is string => v !== null)
        .sort()
        .at(-1) ?? null,
  };
}

export function mergeSnapshots(snapshots: SyncSnapshot[]): SyncSnapshot {
  const books = new Map<string, SyncSnapshot['novels'][number]>();
  for (const snapshot of snapshots) {
    for (const novel of snapshot.novels) {
      const key = novelKey(novel);
      const previous = books.get(key);
      if (!previous) {
        books.set(key, novel);
        continue;
      }
      const chapters = new Map(previous.chapters.map(c => [c.path, c]));
      for (const c of novel.chapters) {
        const old = chapters.get(c.path);
        chapters.set(c.path, old ? mergeChapter(old, c) : c);
      }
      books.set(key, { ...previous, chapters: [...chapters.values()] });
    }
  }
  return { version: 1, novels: [...books.values()] };
}
