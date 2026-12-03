import { useEffect, useMemo, useRef, useState, type ReactElement } from "react";
import {
  View,
  Pressable,
  ScrollView,
  KeyboardAvoidingView,
  Keyboard,
  LayoutAnimation,
  Platform,
  useWindowDimensions,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useColors, radius, space, sizing } from "@/lib/theme";
import type { ToolCategory, ToolCatalogEntry } from "@/types/news.types";
import { filterCatalog, selectedEntries } from "@/lib/toolSearch";
import { useToolsStore } from "@/store/toolsStore";
import { useToolCatalog } from "@/hooks/useDailyIssue";
import { useBackOr } from "@/hooks/useBackOr";
import { Column } from "@/ui/Screen";
import { Type } from "@/ui/Type";
import { Button } from "@/ui/Button";
import { TextField } from "@/ui/TextField";
import { LoadingView, ErrorView } from "@/components/StateViews";

const CATEGORY_LABEL: Record<ToolCategory, string> = { model: "모델", coding: "코딩 도구" };
const CATEGORIES: ToolCategory[] = ["model", "coding"];
/** 하단 선택 줄 높이 — 결과 영역을 최대한 남기려고 한 줄로 고정한다. */
const TRAY_HEIGHT = 32;

function sameSet(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false;
  const s = new Set(a);
  return b.every((k) => s.has(k));
}

