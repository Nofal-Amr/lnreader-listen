import { and, desc, eq, isNotNull, sql } from 'drizzle-orm';
import { dbManager } from '@database/db';
import { BUILT_IN_CATEGORY_IDS } from '@database/constants';
import {
  chapterSchema,
  novelSchema,
  novelCategorySchema,
} from '@database/schema';
import { mergeChapter, snapshotSchema, type SyncSnapshot } from './snapshot';
import { usePlayerStore } from '@services/listen/playerStore';
import {
  LIBRARY_SETTINGS,
  type LibrarySettings,
} from '@hooks/persisted/useSettings';
import { getMMKVObject } from '@utils/mmkv/mmkv';
import { novelPersistence } from '@hooks/persisted/useNovel/store-helper/contracts';
import type { ChapterInfo } from '@database/types';

export async function captureLibrary(): Promise<SyncSnapshot> {
  const player = usePlayerStore.getState();
  const privateMode =
    getMMKVObject<LibrarySettings>(LIBRARY_SETTINGS)?.incognitoMode;
  const currentListening =
    !privateMode &&
    player.source === 'library' &&
    (player.state === 'playing' || player.state === 'paused') &&
    player.progress.total > 0
      ? player
      : undefined;
  return dbManager.write(async tx => {
    const novels = await tx
      .select({
        id: novelSchema.id,
        pluginId: novelSchema.pluginId,
        path: novelSchema.path,
        name: novelSchema.name,
        cover: novelSchema.cover,
      })
      .from(novelSchema)
      .where(
        and(
          eq(novelSchema.inLibrary, true),
          sql`coalesce(${novelSchema.isLocal}, 0) = 0`,
        ),
      )
      .all();
    const out: SyncSnapshot['novels'] = [];
    for (const { id, ...novel } of novels) {
      const chapters = await tx
        .select({
          path: chapterSchema.path,
          name: chapterSchema.name,
          position: chapterSchema.position,
          chapterNumber: chapterSchema.chapterNumber,
          scanlator: chapterSchema.scanlator,
          progress: chapterSchema.progress,
          unread: chapterSchema.unread,
          bookmark: chapterSchema.bookmark,
          readTime: chapterSchema.readTime,
        })
        .from(chapterSchema)
        .where(eq(chapterSchema.novelId, id))
        .all();
      // Preserve the listening position even when the reader WebView is closed.
      if (currentListening?.novel?.id === id && currentListening.chapter) {
        const active = chapters.find(
          c => c.path === currentListening.chapter?.path,
        );
        if (active) {
          active.progress = Math.max(
            active.progress ?? 0,
            Math.floor(
              (100 * currentListening.progress.index) /
                currentListening.progress.total,
            ),
          );
          // Existing history uses local SQLite datetime strings.
          const now = new Date();
          active.readTime = new Date(
            now.getTime() - now.getTimezoneOffset() * 60000,
          )
            .toISOString()
            .slice(0, 19)
            .replace('T', ' ');
        }
      }
      out.push({
        ...novel,
        cover:
          novel.cover?.startsWith('https://') ||
          novel.cover?.startsWith('http://')
            ? novel.cover
            : null,
        chapters,
      });
    }
    return snapshotSchema.parse({ version: 1, novels: out });
  });
}

export async function importLibrary(snapshot: SyncSnapshot): Promise<void> {
  const resumes = await dbManager.write(async tx => {
    const updates: {
      pluginId: string;
      novelPath: string;
      chapter: ChapterInfo;
    }[] = [];
    for (const { chapters, ...novel } of snapshot.novels) {
      await tx
        .insert(novelSchema)
        .values({ ...novel, inLibrary: true, isLocal: false })
        .onConflictDoNothing({
          target: [novelSchema.path, novelSchema.pluginId],
        })
        .run();
      const existing = await tx
        .select()
        .from(novelSchema)
        .where(
          and(
            eq(novelSchema.path, novel.path),
            eq(novelSchema.pluginId, novel.pluginId),
          ),
        )
        .get();
      if (!existing || existing.isLocal) continue;
      const categories = await tx
        .select()
        .from(novelCategorySchema)
        .where(eq(novelCategorySchema.novelId, existing.id))
        .all();
      if (categories.length === 0) {
        await tx
          .insert(novelCategorySchema)
          .values({
            novelId: existing.id,
            categoryId: BUILT_IN_CATEGORY_IDS.default,
          })
          .onConflictDoNothing()
          .run();
      }
      await tx
        .update(novelSchema)
        .set({ inLibrary: true })
        .where(eq(novelSchema.id, existing.id))
        .run();
      const local = new Map(
        (
          await tx
            .select()
            .from(chapterSchema)
            .where(eq(chapterSchema.novelId, existing.id))
            .all()
        ).map(c => [c.path, c]),
      );
      for (const c of chapters) {
        const old = local.get(c.path);
        if (!old) {
          await tx
            .insert(chapterSchema)
            .values({ ...c, novelId: existing.id, isDownloaded: false })
            .run();
        } else {
          const merged = mergeChapter(old, c);
          if (
            merged.progress !== old.progress ||
            merged.unread !== old.unread ||
            merged.bookmark !== old.bookmark ||
            merged.readTime !== old.readTime
          ) {
            await tx
              .update(chapterSchema)
              .set({
                progress: merged.progress,
                unread: merged.unread,
                bookmark: merged.bookmark,
                readTime: merged.readTime,
              })
              .where(eq(chapterSchema.id, old.id))
              .run();
          }
        }
      }
      await tx
        .update(novelSchema)
        .set({
          lastReadAt: sql`(select max(readTime) from Chapter where novelId = ${existing.id})`,
        })
        .where(eq(novelSchema.id, existing.id))
        .run();
      const last = await tx
        .select()
        .from(chapterSchema)
        .where(
          and(
            eq(chapterSchema.novelId, existing.id),
            isNotNull(chapterSchema.readTime),
          ),
        )
        .orderBy(desc(chapterSchema.readTime), desc(chapterSchema.position))
        .limit(1)
        .get();
      if (last) {
        updates.push({
          pluginId: novel.pluginId,
          novelPath: novel.path,
          chapter: last,
        });
      }
    }
    return updates;
  });
  // Map to local IDs only after the SQL transaction has committed.
  for (const { chapter, ...key } of resumes) {
    novelPersistence.writeLastRead(key, chapter);
  }
}
