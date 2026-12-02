import { useRef, useState, type ReactElement } from "react";
import { Pressable, TextInput, View, type TextInputProps } from "react-native";
import { useColors, fonts, radius, space, sizing } from "@/lib/theme";
import { Type } from "./Type";

type Props = {
  value: string;
  onChangeText: (value: string) => void;
  accessibilityLabel: string;
  placeholder?: string;
  /** 앞쪽 아이콘. "search" = 돋보기. */
  leading?: "search";
  /** 값이 있을 때 지우기(×) 버튼을 보인다. */
  clearable?: boolean;
  /** 주면 포커스 중이거나 값이 있을 때 오른쪽에 취소 버튼이 붙는다. 누르면 포커스를 풀고 이 콜백을 부른다. */
  onCancel?: () => void;
  cancelLabel?: string;
  /** 포커스를 받았을 때(예: 부모가 입력칸이 보이도록 스크롤). */
  onFocus?: () => void;
  disabled?: boolean;
  returnKeyType?: TextInputProps["returnKeyType"];
};

const HEIGHT = sizing.control; // 44
const HIT = sizing.touch; // 44 — 지우기·취소 터치 영역

/** 돋보기 16px — 원(지름 11, 선 1.5) + 손잡이. SVG 의존성 없이 View 로 그린다. */
function SearchIcon({ color }: { color: string }): ReactElement {
  return (
    <View style={{ width: sizing.iconSm, height: sizing.iconSm }} accessibilityElementsHidden importantForAccessibility="no">
      <View style={{ position: "absolute", left: 1, top: 1, width: 11, height: 11, borderRadius: 6, borderWidth: 1.5, borderColor: color }} />
      <View
        style={{
          position: "absolute",
          left: 11,
          top: 9.5,
          width: 1.5,
          height: 5.5,
          borderRadius: 1,
          backgroundColor: color,
          transform: [{ rotate: "-45deg" }],
        }}
      />
    </View>
  );
}

/**
 * 텍스트 입력 프리미티브. 높이 44 · 모서리 8 · 테두리 1.
 * 기본 = surface 배경 + rule 테두리, 포커스 = paper 배경 + accent 테두리, 비활성 = opacity 0.4.
 * 글자 16px: 웹 iOS Safari 는 16 미만이면 포커스 때 화면을 확대한다.
 */
export function TextField({
  value,
  onChangeText,
  accessibilityLabel,
  placeholder,
  leading,
  clearable = false,
  onCancel,
  cancelLabel = "취소",
  onFocus,
  disabled = false,
  returnKeyType,
}: Props): ReactElement {
  const c = useColors();
  const inputRef = useRef<TextInput>(null);
  const [focused, setFocused] = useState(false);
  const showClear = clearable && value.length > 0 && !disabled;
  // 포커스 중이거나 값이 남아 있으면 보인다. 웹은 버튼을 누르는 순간(mousedown) 입력칸이 blur 되므로
  // 포커스만 기준으로 하면 click 전에 버튼이 사라져 취소가 동작하지 않는다.
  const showCancel = onCancel !== undefined && !disabled && (focused || value.length > 0);

  const cancel = (): void => {
    inputRef.current?.blur();
    onCancel?.();
  };

  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: space.xs, opacity: disabled ? 0.4 : 1 }}>
      <View
        style={{
          flex: 1,
          minWidth: 0,
          height: HEIGHT,
          flexDirection: "row",
          alignItems: "center",
          gap: space.sm,
          paddingLeft: space.md,
          paddingRight: showClear ? 0 : space.md,
          borderRadius: radius.md,
          borderWidth: sizing.hairline,
          borderColor: focused ? c.accent : c.rule,
          backgroundColor: focused ? c.paper : c.surface,
        }}
      >
        {leading === "search" ? <SearchIcon color={focused ? c.ink : c.inkMuted} /> : null}
        <TextInput
          ref={inputRef}
          value={value}
          onChangeText={onChangeText}
          onFocus={() => {
            setFocused(true);
            onFocus?.();
          }}
          onBlur={() => setFocused(false)}
          editable={!disabled}
          placeholder={placeholder}
          placeholderTextColor={c.inkMuted}
          accessibilityLabel={accessibilityLabel}
          returnKeyType={returnKeyType}
          autoCapitalize="none"
          autoCorrect={false}
          selectionColor={c.accent}
          style={{
            flex: 1,
            minWidth: 0,
            height: HEIGHT - 2,
            paddingVertical: 0,
            fontFamily: fonts.sans,
            fontSize: 16,
            color: c.ink,
            backgroundColor: "transparent", // 웹: input 기본 흰 배경 제거(바깥 상자 색을 그대로 보이게)
            // 웹: 브라우저 기본 포커스 링 대신 바깥 테두리색으로 포커스를 표시.
            // Chromium 의 outline-style:auto 는 width 0 이어도 흰 링을 그린다. RN 타입은 "none" 을 막으므로 solid + 0 + 투명.
            outlineStyle: "solid",
            outlineWidth: 0,
            outlineColor: "transparent",
          }}
        />
        {showClear ? (
          <Pressable
            onPress={() => onChangeText("")}
            accessibilityRole="button"
            accessibilityLabel="입력 지우기"
            style={{ width: HIT, height: HEIGHT - 2, alignItems: "center", justifyContent: "center", cursor: "pointer" }}
          >
            <View style={{ width: 18, height: 18, borderRadius: 9, backgroundColor: c.inkMuted, alignItems: "center", justifyContent: "center" }}>
              <View style={{ position: "absolute", width: 8, height: 1.5, borderRadius: 1, backgroundColor: c.paper, transform: [{ rotate: "45deg" }] }} />
              <View style={{ position: "absolute", width: 8, height: 1.5, borderRadius: 1, backgroundColor: c.paper, transform: [{ rotate: "-45deg" }] }} />
            </View>
          </Pressable>
        ) : null}
      </View>
      {showCancel ? (
        <Pressable
          onPress={cancel}
          accessibilityRole="button"
          style={{ minWidth: HIT, height: HIT, paddingLeft: space.sm, paddingRight: space.xs, justifyContent: "center", cursor: "pointer" }}
        >
          <Type variant="body" tone="accentDim" style={{ lineHeight: 20 }}>
            {cancelLabel}
          </Type>
        </Pressable>
      ) : null}
    </View>
  );
}