/** 키보드가 떠 있는지. iOS 는 will*, 그 외는 did* 이벤트로 추적한다(웹은 이벤트가 없어 항상 false). */
function useKeyboardShown(): boolean {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const ios = Platform.OS === "ios";
    const show = Keyboard.addListener(ios ? "keyboardWillShow" : "keyboardDidShow", () => setShown(true));
    const hide = Keyboard.addListener(ios ? "keyboardWillHide" : "keyboardDidHide", () => setShown(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return shown;
}

type ChipProps = { label: string; on: boolean; onPress: () => void };

/** 도구 칩 — 선택 = 잉크 채움 + 반전 글자, 미선택 = surface + rule 테두리. */
function ToolChip({ label, on, onPress }: ChipProps): ReactElement {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      accessibilityLabel={label}
      style={{
        paddingHorizontal: space.md,
        paddingVertical: 7,
        borderRadius: radius.pill,
        borderWidth: 1,
        backgroundColor: on ? c.accent : c.surface,
        borderColor: on ? c.accent : c.rule,
        cursor: "pointer",
      }}
    >
      <Type variant="meta" tone={on ? "paper" : "inkSoft"}>{label}</Type>
    </Pressable>
  );
}

/**
 * 하단 선택 줄의 작은 칩 — 결과 칩(높이 34)과 구분되게 높이 28 + 끝에 ×.
 * 누르면 선택 해제.
 */
function TrayChip({ label, onPress }: { label: string; onPress: () => void }): ReactElement {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${label} 선택 해제`}
      hitSlop={{ top: 8, bottom: 8 }}
      style={{
        height: 28,
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        paddingLeft: 10,
        paddingRight: 8,
        borderRadius: radius.pill,
        backgroundColor: c.accent,
        cursor: "pointer",
      }}
    >
      <Type variant="meta" tone="paper" style={{ lineHeight: 16 }}>{label}</Type>
      <View style={{ width: 8, height: 8, alignItems: "center", justifyContent: "center" }}>
        <View style={{ position: "absolute", width: 8, height: 1.5, borderRadius: 1, backgroundColor: c.paper, opacity: 0.7, transform: [{ rotate: "45deg" }] }} />
        <View style={{ position: "absolute", width: 8, height: 1.5, borderRadius: 1, backgroundColor: c.paper, opacity: 0.7, transform: [{ rotate: "-45deg" }] }} />
      </View>
    </Pressable>
  );
}

/** 꺾쇠 화살표(8px). up = 펼치기, down = 접기. */
function Chevron({ dir, color }: { dir: "up" | "down"; color: string }): ReactElement {
  return (
    <View style={{ width: 10, height: 10, alignItems: "center", justifyContent: "center" }}>
      <View
        style={{
          width: 7,
          height: 7,
          borderTopWidth: 1.5,
          borderLeftWidth: 1.5,
          borderColor: color,
          marginTop: dir === "up" ? 4 : -4,
          transform: [{ rotate: dir === "up" ? "45deg" : "225deg" }],
        }}
      />
    </View>
  );
}

/** 섹션 제목 + 개수(예: "모델 23"). */
function SectionLabel({ label, count }: { label: string; count: string }): ReactElement {
  return (
    <View style={{ flexDirection: "row", alignItems: "baseline", gap: 6 }}>
      <Type variant="label" tone="inkMuted">{label}</Type>
      <Type variant="label" tone="accentDim">{count}</Type>
    </View>
  );
}

type FormProps = { initial: readonly string[]; catalog: readonly ToolCatalogEntry[] };

/** 선택 폼 — 하이드레이션 완료 후에만 마운트되므로 initial 로 1회 초기화된다. */
function ToolsSettingsForm({ initial, catalog }: FormProps): ReactElement {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const backOr = useBackOr();
  const keyboardShown = useKeyboardShown();
  const setSelected = useToolsStore((s) => s.setSelected);
  const [draft, setDraft] = useState<string[]>([...initial]);
  const [query, setQuery] = useState("");
  const [headerHeight, setHeaderHeight] = useState(0);
  const [viewportHeight, setViewportHeight] = useState(0);
  const [stuck, setStuck] = useState(false);
  // 검색칸에 포커스하면 헤더를 스크롤로 밀어 올려 검색칸을 상단에 붙인다(키보드가 떠도 결과가 보이게).
  const [pinSearch, setPinSearch] = useState(false);
  const scrollRef = useRef<ScrollView>(null);
  const stickAt = headerHeight + space.xxl; // 헤더 앞 contentContainer paddingTop(space.xxl) 포함

  const toggle = (key: string): void =>
    setDraft((d) => (d.includes(key) ? d.filter((k) => k !== key) : [...d, key]));

  const dirty = !sameSet(draft, initial);
  const picked = useMemo(() => selectedEntries(catalog, draft), [catalog, draft]);
  const results = useMemo(() => filterCatalog(catalog, query), [catalog, query]);
  const sections = CATEGORIES.map((cat) => ({ cat, items: results.filter((t) => t.category === cat) })).filter(
    (s) => s.items.length > 0,
  );
  const searching = query.trim() !== "";
  const noResults = searching && results.length === 0;

  // 하단 선택 시트: 접힘 = 가로 1줄, 펼침 = 위로 늘어나 전체를 줄바꿈으로 보여 준다.
  const { height: windowHeight } = useWindowDimensions();
  const [sheetWanted, setSheetWanted] = useState(false);
  // 다 해제하면 펼칠 게 없으니 접힌 것으로 본다.
  const sheetOpen = sheetWanted && picked.length > 0;
  const setSheet = (open: boolean): void => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    if (open) Keyboard.dismiss(); // 펼칠 땐 키보드를 내려 시트가 쓸 공간을 확보한다
    setSheetWanted(open);
  };

  // 새로 고르면 선택 줄 끝(방금 고른 칩)이 보이게 스크롤한다. 해제할 땐 움직이지 않는다.
  const trayRef = useRef<ScrollView>(null);
  // 선택 줄이 넘치는지(칩 전체 폭 > 보이는 폭). 다 보이면 펼칠 필요가 없어 펼치기 버튼을 끈다.
  // 화살표는 숨길 때도 자리를 차지해 줄 폭이 바뀌지 않으므로 판정이 오가며 흔들리지 않는다.
  const [trayViewW, setTrayViewW] = useState(0);
  const [trayContentW, setTrayContentW] = useState(0);
  const trayOverflows = trayViewW > 0 && trayContentW > trayViewW + 1;
  const canToggle = sheetOpen || trayOverflows;
  const prevPickedCount = useRef(picked.length);
  useEffect(() => {
    if (picked.length > prevPickedCount.current) trayRef.current?.scrollToEnd({ animated: true });
    prevPickedCount.current = picked.length;
  }, [picked.length]);

  const save = (): void => {
    setSelected(draft);
    backOr("/tools");
  };

  const onHeaderLayout = (e: LayoutChangeEvent): void => setHeaderHeight(e.nativeEvent.layout.height);
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>): void => {
    const next = headerHeight > 0 && e.nativeEvent.contentOffset.y >= stickAt - 1;
    if (next !== stuck) setStuck(next);
  };

  const onSearchFocus = (): void => {
    setPinSearch(true);
    // minHeight 가 반영된 다음 프레임에 스크롤해야 결과가 짧아도 끝까지 올라간다.
    requestAnimationFrame(() => scrollRef.current?.scrollTo({ y: stickAt, animated: true }));
  };
  const onSearchCancel = (): void => {
    setQuery("");
    setPinSearch(false);
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      style={{ flex: 1, backgroundColor: c.paper, paddingTop: insets.top }}
    >
      <View style={{ flex: 1 }}>
      <ScrollView
        ref={scrollRef}
        style={{ flex: 1 }}
        onLayout={(e) => setViewportHeight(e.nativeEvent.layout.height)}
        contentContainerStyle={{
          paddingTop: space.xxl,
          paddingBottom: space.xl,
          // 검색 고정 중엔 결과가 짧아도 헤더를 화면 밖으로 밀 수 있게 최소 높이를 확보한다.
          minHeight: pinSearch && viewportHeight > 0 ? viewportHeight + stickAt : undefined,
        }}
        stickyHeaderIndices={[1]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        onScroll={onScroll}
        scrollEventThrottle={16}
      >
        {/* 0: 헤더 — 스크롤하면 위로 사라진다 */}
        <View onLayout={onHeaderLayout}>
          <Column>
            <Type variant="meta" tone="accentDim" style={{ cursor: "pointer" }} onPress={() => backOr("/settings")}>
              {"‹ 설정"}
            </Type>
            <View style={{ marginTop: space.lg, borderBottomWidth: 2, borderBottomColor: c.accent, paddingBottom: space.lg }}>
              <Type variant="label" tone="accentDim">개인화</Type>
              <Type variant="display" style={{ marginTop: space.sm }}>자주 쓰는 도구·에이전트</Type>
              <Type variant="meta" tone="inkMuted" style={{ marginTop: space.sm }}>
                쓰는 걸 고르면 매일 최신 업데이트를 모아줘요. 저장을 눌러야 반영돼요.
              </Type>
            </View>
          </Column>
        </View>

        {/* 1: 검색칸 — 상단에 붙는다. 붙었을 때만 아래 헤어라인 */}
        <View
          style={{
            backgroundColor: c.paper,
            paddingTop: space.xl,
            paddingBottom: space.md,
            borderBottomWidth: sizing.hairline,
            borderBottomColor: stuck ? c.rule : "transparent",
          }}
        >
          <Column>
            <TextField
              value={query}
              onChangeText={setQuery}
              placeholder="도구 이름이나 회사로 찾기"
              accessibilityLabel="도구 검색"
              leading="search"
              clearable
              onCancel={onSearchCancel}
              onFocus={onSearchFocus}
              returnKeyType="search"
            />
          </Column>
        </View>

        {/* 2: 결과 — 선택한 도구는 하단 바로 옮겨 이 영역을 결과에만 쓴다 */}
        <Column>
          {searching && !noResults ? (
            <Type variant="meta" tone="inkMuted" style={{ marginTop: space.sm }} accessibilityLiveRegion="polite">
              {`검색 결과 ${results.length}개`}
            </Type>
          ) : null}

          {sections.map(({ cat, items }, i) => (
            <View key={cat} style={{ marginTop: i === 0 ? (searching ? space.lg : space.sm) : space.xl }}>
              <SectionLabel label={CATEGORY_LABEL[cat]} count={String(items.length)} />
              <View style={{ marginTop: space.md, flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
                {items.map((t) => (
                  <ToolChip key={t.key} label={t.name} on={draft.includes(t.key)} onPress={() => toggle(t.key)} />
                ))}
              </View>
            </View>
          ))}

          {noResults ? (
            <View style={{ marginTop: space.xxl, alignItems: "flex-start" }}>
              <Type variant="h2">찾는 도구가 없어요</Type>
              <Type variant="meta" tone="inkMuted" style={{ marginTop: space.sm, lineHeight: 20 }}>
                {"이름, 회사, 버전 표기로도 찾을 수 있어요.\n새 도구는 뉴스에 나오면 자동으로 추가돼요."}
              </Type>
              <View style={{ marginTop: space.lg }}>
                <Button label="검색어 지우기" kind="secondary" onPress={() => setQuery("")} />
              </View>
            </View>
          ) : null}
        </Column>
      </ScrollView>
      {/* 시트가 펼쳐지면 결과 영역을 살짝 어둡게 덮고, 누르면 접힌다 */}
      {sheetOpen ? (
        <Pressable
          onPress={() => setSheet(false)}
          accessibilityRole="button"
          accessibilityLabel="선택한 도구 접기"
          // top: 상태바 영역(부모의 paddingTop = insets.top)까지 덮는다
          style={{ position: "absolute", top: -insets.top, right: 0, bottom: 0, left: 0, backgroundColor: c.ink, opacity: 0.12 }}
        />
      ) : null}
      </View>

      {/* 하단 시트 — 선택 줄 + 저장. surface 배경으로 결과 영역과 구분. 키보드가 뜨면 키보드 바로 위.
          접힘 = 칩 가로 1줄 + 우측 "선택 N ⌃", 펼침 = 위로 늘어나 전체 칩을 줄바꿈으로 보여 줌 */}
      <View
        style={{
          backgroundColor: c.surface,
          borderTopWidth: sizing.hairline,
          borderTopColor: c.rule,
          borderTopLeftRadius: sheetOpen ? radius.lg : 0,
          borderTopRightRadius: sheetOpen ? radius.lg : 0,
          paddingTop: space.sm,
          paddingBottom: keyboardShown ? space.sm : insets.bottom + space.sm,
        }}
      >
        <Column>
          {sheetOpen ? (
            <View style={{ alignSelf: "center", width: 36, height: 4, borderRadius: 2, backgroundColor: c.rule, marginBottom: space.sm }} />
          ) : null}
          <View style={{ height: TRAY_HEIGHT, flexDirection: "row", alignItems: "center", gap: space.sm }}>
            {picked.length === 0 ? (
              <Type variant="meta" tone="inkMuted" style={{ flex: 1 }}>아직 고른 도구가 없어요</Type>
            ) : sheetOpen ? (
              <Type variant="label" tone="ink" style={{ flex: 1 }}>{`선택한 도구 ${picked.length}개`}</Type>
            ) : (
              <ScrollView
                ref={trayRef}
                horizontal
                showsHorizontalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                accessibilityLabel="선택한 도구"
                onLayout={(e) => setTrayViewW(e.nativeEvent.layout.width)}
                onContentSizeChange={(w) => setTrayContentW(w)}
                // 왼쪽은 컬럼 여백까지 넓혀 칩이 화면 가장자리에서 잘리게 한다. 쉴 때 첫 칩은 저장 버튼과 같은 선.
                style={{ flex: 1, marginLeft: -space.xl }}
                contentContainerStyle={{ alignItems: "center", gap: 6, paddingLeft: space.xl }}
              >
                {picked.map((t) => (
                  <TrayChip key={t.key} label={t.name} onPress={() => toggle(t.key)} />
                ))}
              </ScrollView>
            )}
            {picked.length > 0 ? (
              <Pressable
                onPress={() => setSheet(!sheetOpen)}
                disabled={!canToggle}
                accessibilityRole={canToggle ? "button" : "text"}
                accessibilityState={canToggle ? { expanded: sheetOpen } : undefined}
                accessibilityLabel={
                  sheetOpen ? "선택한 도구 접기" : canToggle ? `선택한 도구 ${picked.length}개 펼치기` : `선택한 도구 ${picked.length}개`
                }
                hitSlop={{ top: 6, bottom: 6 }}
                style={{
                  height: TRAY_HEIGHT,
                  minWidth: sizing.touch,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 6,
                  paddingLeft: space.sm,
                  borderLeftWidth: sheetOpen ? 0 : sizing.hairline,
                  borderLeftColor: c.rule,
                  cursor: canToggle ? "pointer" : "auto",
                }}
              >
                {sheetOpen ? (
                  <Type variant="label" tone="accentDim">접기</Type>
                ) : (
                  <View style={{ flexDirection: "row", alignItems: "baseline", gap: 4 }}>
                    <Type variant="label" tone="inkMuted">선택</Type>
                    <Type variant="label" tone="ink">{String(picked.length)}</Type>
                  </View>
                )}
                <View style={{ opacity: canToggle ? 1 : 0 }}>
                  <Chevron dir={sheetOpen ? "down" : "up"} color={c.ink} />
                </View>
              </Pressable>
            ) : null}
          </View>
          {sheetOpen ? (
            <ScrollView
              style={{ maxHeight: windowHeight * 0.45, marginTop: space.sm }}
              contentContainerStyle={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}
              accessibilityLabel="선택한 도구 전체"
            >
              {picked.map((t) => (
                <TrayChip key={t.key} label={t.name} onPress={() => toggle(t.key)} />
              ))}
            </ScrollView>
          ) : null}
          <View style={{ marginTop: space.md }}>
            <Button label={dirty ? "저장" : "저장됨"} kind="primary" onPress={save} disabled={!dirty} />
          </View>
        </Column>
      </View>
    </KeyboardAvoidingView>
  );
}

/** 자주 쓰는 도구·에이전트 선택 — 로컬 드래프트, 저장 버튼으로 커밋. */
export function ToolsSettingsScreen(): ReactElement {
  const selected = useToolsStore((s) => s.selected);
  const hasHydrated = useToolsStore((s) => s.hasHydrated);
  const catalogQuery = useToolCatalog();

  if (!hasHydrated || catalogQuery.isPending) return <LoadingView />;
  if (catalogQuery.error) {
    return <ErrorView message={catalogQuery.error.message} onRetry={() => void catalogQuery.refetch()} />;
  }
  return <ToolsSettingsForm initial={selected} catalog={catalogQuery.data ?? []} />;
}
