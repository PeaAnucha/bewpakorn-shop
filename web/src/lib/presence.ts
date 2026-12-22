const ONLINE_WINDOW_MS = 90_000;

/**
 * บัญชีที่ถือว่าออนไลน์ (ส่งสัญญาณภายใน 90 วินาที)
 * lastSeenAt เป็นเวลาของเซิร์ฟเวอร์ ถ้านาฬิกาเครื่องนี้ช้ากว่าเซิร์ฟเวอร์ ให้ยึดสัญญาณล่าสุดเป็นเวลาปัจจุบันแทน
 * (เดิมคนที่เพิ่งส่งสัญญาณมีอายุติดลบ จึงถูกแสดงเป็นออฟไลน์)
 */
export function onlineUserIds(rows: { userId: string; lastSeenAt: string }[], clientNow = Date.now()): Set<string> {
  const seen = rows.map((row) => ({ userId: row.userId, at: Date.parse(row.lastSeenAt) })).filter((row) => Number.isFinite(row.at));
  const now = seen.reduce((latest, row) => Math.max(latest, row.at), clientNow);
  return new Set(seen.filter((row) => now - row.at <= ONLINE_WINDOW_MS).map((row) => row.userId));
}
