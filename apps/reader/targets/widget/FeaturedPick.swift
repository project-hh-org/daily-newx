import Foundation

/// Share of picks that land on the headline (position 0) in random mode.
/// The remaining share is split evenly across the other items.
let headlineWeight = 0.5

/// Rotation interval (minutes) for random mode entries on the home screen.
let randomRotateMinutes = 15

/// Rotation interval (minutes) for random mode entries on the lock screen.
/// WidgetKit gives no "screen viewed" signal, so per-minute entries are the
/// closest approximation of "changes every time I look".
let accessoryRotateMinutes = 1

/// Maps a uniform roll in [0, 1) to an item index.
/// - count <= 1  -> 0
/// - roll < headlineWeight -> 0 (headline)
/// - otherwise -> 1...(count-1), evenly.
func pickFeaturedIndex(count: Int, roll: Double) -> Int {
  guard count > 1 else { return 0 }
  if roll < headlineWeight { return 0 }
  let rest = (roll - headlineWeight) / (1 - headlineWeight)
  return 1 + min(count - 2, max(0, Int(rest * Double(count - 1))))
}
