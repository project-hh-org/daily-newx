import WidgetKit
import SwiftUI
import UIKit
import AppIntents

// 위젯이 직접 호출하는 경량 엔드포인트 (앱과 데이터 공유 불필요).
private let apiURL = URL(string: "https://daily-newx.vercel.app/api/today")!
private let appURL = URL(string: "dailynewx://")!
private let cacheKey = "brief.cache.v1"
private let etagKey = "brief.etag.v1"

struct Brief: Codable {
  struct Item: Codable {
    let id: String?
    let title: String
    let source_name: String
  }
  let issue_date: String
  let issue_no: Int?
  let is_today: Bool
  let items: [Item]
}

/// 갤러리 미리보기·플레이스홀더용 샘플(네트워크 대기 없음).
private let sampleBrief = Brief(
  issue_date: "2026-07-09",
  issue_no: 24,
  is_today: true,
  items: [
    .init(id: "sample-1", title: "오늘의 핵심을 3줄로 요약", source_name: "브리핑 LLM"),
    .init(id: "sample-2", title: "모든 기사에 원문 출처 표기", source_name: "브리핑 LLM"),
    .init(id: "sample-3", title: "광고 없이, 핵심만", source_name: "브리핑 LLM"),
  ]
)

enum BriefState {
  case fresh(Brief)      // 방금 받아옴
  case cached(Brief)     // 네트워크 실패 → 마지막 성공분
  case empty             // 캐시도 없음
}

// MARK: - 위젯 설정 (편집 화면)

/// 1건만 보이는 위젯(홈 small · 잠금화면 사각형/인라인)에 어떤 기사를 띄울지.
enum FeaturedMode: String, AppEnum {
  case headline
  case random

  static let typeDisplayRepresentation: TypeDisplayRepresentation = "표시"
  static let caseDisplayRepresentations: [FeaturedMode: DisplayRepresentation] = [
    .headline: "헤드라인",
    .random: "랜덤 (헤드라인 위주)",
  ]
}

struct BriefConfigIntent: WidgetConfigurationIntent {
  static let title: LocalizedStringResource = "브리핑 LLM"
  static let description = IntentDescription("1건만 보이는 위젯에 헤드라인을 고정할지, 오늘 기사 중 랜덤으로 보여줄지 고릅니다.")

  @Parameter(title: "표시", default: .headline)
  var mode: FeaturedMode
}

struct BriefEntry: TimelineEntry {
  let date: Date
  let state: BriefState
  /// 1건짜리 위젯이 보여줄 기사 인덱스(items 기준). 헤드라인 모드는 항상 0.
  var featuredIndex: Int = 0
}

extension Brief {
  /// 범위를 벗어난 인덱스(캐시가 바뀐 경우 등)는 헤드라인으로 되돌린다.
  func featured(_ index: Int) -> (offset: Int, element: Item)? {
    guard !items.isEmpty else { return nil }
    let i = items.indices.contains(index) ? index : 0
    return (i, items[i])
  }
}

private extension BriefState {
  var brief: Brief? {
    switch self {
    case .fresh(let b), .cached(let b): return b
    case .empty: return nil
    }
  }
}

private func saveCache(_ brief: Brief) {
  guard let data = try? JSONEncoder().encode(brief) else { return }
  UserDefaults.standard.set(data, forKey: cacheKey)
}

private func loadCache() -> Brief? {
  guard let data = UserDefaults.standard.data(forKey: cacheKey) else { return nil }
  return try? JSONDecoder().decode(Brief.self, from: data)
}

/// 서버가 준 ETag 저장/조회 — 다음 요청에 If-None-Match 로 실어 보내 "안 바뀌었으면 304" 를 받는다.
private func saveETag(_ etag: String) {
  UserDefaults.standard.set(etag, forKey: etagKey)
}

private func loadETag() -> String? {
  UserDefaults.standard.string(forKey: etagKey)
}

