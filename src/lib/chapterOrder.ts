import type { Chapter } from '../types.ts';

export function sortChapters(chapters: Chapter[]): Chapter[] {
  return [...chapters].sort((a, b) => {
    const numDiff = (Number(a.number) || 0) - (Number(b.number) || 0);
    if (numDiff !== 0) return numDiff;
    if (a.id === 'getting-started') return -1;
    if (b.id === 'getting-started') return 1;
    return a.title.localeCompare(b.title);
  });
}

export function clampChapterNumber(raw: unknown, fallback: number, max: number): number {
  const safeMax = Math.max(1, max);
  const parsed = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(parsed) || parsed < 1) {
    return Math.min(Math.max(1, Math.round(fallback)), safeMax);
  }
  return Math.min(Math.max(1, Math.round(parsed)), safeMax);
}

/**
 * Re-assigns contiguous chapter numbers (1..N) while preserving sorted order.
 * Returns the aligned list and the subset of chapters whose number changed.
 */
export function normalizeChapters(chapters: Chapter[]): {
  chapters: Chapter[];
  changed: Chapter[];
} {
  const ordered = sortChapters(chapters);
  const aligned: Chapter[] = [];
  const changed: Chapter[] = [];
  ordered.forEach((chapter, idx) => {
    const nextNumber = idx + 1;
    if (chapter.number !== nextNumber) {
      const updated = { ...chapter, number: nextNumber };
      aligned.push(updated);
      changed.push(updated);
    } else {
      aligned.push(chapter);
    }
  });
  return { chapters: aligned, changed };
}

/**
 * Places a new or updated chapter at `desiredNumber` (1-indexed),
 * shifts other chapters so numbers remain strictly sequential (1..N),
 * and returns the saved chapter, full aligned list, and all chapters that changed.
 */
export function placeChapterAtNumber(
  existingChapters: Chapter[],
  target: Chapter,
  desiredNumber?: number
): {
  chapter: Chapter;
  chapters: Chapter[];
  changed: Chapter[];
} {
  const others = sortChapters(existingChapters.filter((c) => c.id !== target.id));
  const maxPos = others.length + 1;
  const targetPos = clampChapterNumber(desiredNumber, maxPos, maxPos);

  const combined = [...others];
  combined.splice(targetPos - 1, 0, { ...target, number: targetPos });

  const prevNumberById = new Map(existingChapters.map((c) => [c.id, c.number]));
  const aligned: Chapter[] = [];
  const changed: Chapter[] = [];

  combined.forEach((ch, idx) => {
    const nextNumber = idx + 1;
    const nextCh = ch.number === nextNumber ? ch : { ...ch, number: nextNumber };
    aligned.push(nextCh);
    if (ch.id === target.id || prevNumberById.get(ch.id) !== nextNumber) {
      changed.push(nextCh);
    }
  });

  const saved = aligned.find((c) => c.id === target.id) || { ...target, number: targetPos };
  return { chapter: saved, chapters: aligned, changed };
}
