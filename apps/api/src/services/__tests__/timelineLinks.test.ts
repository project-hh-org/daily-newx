import { describe, expect, it } from "vitest";
import { blockSchema, type Block } from "@/types/news.types";
import { collectTimelineArticleIds, dropUnknownTimelineArticleIds } from "@/services/timelineLinks";

const KNOWN = "c7d59160-0000-4000-8000-000000000000";
const GONE = "11111111-2222-4333-8444-555555555555";

const timeline = (events: unknown[]): Block => blockSchema.parse({ type: "timeline", events });

describe("timeline 사건 링크 스키마", () => {
  it("링크 필드는 선택이고, 틀린 형식은 게시를 막지 않고 null 로 바뀐다", () => {
    const b = timeline([
      { date: "11월", text: "가" },
      { date: "12월 9일", text: "나", article_id: "not-a-uuid", url: "ftp://x" },
      { date: null, text: "다", article_id: KNOWN, url: "https://news.example.com/a" },
    ]);
    expect(b.type === "timeline" && b.events.map((e) => [e.article_id, e.url])).toEqual([
      [null, null],
      [null, null],
      [KNOWN, "https://news.example.com/a"],
    ]);
  });
});

describe("dropUnknownTimelineArticleIds", () => {
  it("DB 에 없는 기사 id 만 지우고 url 과 다른 블록은 그대로 둔다", () => {
    const items = [
      {
        blocks: [
          blockSchema.parse({ type: "paragraph", text: "본문" }),
          timeline([
            { text: "있는 기사", article_id: KNOWN },
            { text: "없는 기사", article_id: GONE, url: "https://news.example.com/b" },
          ]),
        ],
      },
    ];
    expect(collectTimelineArticleIds(items)).toEqual([KNOWN, GONE]);
    const out = dropUnknownTimelineArticleIds(items, new Set([KNOWN]));
    expect(out[0]?.blocks[0]).toEqual(items[0]?.blocks[0]);
    const tl = out[0]?.blocks[1];
    expect(tl?.type === "timeline" && tl.events.map((e) => [e.article_id, e.url])).toEqual([
      [KNOWN, null],
      [null, "https://news.example.com/b"],
    ]);
  });
});