/// 아티클 상세로 이동하는 딥링크. id 가 없으면(구버전 캐시 등) nil → 탭 시 앱만 열림.
private func articleURL(_ id: String?) -> URL? {
  guard let id, !id.isEmpty else { return nil }
  let encoded = id.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) ?? id
  return URL(string: "dailynewx://article/\(encoded)")
}

private func isAccessoryFamily(_ family: WidgetFamily) -> Bool {
  switch family {
  case .accessoryCircular, .accessoryRectangular, .accessoryInline: return true
  default: return false
  }
}

struct Provider: AppIntentTimelineProvider {
  func placeholder(in context: Context) -> BriefEntry {
    BriefEntry(date: Date(), state: .fresh(sampleBrief))
  }

  func snapshot(for configuration: BriefConfigIntent, in context: Context) async -> BriefEntry {
    // 갤러리 미리보기는 즉시 그려야 하므로 샘플(또는 캐시)로 응답.
    if context.isPreview {
      return BriefEntry(date: Date(), state: .fresh(loadCache() ?? sampleBrief))
    }
    let state = await resolveAsync()
    return BriefEntry(
      date: Date(), state: state,
      featuredIndex: pick(configuration.mode, count: state.brief?.items.count ?? 0))
  }

  func timeline(for configuration: BriefConfigIntent, in context: Context) async -> Timeline<BriefEntry> {
    let state = await resolveAsync()
    let now = Date()
    // 성공하면 1시간 뒤, 실패하면 15분 뒤 재시도.
    let minutes: Int
    switch state {
    case .fresh: minutes = 60
    case .cached, .empty: minutes = 15
    }
    let next = Calendar.current.date(byAdding: .minute, value: minutes, to: now)
      ?? now.addingTimeInterval(TimeInterval(minutes * 60))

    let count = state.brief?.items.count ?? 0
    // 랜덤 모드: 다음 네트워크 갱신 전까지 쓸 엔트리를 미리 뽑아 둔다(추가 네트워크 없음).
    // 잠금화면은 1분, 홈 화면은 15분 간격. 연속으로 같은 기사가 나올 수 있다(가중치 유지 우선).
    let step = isAccessoryFamily(context.family) ? accessoryRotateMinutes : randomRotateMinutes
    let entries: [BriefEntry]
    if configuration.mode == .random, count > 1 {
      entries = stride(from: 0, to: minutes, by: step).map { offset in
        BriefEntry(
          date: now.addingTimeInterval(TimeInterval(offset * 60)), state: state,
          featuredIndex: pick(.random, count: count))
      }
    } else {
      entries = [BriefEntry(date: now, state: state)]
    }
    return Timeline(entries: entries, policy: .after(next))
  }

  private func pick(_ mode: FeaturedMode, count: Int) -> Int {
    switch mode {
    case .headline: return 0
    case .random: return pickFeaturedIndex(count: count, roll: Double.random(in: 0..<1))
    }
  }

  private func resolveAsync() async -> BriefState {
    await withCheckedContinuation { continuation in
      resolve { continuation.resume(returning: $0) }
    }
  }

  /// 네트워크(조건부 GET) → 304(안 바뀜) 면 캐시를 그대로 fresh 로 → 실패 시 캐시 → 그것도 없으면 empty.
  private func resolve(_ done: @escaping (BriefState) -> Void) {
    var req = URLRequest(url: apiURL)
    req.cachePolicy = .reloadIgnoringLocalCacheData
    req.timeoutInterval = 10
    // 저장해둔 ETag 를 실어 보내 서버 데이터가 그대로면 바디 없는 304 만 받는다(대역폭·파싱 절감).
    if let etag = loadETag() {
      req.setValue(etag, forHTTPHeaderField: "If-None-Match")
    }
    URLSession.shared.dataTask(with: req) { data, response, _ in
      let http = response as? HTTPURLResponse
      let status = http?.statusCode ?? 0

      // 304 — 서버가 "안 바뀜"을 확인해준 것. 로컬 캐시가 곧 최신이므로 fresh 로 취급.
      if status == 304 {
        if let cached = loadCache() {
          done(.fresh(cached))
        } else {
          done(.empty)
        }
        return
      }

      let ok = (200..<300).contains(status)
      if ok, let data, let brief = try? JSONDecoder().decode(Brief.self, from: data) {
        saveCache(brief)
        if let newETag = http?.value(forHTTPHeaderField: "Etag") {
          saveETag(newETag)
        }
        done(.fresh(brief))
        return
      }
      if let cached = loadCache() {
        done(.cached(cached))
        return
      }
      done(.empty)
    }.resume()
  }
}

