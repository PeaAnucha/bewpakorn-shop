import { fmtNum } from '../lib/format';
import { isUnusualCount, type CountChange } from '../lib/stockCount';
import { Modal } from './ui';

export type SummaryRow = CountChange & { place: string };

function Stat({ label, value, note, tone }: { label: string; value: string; note?: string; tone: string }) {
  return (
    <div className="rounded-lg bg-s2 px-3 py-2 text-center">
      <div className={`font-head text-xl font-extrabold tabular-nums ${tone}`}>{value}</div>
      <div className="text-xs text-mute">{label}</div>
      {note && <div className="text-xs tabular-nums text-faint">{note}</div>}
    </div>
  );
}

/** สรุปรอบนับ: ยอดไหนเพิ่มหรือลดเท่าไรเทียบกับก่อนนับ เรียงจากที่ต่างมากสุด */
export default function StockCountSummary({ rows, counted, skipped, pending, untracked, onClose }: {
  rows: SummaryRow[]; counted: number; skipped: number; pending: number; untracked: number; onClose: () => void;
}) {
  const diff = (r: CountChange) => r.to - r.from;
  const sorted = [...rows].sort((a, b) => Math.abs(diff(b)) - Math.abs(diff(a)) || a.name.localeCompare(b.name, 'th'));
  const up = rows.filter((r) => diff(r) > 0), down = rows.filter((r) => diff(r) < 0);
  const sum = (list: CountChange[]) => fmtNum(list.reduce((n, r) => n + diff(r), 0));
  return (
    <Modal wide title="📊 สรุปรอบนับ" onClose={onClose} footer={<button type="button" className="btn btn-p" onClick={onClose}>ปิด</button>}>
      <p className="mb-3 text-sm text-mute">
        นับแล้ว <b className="text-green">{fmtNum(counted)}</b> · ข้าม <b className="text-warn">{fmtNum(skipped)}</b> · ค้าง <b className="text-white">{fmtNum(pending)}</b>
      </p>
      <div className="mb-4 grid grid-cols-2 gap-2">
        <Stat label="ยอดเพิ่ม" value={`${fmtNum(up.length)} รายการ`} note={up.length ? `+${sum(up)} ชิ้น` : undefined} tone="text-green" />
        <Stat label="ยอดลด" value={`${fmtNum(down.length)} รายการ`} note={down.length ? `${sum(down)} ชิ้น` : undefined} tone="text-danger" />
      </div>
      {sorted.length ? (
        <ul className="m-0 max-h-[50vh] list-none divide-y divide-line/60 overflow-y-auto rounded-lg border border-line p-0">
          {sorted.map((r) => (
            <li key={r.key} className="flex items-center gap-3 px-3 py-2 text-sm">
              <div className="min-w-0 flex-1">
                <div className="break-words font-semibold text-white">{r.name}{isUnusualCount(r.from, r.to) && <span className="ml-1.5 text-xs text-warn">⚠️ ต่างมาก</span>}</div>
                <div className="truncate text-xs text-mute">{r.place}</div>
              </div>
              <div className="shrink-0 text-right tabular-nums">
                <div className={`font-head font-bold ${diff(r) > 0 ? 'text-green' : 'text-danger'}`}>{diff(r) > 0 ? '+' : ''}{fmtNum(diff(r))}</div>
                <div className="text-xs text-mute">{fmtNum(r.from)} → {fmtNum(r.to)}</div>
              </div>
            </li>
          ))}
        </ul>
      ) : <p className="rounded-lg bg-s2/50 p-3 text-sm text-mute">ยังไม่มียอดที่เปลี่ยนจากเดิมในรอบนี้</p>}
      {untracked > 0 && <p className="mb-0 mt-3 text-xs text-mute">อีก {fmtNum(untracked)} รายการนับจากเครื่องอื่นหรือก่อนมีหน้าสรุปนี้ จึงไม่รวมในยอดเพิ่ม/ลด ดูได้ที่ประวัติสต็อก (ย้อนหลัง 3 วัน)</p>}
    </Modal>
  );
}
