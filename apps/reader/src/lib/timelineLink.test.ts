import { describe, expect, it } from "vitest";
import { timelineEventTarget } from "./timelineLink";
import { blockSchema } from "@/types/news.types";

const A = "9f193ba7-fca1-49e4-a604-759eaab4c0bf";
const B = "c7d59160-0000-4000-8000-000000000000";

describe("timelineEventTarget", () => {
  it("우리 기사가 있으면 기사로 간다", () => {
    expect(timelineEventTarget({ article_id: B, url: "https://x.com/a" }, A)).toEqual({ kind: "article", id: B });
  });
  it("지금 보는 기사를 가리키면 원문으로, 원문도 없으면 링크 없음", () => {
    expect(timelineEventTarget({ article_id: A, url: "https://x.com/a" }, A)).toEqual({ kind: "url", url: "https://x.com/a" });
    expect(timelineEventTarget({ article_id: A, url: null }, A)).toBeNull();
  });
  it("형식이 틀린 값은 링크로 만들지 않는다", () => {
    expect(timelineEventTarget({ article_id: "abc", url: "javascript:alert(1)" })).toBeNull();
    expect(timelineEventTarget({ article_id: null, url: null })).toBeNull();
  });
});

describe("timeline 블록 스키마", () => {
  it("링크 없는 예전 데이터도 그대로 읽힌다", () => {
    const b = blockSchema.parse({ type: "timeline", events: [{ date: "11월", text: "인스타그램 DM에 Muse 탑재" }] });
    expect(b).toEqual({
      type: "timeline",
      events: [{ date: "11월", text: "인스타그램 DM에 Muse 탑재", article_id: null, url: null }],
    });
  });
});
