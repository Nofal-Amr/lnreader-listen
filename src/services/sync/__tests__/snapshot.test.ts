import { mergeSnapshots, snapshotSchema, type SyncChapter } from '../snapshot';

const chapter = (progress: number, readTime: string): SyncChapter => ({
  path: '/chapter/1',
  name: 'One',
  position: 1,
  chapterNumber: 1,
  scanlator: null,
  progress,
  unread: true,
  bookmark: false,
  readTime,
});
const book = (pluginId: string, progress: number, readTime: string) => ({
  version: 1 as const,
  novels: [
    {
      pluginId,
      path: '/book',
      name: 'Book',
      cover: null,
      chapters: [chapter(progress, readTime)],
    },
  ],
});
describe('library sync', () => {
  it('unions matching source/path and preserves furthest progress and latest time', () => {
    const a = book('source', 70, '2026-12-26 08:00:00');
    const b = book('source', 20, '2026-12-26 09:00:00');
    b.novels[0].chapters[0].bookmark = true;
    const merged = mergeSnapshots([a, b]);
    expect(merged.novels).toHaveLength(1);
    expect(merged.novels[0].chapters[0]).toMatchObject({
      progress: 70,
      bookmark: true,
      readTime: '2026-12-26 09:00:00',
    });
  });
  it('does not conflate two sources with the same path', () => {
    expect(
      mergeSnapshots([book('a', 10, ''), book('b', 20, '')]).novels,
    ).toHaveLength(2);
  });
  it('rejects unknown versions and invalid progress', () => {
    expect(snapshotSchema.safeParse({ version: 2, novels: [] }).success).toBe(
      false,
    );
    expect(snapshotSchema.safeParse(book('a', 101, '')).success).toBe(false);
  });
});
