import { describe, it, expect } from "vitest";
import type { ToolCatalogEntry } from "@/types/news.types";
import { normalizeQuery, matchesTool, filterCatalog, selectedEntries } from "@/lib/toolSearch";

const tool = (p: Partial<ToolCatalogEntry> & Pick<ToolCatalogEntry, "key" | "name" | "vendor" | "category">): ToolCatalogEntry => ({
  full_names: [],
  blurb: "",
  links: [],
  ...p,
});

const CATALOG: ToolCatalogEntry[] = [
  tool({ key: "claude", name: "Claude", vendor: "Anthropic", category: "model" }),
  tool({ key: "gemini", name: "Gemini", vendor: "Google", category: "model", full_names: ["Gemini 3.6 Flash", "Gemini 3.6 Pro"] }),
  tool({ key: "gemma", name: "Gemma", vendor: "Google", category: "model" }),
  tool({ key: "gpt", name: "GPT · ChatGPT", vendor: "OpenAI", category: "model" }),
  tool({ key: "kimi-k3", name: "Kimi K3", vendor: "Moonshot AI", category: "model" }),
  tool({ key: "claude-code", name: "Claude Code", vendor: "Anthropic", category: "coding" }),
  tool({ key: "gemini-cli", name: "Gemini CLI", vendor: "Google", category: "coding" }),
  tool({ key: "gemini-code-assist", name: "Gemini Code Assist", vendor: "Google", category: "coding" }),
  tool({ key: "llama-cpp", name: "llama.cpp", vendor: "ggml", category: "coding" }),
  tool({ key: "ollama", name: "Ollama", vendor: "Ollama", category: "coding" }),
];

const keys = (xs: ToolCatalogEntry[]): string[] => xs.map((t) => t.key);

describe("normalizeQuery", () => {
  it("대소문자·공백·구분 기호를 지운다", () => {
    expect(normalizeQuery("  Gemini 3.6 Pro ")).toBe("gemini36pro");
    expect(normalizeQuery("GPT · ChatGPT")).toBe("gptchatgpt");
    expect(normalizeQuery("llama.cpp")).toBe("llamacpp");
  });
});

describe("filterCatalog", () => {
  it("빈 검색어(공백만 포함)는 전체를 원래 순서로 돌려준다", () => {
    expect(keys(filterCatalog(CATALOG, ""))).toEqual(keys(CATALOG));
    expect(keys(filterCatalog(CATALOG, "   "))).toEqual(keys(CATALOG));
  });

  it("name 부분 일치: gem → Gemini, Gemma, Gemini CLI, Gemini Code Assist", () => {
    expect(keys(filterCatalog(CATALOG, "gem"))).toEqual(["gemini", "gemma", "gemini-cli", "gemini-code-assist"]);
  });

  it("vendor 영문·한글 별칭 모두 일치", () => {
    const google = ["gemini", "gemma", "gemini-cli", "gemini-code-assist"];
    expect(keys(filterCatalog(CATALOG, "google"))).toEqual(google);
    expect(keys(filterCatalog(CATALOG, "구글"))).toEqual(google);
    expect(keys(filterCatalog(CATALOG, "moonshot ai"))).toEqual(["kimi-k3"]);
  });

  it("full_names 버전 표기로 찾는다(공백 무시)", () => {
    expect(keys(filterCatalog(CATALOG, "Gemini 3"))).toEqual(["gemini"]);
    expect(keys(filterCatalog(CATALOG, "gemini3.6pro"))).toEqual(["gemini"]);
  });

  it("구분 기호가 섞인 이름도 이어 쓴 검색어로 찾는다", () => {
    expect(keys(filterCatalog(CATALOG, "gptchat"))).toEqual(["gpt"]);
    expect(keys(filterCatalog(CATALOG, "llamacpp"))).toEqual(["llama-cpp"]);
  });

  it("맞는 게 없으면 빈 배열", () => {
    expect(filterCatalog(CATALOG, "zzz")).toEqual([]);
  });
});

describe("matchesTool", () => {
  it("대소문자 무시", () => {
    const claude = tool({ key: "claude", name: "Claude", vendor: "Anthropic", category: "model" });
    expect(matchesTool(claude, "CLAUDE")).toBe(true);
  });
});

describe("selectedEntries", () => {
  it("고른 순서를 유지하고 카탈로그에 없는 키는 건너뛴다", () => {
    expect(keys(selectedEntries(CATALOG, ["ollama", "gone", "claude"]))).toEqual(["ollama", "claude"]);
  });
});
