import type { ToolCatalogEntry } from "@/types/news.types";

// 도구 선택 화면 검색 — 순수 함수(RN 런타임 불필요, vitest 대상).

/** 비교용 정규화: 유니코드 정규화(NFKC) → 소문자 → 공백·구분 기호(· - _ .) 제거. */
export function normalizeQuery(s: string): string {
  return s.normalize("NFKC").toLowerCase().replace(/[\s·\-_.]+/g, "");
}

// vendor 는 DB에 영문으로 저장돼 있어 한글 회사명으로는 안 잡힌다.
// 카탈로그에 한글 필드가 생기기 전까지 쓰는 화면 전용 별칭(키 = normalizeQuery(vendor)).
const VENDOR_ALIASES: Readonly<Record<string, readonly string[]>> = {
  google: ["구글"],
  openai: ["오픈ai", "오픈에이아이"],
  anthropic: ["앤트로픽", "앤스로픽"],
  meta: ["메타"],
  microsoft: ["마이크로소프트", "ms"],
  github: ["깃허브"],
  alibaba: ["알리바바"],
  mistralai: ["미스트랄"],
  deepseek: ["딥시크"],
  xai: ["엑스ai"],
  moonshotai: ["문샷"],
  nvidia: ["엔비디아"],
  ibm: ["아이비엠"],
  tencent: ["텐센트"],
  bytedance: ["바이트댄스"],
  xiaomi: ["샤오미"],
};

function haystack(t: ToolCatalogEntry): string[] {
  const vendor = normalizeQuery(t.vendor);
  return [
    normalizeQuery(t.name),
    vendor,
    ...(VENDOR_ALIASES[vendor] ?? []).map(normalizeQuery),
    ...t.full_names.map(normalizeQuery),
  ];
}

/** name · vendor(+한글 별칭) · full_names 중 하나라도 검색어를 포함하면 true. 빈 검색어는 전부 일치. */
export function matchesTool(t: ToolCatalogEntry, query: string): boolean {
  const q = normalizeQuery(query);
  if (q === "") return true;
  return haystack(t).some((h) => h.includes(q));
}

/** 검색어로 카탈로그를 거른다(원래 순서 유지). */
export function filterCatalog(catalog: readonly ToolCatalogEntry[], query: string): ToolCatalogEntry[] {
  return catalog.filter((t) => matchesTool(t, query));
}

/** 선택한 키를 고른 순서대로 카탈로그 항목으로 바꾼다. 카탈로그에 없는 키는 건너뛴다. */
export function selectedEntries(catalog: readonly ToolCatalogEntry[], keys: readonly string[]): ToolCatalogEntry[] {
  const byKey = new Map(catalog.map((t) => [t.key, t] as const));
  return keys.flatMap((k) => {
    const t = byKey.get(k);
    return t ? [t] : [];
  });
}
