import type { Block } from "@/types/news.types";

type WithBlocks = { blocks: Block[] };

/** 항목들의 timeline 블록에 적힌 article_id 를 모두 모은다(중복 제거). */
export function collectTimelineArticleIds(items: readonly WithBlocks[]): string[] {
  const ids = new Set<string>();
  for (const it of items) {
    for (const b of it.blocks) {
      if (b.type !== "timeline") continue;
      for (const e of b.events) if (e.article_id !== null) ids.add(e.article_id);
    }
  }
  return [...ids];
}

/** 실제로 없는 기사를 가리키는 article_id 는 null 로 바꾼다(누르면 "없는 기사"가 뜨지 않게). */
export function dropUnknownTimelineArticleIds<T extends WithBlocks>(
  items: readonly T[],
  known: ReadonlySet<string>,
): T[] {
  return items.map((it) => ({
    ...it,
    blocks: it.blocks.map((b) =>
      b.type !== "timeline"
        ? b
        : {
            ...b,
            events: b.events.map((e) =>
              e.article_id !== null && !known.has(e.article_id) ? { ...e, article_id: null } : e,
            ),
          },
    ),
  }));
}
