import { NextResponse } from "next/server";
import { verifyBearer } from "@/lib/auth";
import { toolCatalogReviewIngestSchema } from "@/types/news.types";
import { applyToolCatalogReview, getPendingToolCatalog } from "@/services/toolCatalogRepository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 50;

// GET /api/tool-catalog/review?limit=10 — Bearer. 검사 대기(pending_review) 도구를
// 오래된 것부터 limit개 돌려준다. remaining은 이번에 못 받은 나머지 개수.
export async function GET(req: Request): Promise<Response> {
  if (!verifyBearer(req)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const raw = Number(new URL(req.url).searchParams.get("limit") ?? DEFAULT_LIMIT);
  const limit = Number.isInteger(raw) && raw > 0 ? Math.min(raw, MAX_LIMIT) : DEFAULT_LIMIT;
  try {
    const result = await getPendingToolCatalog(limit);
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "unknown error" },
      { status: 500 },
    );
  }
}

// POST /api/tool-catalog/review — Bearer. 검사 결과를 반영한다.
// approve → active(+name/blurb/links 보강), reject → rejected. pending_review인 행만 바뀌고,
// 이미 처리된 key는 skipped로 돌려준다.
export async function POST(req: Request): Promise<Response> {
  if (!verifyBearer(req)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid json" }, { status: 400 });
  }
  const parsed = toolCatalogReviewIngestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "validation failed", issues: parsed.error.issues },
      { status: 422 },
    );
  }
  try {
    const result = await applyToolCatalogReview(parsed.data.decisions);
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "unknown error" },
      { status: 500 },
    );
  }
}
