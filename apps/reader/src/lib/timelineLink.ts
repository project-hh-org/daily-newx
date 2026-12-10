// timeline 사건 한 줄을 눌렀을 때 갈 곳. 우리 기사(article_id)가 우선, 없으면 원문(url).
export type TimelineEventTarget = { kind: "article"; id: string } | { kind: "url"; url: string };

type EventLinks = { article_id: string | null; url: string | null };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function timelineEventTarget(e: EventLinks, currentId?: string): TimelineEventTarget | null {
  const id = e.article_id?.trim() ?? "";
  // 지금 보고 있는 기사를 가리키면 이동할 곳이 없으니 원문 링크로 넘어간다.
  if (UUID.test(id) && id !== currentId) return { kind: "article", id };
  const url = e.url?.trim() ?? "";
  if (/^https?:\/\//i.test(url)) return { kind: "url", url };
  return null;
}