// MARK: - 홈 화면 위젯 (small / medium / large)

struct HomeScreenBriefView: View {
  let family: WidgetFamily
  let entry: BriefEntry

  private var maxItems: Int {
    switch family {
    case .systemSmall: return 1
    case .systemMedium: return 2
    default: return 3
    }
  }

  private var brief: Brief? {
    switch entry.state {
    case .fresh(let b), .cached(let b): return b
    case .empty: return nil
    }
  }

  /// 우상단 상태 배지 — 오프라인(캐시) / 최신호 폴백.
  private var badge: String? {
    switch entry.state {
    case .cached: return "오프라인"
    case .fresh(let b): return b.is_today ? nil : "최신"
    case .empty: return nil
    }
  }

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      HStack(spacing: 6) {
        Text("$ today --llm")
          .font(.system(size: 10, weight: .semibold, design: .monospaced))
          .foregroundStyle(.secondary)
        Spacer(minLength: 0)
        if let badge {
          Text(badge)
            .font(.system(size: 9, weight: .semibold))
            .foregroundStyle(.secondary)
        }
      }

      if let brief, !brief.items.isEmpty {
        // small 은 1건 — 설정(헤드라인/랜덤)에 따라 고른 기사. 번호는 실제 순번을 보여준다.
        let items: [(offset: Int, element: Brief.Item)] = family == .systemSmall
          ? [brief.featured(entry.featuredIndex)].compactMap { $0 }
          : Array(brief.items.prefix(maxItems).enumerated()).map { ($0.offset, $0.element) }
        if family == .systemLarge {
          // 가장 큰 위젯: 리스트 영역을 아이템 수만큼 균등 분할해 남는 여백 없이 채운다.
          // 각 행을 Link 로 감싸 탭하면 해당 아티클 상세로 바로 이동.
          VStack(alignment: .leading, spacing: 0) {
            ForEach(items, id: \.offset) { index, item in
              itemRow(index: index, item: item, large: true)
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
            }
          }
        } else {
          VStack(alignment: .leading, spacing: 8) {
            ForEach(items, id: \.offset) { index, item in
              itemRow(index: index, item: item, large: false)
            }
          }
          Spacer(minLength: 0)
        }
      } else {
        VStack(alignment: .leading, spacing: 4) {
          Text("아직 받아온 브리핑이 없어요")
            .font(.system(size: 12, weight: .semibold))
          Text("연결되면 자동으로 채워집니다")
            .font(.system(size: 10))
            .foregroundStyle(.secondary)
        }
        Spacer(minLength: 0)
      }
    }
    .padding(12)
  }

  @ViewBuilder
  private func itemRow(index: Int, item: Brief.Item, large: Bool) -> some View {
    let row = HStack(alignment: .top, spacing: 6) {
      Text(String(format: "[%02d]", index + 1))
        .font(.system(size: 10, design: .monospaced))
        .foregroundStyle(.secondary)
      VStack(alignment: .leading, spacing: 2) {
        Text(item.title)
          .font(.system(size: large ? 15 : (family == .systemSmall ? 12 : 13), weight: .semibold))
          .lineLimit(large ? 3 : (family == .systemSmall ? 4 : 2))
          .truncationMode(.tail)
        if large {
          Text(item.source_name)
            .font(.system(size: 11))
            .foregroundStyle(.secondary)
            .lineLimit(1)
            .truncationMode(.tail)
        }
      }
    }

    // 가장 큰 위젯의 각 행만 개별 탭 타겟(iOS 17+ 다중 Link) → 아티클 상세.
    if large, let url = articleURL(item.id) {
      Link(destination: url) { row }
    } else {
      row
    }
  }
}

