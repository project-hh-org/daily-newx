import type { ReactElement } from "react";
import { View, Image, Pressable, Linking, ScrollView } from "react-native";
import { useRouter } from "expo-router";
import type { Block } from "@/types/news.types";
import { useColors, radius, space } from "@/lib/theme";
import { Type } from "@/ui/Type";
import { timelineEventTarget } from "@/lib/timelineLink";

type Props = {
  blocks: readonly Block[];
  /** 지금 보고 있는 기사 id — timeline 사건이 이 기사를 가리키면 링크로 만들지 않는다. */
  currentId?: string;
};

const PRO_GREEN = "#2E7D5B";

// 코드/터미널 카드 — 라이트·다크 모드 무관하게 항상 다크(CLI 룩).
const CODE_BG = "#161616";
const CODE_RULE = "#262626";
const CODE_FG = "#E8E8E8";
const CODE_DIM = "#8A8A8A";

function hostOf(url: string): string {
  try {
    return new URL(url).host.replace(/^www\./, "");
  } catch {
    return url;
  }
}
function openUrl(url: string): void {
  void Linking.openURL(url);
}
function clean(arr: readonly string[]): string[] {
  return arr.filter((s) => s.trim().length > 0);
}

function BlockView({ block, currentId }: { block: Block; currentId?: string }): ReactElement | null {
  const c = useColors();
  const router = useRouter();
  switch (block.type) {
    case "heading":
      return (
        <Type variant="h1" style={{ marginTop: space.sm }}>
          {block.text}
        </Type>
      );
    case "paragraph":
      return (
        <Type variant="body" tone="inkSoft">
          {block.text}
        </Type>
      );
    case "bullets": {
      const items = clean(block.items);
      if (items.length === 0) return null;
      return (
        <View style={{ gap: space.xs }}>
          {!!block.label && (
            <Type variant="label" tone="inkMuted">
              {block.label}
            </Type>
          )}
          <View style={{ gap: space.sm }}>
            {items.map((it, i) => (
              <View key={i} style={{ flexDirection: "row", gap: space.md }}>
                <Type variant="body" tone="inkMuted">
                  —
                </Type>
                <Type variant="body" tone="inkSoft" style={{ flex: 1 }}>
                  {it}
                </Type>
              </View>
            ))}
          </View>
        </View>
      );
    }
    case "numbered": {
      const items = clean(block.items);
      if (items.length === 0) return null;
      return (
        <View style={{ gap: space.xs }}>
          {!!block.label && (
            <Type variant="label" tone="inkMuted">
              {block.label}
            </Type>
          )}
          <View style={{ gap: space.sm }}>
            {items.map((it, i) => (
              <View key={i} style={{ flexDirection: "row", gap: space.md }}>
                <Type variant="body" tone="accent" style={{ minWidth: space.lg }}>
                  {i + 1}
                </Type>
                <Type variant="body" tone="inkSoft" style={{ flex: 1 }}>
                  {it}
                </Type>
              </View>
            ))}
          </View>
        </View>
      );
    }
    case "quote":
      return (
        <View>
          <Type variant="display" tone="accent" style={{ fontSize: 44, lineHeight: 40 }}>
            “
          </Type>
          <Type variant="h1">{block.text}</Type>
          {!!block.cite && (
            <Type variant="meta" tone="inkMuted" style={{ marginTop: space.sm }}>
              {`— ${block.cite}`}
            </Type>
          )}
        </View>
      );
    case "stat":
      return (
        <View style={{ borderTopWidth: 1, borderBottomWidth: 1, borderColor: c.rule, paddingVertical: 18 }}>
          <Type variant="display" style={{ fontSize: 40, lineHeight: 46 }}>
            {block.value}
          </Type>
          {!!block.label && (
            <Type variant="meta" tone="inkSoft" style={{ marginTop: space.xs }}>
              {block.label}
            </Type>
          )}
        </View>
      );
    case "callout":
      return (
        <View style={{ borderLeftWidth: 2, borderLeftColor: c.accent, paddingLeft: space.lg }}>
          {!!block.label && (
            <Type variant="label" tone="accent">
              {block.label}
            </Type>
          )}
          <Type variant="body" tone="ink" style={{ marginTop: space.xs }}>
            {block.text}
          </Type>
        </View>
      );
    case "definition":
      return (
        <View style={{ flexDirection: "row", gap: space.md }}>
          <View style={{ width: 3, borderRadius: 2, backgroundColor: c.accent }} />
          <View style={{ flex: 1 }}>
            <Type variant="label" tone="inkMuted" style={{ marginBottom: space.xs }}>
              용어
            </Type>
            <Type variant="h2">{block.term}</Type>
            <Type variant="body" tone="inkSoft" style={{ marginTop: space.xs }}>
              {block.text}
            </Type>
          </View>
        </View>
      );
    case "divider":
      return (
        <Type variant="body" tone="inkMuted" style={{ textAlign: "center" }}>
          · · ·
        </Type>
      );
    case "code": {
      const hasLang = block.lang !== null && block.lang.length > 0;
      return (
        <View
          style={{
            backgroundColor: CODE_BG,
            borderRadius: radius.lg,
            borderWidth: 1,
            borderColor: CODE_RULE,
            overflow: "hidden",
          }}
        >
          {hasLang && (
            <View style={{ paddingHorizontal: space.md, paddingTop: space.sm }}>
              <Type variant="caption" style={{ color: CODE_DIM, letterSpacing: 1 }}>
                {(block.lang ?? "").toUpperCase()}
              </Type>
            </View>
          )}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ padding: space.md, paddingTop: hasLang ? space.sm : space.md }}>
            <Type variant="meta" style={{ fontFamily: "monospace", color: CODE_FG, lineHeight: 20 }}>
              {block.code}
            </Type>
          </ScrollView>
        </View>
      );
    }
    case "embed":
      return (
        <Pressable
          onPress={() => openUrl(block.url)}
          accessibilityRole="link"
          style={{ borderWidth: 1, borderColor: c.rule, borderRadius: 10, padding: 14, backgroundColor: c.surface, cursor: "pointer" }}
        >
          <Type variant="h2" numberOfLines={2}>
            {block.title ?? block.url}
          </Type>
          <Type variant="label" tone="accent" style={{ marginTop: space.xs }}>
            {`${block.provider ?? hostOf(block.url)}  ›`}
          </Type>
        </Pressable>
      );
    case "table": {
      if (block.rows.length === 0) return null;
      return (
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View style={{ borderWidth: 1, borderColor: c.rule, borderRadius: radius.md, overflow: "hidden" }}>
            {block.headers.length > 0 && (
              <View style={{ flexDirection: "row", backgroundColor: c.surface }}>
                {block.headers.map((h, i) => (
                  <Type
                    key={i}
                    variant="meta"
                    tone="ink"
                    style={{ width: 130, paddingHorizontal: 10, paddingVertical: space.sm, fontWeight: "600" }}
                  >
                    {h}
                  </Type>
                ))}
              </View>
            )}
            {block.rows.map((row, ri) => (
              <View key={ri} style={{ flexDirection: "row", borderTopWidth: 1, borderTopColor: c.rule }}>
                {row.map((cell, ci) => (
                  <Type
                    key={ci}
                    variant="meta"
                    tone="inkSoft"
                    style={{ width: 130, paddingHorizontal: 10, paddingVertical: space.sm }}
                  >
                    {cell}
                  </Type>
                ))}
              </View>
            ))}
          </View>
        </ScrollView>
      );
    }
    case "prosCons": {
      const pros = clean(block.pros);
      const cons = clean(block.cons);
      if (pros.length === 0 && cons.length === 0) return null;
      return (
        <View style={{ borderWidth: 1, borderColor: c.rule, borderRadius: 10, padding: 14 }}>
          {pros.length > 0 && (
            <View>
              <Type variant="label" style={{ color: PRO_GREEN, marginBottom: space.xs }}>
                장점
              </Type>
              {pros.map((p, i) => (
                <View key={i} style={{ flexDirection: "row", gap: space.md }}>
                  <Type variant="body" style={{ color: PRO_GREEN, minWidth: 14 }}>
                    +
                  </Type>
                  <Type variant="body" tone="inkSoft" style={{ flex: 1 }}>
                    {p}
                  </Type>
                </View>
              ))}
            </View>
          )}
          {cons.length > 0 && (
            <View style={pros.length > 0 ? { marginTop: space.md } : undefined}>
              <Type variant="label" tone="accent" style={{ marginBottom: space.xs }}>
                단점
              </Type>
              {cons.map((con, i) => (
                <View key={i} style={{ flexDirection: "row", gap: space.md }}>
                  <Type variant="body" tone="accent" style={{ minWidth: 14 }}>
                    −
                  </Type>
                  <Type variant="body" tone="inkSoft" style={{ flex: 1 }}>
                    {con}
                  </Type>
                </View>
              ))}
            </View>
          )}
        </View>
      );
    }
    case "timeline": {
      if (block.events.length === 0) return null;
      return (
        <View style={{ borderLeftWidth: 2, borderLeftColor: c.rule, paddingLeft: 14, gap: 10 }}>
          {block.events.map((e, i) => {
            const target = timelineEventTarget(e, currentId);
            const date = !!e.date && (
              <Type variant="caption" tone="inkMuted">
                {e.date}
              </Type>
            );
            if (target === null) {
              return (
                <View key={i} style={{ gap: 2 }}>
                  {date}
                  <Type variant="body" tone="inkSoft">
                    {e.text}
                  </Type>
                </View>
              );
            }
            // 우리 기사면 앱 안에서 이동(›), 원문이면 브라우저로(↗).
            return (
              <Pressable
                key={i}
                onPress={() =>
                  target.kind === "article" ? router.push(`/article/${target.id}`) : openUrl(target.url)
                }
                accessibilityRole="link"
                accessibilityHint={target.kind === "article" ? "관련 기사로 이동" : "원문 열기"}
                hitSlop={4}
                style={{ gap: 2, cursor: "pointer" }}
              >
                {date}
                <Type variant="body" tone="accent">
                  {`${e.text} ${target.kind === "article" ? "›" : "↗"}`}
                </Type>
              </Pressable>
            );
          })}
        </View>
      );
    }
    case "image":
      return (
        <View style={{ gap: space.xs }}>
          <Image
            source={{ uri: block.url }}
            style={{ width: "100%", aspectRatio: 1.6, borderRadius: 10, backgroundColor: c.rule }}
            resizeMode="cover"
            accessibilityLabel={block.alt ?? undefined}
          />
          {(!!block.caption || !!block.credit) && (
            <Type variant="caption" tone="inkMuted">
              {`${block.caption ?? ""}${block.credit ? `${block.caption ? "  ·  " : ""}${block.credit}` : ""}`}
            </Type>
          )}
        </View>
      );
    default:
      return null;
  }
}

/** 자유 본문 블록 렌더러 — 기사마다 다른 구성을 그린다. */
export function ArticleBlocks({ blocks, currentId }: Props): ReactElement | null {
  if (blocks.length === 0) return null;
  return (
    <View style={{ marginTop: 14, gap: space.lg }}>
      {blocks.map((b, i) => (
        <BlockView key={i} block={b} currentId={currentId} />
      ))}
    </View>
  );
}