// MARK: - 잠금화면 / StandBy 위젯 (accessory)

struct AccessoryCircularBriefView: View {
  let entry: BriefEntry

  private var count: Int {
    switch entry.state {
    case .fresh(let b), .cached(let b): return b.items.count
    case .empty: return 0
    }
  }

  var body: some View {
    ZStack {
      AccessoryWidgetBackground()
      VStack(spacing: 1) {
        Text("LLM")
          .font(.system(size: 9, weight: .bold, design: .monospaced))
        Text("\(count)")
          .font(.system(size: 15, weight: .bold))
      }
    }
    .widgetAccentable()
  }
}

struct AccessoryRectangularBriefView: View {
  let entry: BriefEntry

  private var firstItem: Brief.Item? {
    entry.state.brief?.featured(entry.featuredIndex)?.element
  }

  var body: some View {
    // 라벨 한 줄을 없애고 헤드라인에 공간을 몰아준다 — 위젯 이름은 잠금화면이 아이콘으로 이미 보여준다.
    // lineLimit 을 늘려 사각형 위젯의 세로 공간을 최대한 텍스트로 채운다.
    let content = VStack(alignment: .leading, spacing: 3) {
      Text("$ today --llm")
        .font(.system(size: 9, weight: .semibold, design: .monospaced))
        .foregroundStyle(.secondary)
        .widgetAccentable()
      if let firstItem {
        Text(firstItem.title)
          .font(.system(size: 13, weight: .semibold))
          .lineLimit(3)
          .truncationMode(.tail)
      } else {
        Text("연결되면 자동으로 채워집니다")
          .font(.system(size: 13))
          .foregroundStyle(.secondary)
      }
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)

    if let url = articleURL(firstItem?.id) {
      Link(destination: url) { content }
    } else {
      content
    }
  }
}

struct AccessoryInlineBriefView: View {
  let entry: BriefEntry

  private var firstTitle: String? {
    entry.state.brief?.featured(entry.featuredIndex)?.element.title
  }

  var body: some View {
    if let firstTitle {
      Text("오늘의 LLM: \(firstTitle)")
    } else {
      Text("오늘의 LLM 소식")
    }
  }
}

// MARK: - 진입점

struct BriefWidgetView: View {
  @Environment(\.widgetFamily) private var family
  let entry: BriefEntry

  var body: some View {
    Group {
      switch family {
      case .accessoryCircular:
        AccessoryCircularBriefView(entry: entry)
      case .accessoryRectangular:
        AccessoryRectangularBriefView(entry: entry)
      case .accessoryInline:
        AccessoryInlineBriefView(entry: entry)
      default:
        HomeScreenBriefView(family: family, entry: entry)
      }
    }
    .widgetURL(appURL)
    .containerBackground(for: .widget) {
      if isAccessoryFamily(family) {
        Color.clear
      } else {
        Color(UIColor.systemBackground)
      }
    }
  }
}

@main
struct BriefWidget: Widget {
  private let kind = "BriefWidget"

  var body: some WidgetConfiguration {
    // 같은 kind 유지 → 이미 설치된 위젯은 기본값(헤드라인)으로 그대로 동작.
    AppIntentConfiguration(kind: kind, intent: BriefConfigIntent.self, provider: Provider()) { entry in
      BriefWidgetView(entry: entry)
    }
    .configurationDisplayName("브리핑 LLM")
    .description("오늘의 LLM 소식 헤드라인")
    .supportedFamilies([
      .systemSmall, .systemMedium, .systemLarge,
      .accessoryCircular, .accessoryRectangular, .accessoryInline,
    ])
  }
}
