import { useMemo, useState } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { addShopIds, applyCatalogToShopId, deleteShopIds, errMsg, saveShopId, useCatalog, useMaps, useRefreshData, useShopIdsOrdered, type ShopIdInput } from '../lib/data';
import type { MapRow, ShopIdRow } from '../lib/types';
import ShopIdSortList from '../components/ShopIdSortList';
import { Chip, Empty, ErrorBox, Field, MapChips, Modal, Spinner, useConfirm, useToast } from '../components/ui';

function ShopIdForm({ row, maps, defaultMap, onClose }: { row: ShopIdRow | null; maps: MapRow[]; defaultMap: string; onClose: () => void }) {
  const toast = useToast();
  const refresh = useRefreshData();
  const [shopId, setShopId] = useState(row?.shopId ?? '');
  const [password, setPassword] = useState(row?.password ?? '');
  const [mapId, setMapId] = useState(row?.mapId ?? (defaultMap !== 'all' ? defaultMap : ''));
  const [note, setNote] = useState(row?.note ?? '');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (!shopId.trim()) { toast('กรุณากรอก Shop ID', 'error'); return; }
    setBusy(true);
    try {
      await saveShopId(row?.id ?? null, { shopId, password, mapId, note });
      await refresh('shopIds');
      toast('บันทึกสำเร็จ ✅');
      onClose();
    } catch (e) { toast(errMsg(e).includes('ซ้ำ') ? 'Shop ID นี้มีอยู่แล้ว' : errMsg(e), 'error'); } finally { setBusy(false); }
  }

  return (
    <Modal title={row ? 'แก้ไข Shop ID' : 'เพิ่ม Shop ID'} onClose={onClose}
      footer={<><button className="btn btn-g" onClick={onClose}>ยกเลิก</button><button className="btn btn-p" disabled={busy} onClick={submit}>{busy ? 'กำลังบันทึก…' : 'บันทึก'}</button></>}>
      <Field label="Shop ID *"><input className="inp" value={shopId} onChange={(e) => setShopId(e.target.value)} autoFocus /></Field>
      <Field label="Password">
        <div className="flex gap-2">
          <input className="inp" type={show ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="off" />
          <button type="button" className="btn btn-g" onClick={() => setShow((s) => !s)}>{show ? '🙈' : '👁'}</button>
        </div>
      </Field>
      <Field label="แมพ">
        <select className="inp" value={mapId} onChange={(e) => setMapId(e.target.value)}>
          <option value="">— ไม่ระบุแมพ —</option>
          {maps.map((m) => <option key={m.id} value={m.id}>{m.icon} {m.name}</option>)}
        </select>
      </Field>
      <Field label="หมายเหตุ"><input className="inp" value={note} onChange={(e) => setNote(e.target.value)} /></Field>
    </Modal>
  );
}

function BulkForm({ maps, existing, defaultMap, onClose }: { maps: MapRow[]; existing: ShopIdRow[]; defaultMap: string; onClose: () => void }) {
  const toast = useToast();
  const refresh = useRefreshData();
  const [mapId, setMapId] = useState(defaultMap !== 'all' ? defaultMap : '');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);

  // รูปแบบแต่ละบรรทัด: ShopID, Password, หมายเหตุ, แมพ(รหัสหรือชื่อ — ไม่บังคับ)
  const parsed = useMemo(() => {
    const seen = new Set(existing.map((s) => s.shopId.toLowerCase()));
    const items: ShopIdInput[] = [];
    let dup = 0;
    let unknownMap = 0;
    for (const line of text.split('\n').map((l) => l.trim()).filter(Boolean)) {
      const [sid = '', pw = '', note = '', mp = ''] = line.split(',').map((s) => s.trim());
      if (!sid) continue;
      if (seen.has(sid.toLowerCase())) { dup++; continue; }
      seen.add(sid.toLowerCase());
      const lineMap = mp ? maps.find((m) => m.id === mp || m.name.toLowerCase() === mp.toLowerCase())?.id ?? '' : '';
      if (mp && !lineMap) unknownMap++;
      items.push({ shopId: sid, password: pw, note, mapId: lineMap || mapId });
    }
    return { items, dup, unknownMap };
  }, [text, mapId, maps, existing]);

  async function submit() {
    if (!parsed.items.length) { toast('ไม่มีรายการที่เพิ่มได้', 'error'); return; }
    setBusy(true);
    try {
      await addShopIds(parsed.items);
      await refresh('shopIds');
      toast(`เพิ่มสำเร็จ ${parsed.items.length} รายการ ✅${parsed.dup ? ` (ข้ามที่ซ้ำ ${parsed.dup})` : ''}`);
      onClose();
    } catch (e) { toast(errMsg(e), 'error'); } finally { setBusy(false); }
  }

  return (
    <Modal wide title="เพิ่ม Shop ID หลายรายการ" onClose={onClose}
      footer={<><button className="btn btn-g" onClick={onClose}>ยกเลิก</button><button className="btn btn-p" disabled={busy || !parsed.items.length} onClick={submit}>{busy ? 'กำลังเพิ่ม…' : `เพิ่ม ${parsed.items.length} รายการ`}</button></>}>
      <Field label="แมพเริ่มต้น">
        <select className="inp" value={mapId} onChange={(e) => setMapId(e.target.value)}>
          <option value="">— ไม่ระบุแมพ —</option>
          {maps.map((m) => <option key={m.id} value={m.id}>{m.icon} {m.name}</option>)}
        </select>
      </Field>
      <Field label="รายการ (1 บรรทัด = 1 ไอดี)" hint="รูปแบบ: ShopID, Password, หมายเหตุ, แมพ (ชื่อหรือรหัส ไม่บังคับ)">
        <textarea className="inp min-h-[160px] font-mono text-sm" value={text} onChange={(e) => setText(e.target.value)} placeholder={'shop001, pass123, ไอดีหลัก\nshop002, pass456'} />
      </Field>
      <p className="text-sm text-mute">
        จะเพิ่ม <b className="text-accent">{parsed.items.length}</b> รายการ{parsed.dup > 0 && <span className="text-warn"> · ข้าม {parsed.dup} รายการที่ซ้ำ</span>}
        {parsed.unknownMap > 0 && <span className="text-warn"> · {parsed.unknownMap} รายการระบุแมพที่ไม่มีในระบบ จะใช้แมพเริ่มต้นแทน</span>}
      </p>
    </Modal>
  );
}

/**
 * เลือกแมพที่จะดึงแคตตาล็อกมาสร้างเป็นสินค้าให้ไอดีนี้ ทีละแมพ
 * ไม่ผูกกับ shop_ids.map_id เพราะไอดีเดียวมีสินค้าได้หลายแมพพร้อมกัน จึงเลือกได้มากกว่า 1 แมพในที่นี่
 */
function ApplyCatalogModal({ shop, maps, catalogCounts, onClose }: {
  shop: ShopIdRow; maps: MapRow[]; catalogCounts: Map<string, number>; onClose: () => void;
}) {
  const toast = useToast();
  const refresh = useRefreshData();
  const [busyMapId, setBusyMapId] = useState<string | null>(null);
  const [done, setDone] = useState<Set<string>>(new Set());
  const eligible = maps.filter((m) => (catalogCounts.get(m.id) ?? 0) > 0);

  async function apply(map: MapRow) {
    setBusyMapId(map.id);
    try {
      const result = await applyCatalogToShopId(shop.id, map.id);
      await refresh('products');
      setDone((d) => new Set(d).add(map.id));
      // result.skipped นับรายการที่เพิ่งสร้างรวมไปด้วย (ฐานข้อมูลตรวจหลังเพิ่มแล้ว) จึงคำนวณจำนวนที่ข้ามเอง
      const skipped = Math.max(0, (catalogCounts.get(map.id) ?? 0) - result.inserted);
      toast(
        result.inserted
          ? `${map.icon ?? ''} ${map.name}: สร้างสินค้าแล้ว ${result.inserted} รายการ ✅${skipped ? ` · ข้าม ${skipped} รายการที่มีอยู่แล้ว` : ''}`
          : `${map.icon ?? ''} ${map.name}: ไม่มีรายการใหม่ให้สร้าง · ไอดีนี้มีสินค้าตามแคตตาล็อกครบแล้ว`,
        result.inserted ? 'success' : 'info',
      );
    } catch (e) { toast(errMsg(e), 'error'); } finally { setBusyMapId(null); }
  }

  return (
    <Modal title={`📥 ดึงจากแคตตาล็อก · 🔑 ${shop.shopId}`} onClose={onClose} footer={<button className="btn btn-g" onClick={onClose}>ปิด</button>}>
      <p className="mb-3 text-sm text-mute">
        เลือกแมพที่จะดึงแคตตาล็อกมาสร้างเป็นสินค้าให้ไอดีนี้ ไอดีเดียวเลือกได้หลายแมพทีละแมพ (เพราะไอดีเดียวมีสินค้าได้หลายแมพพร้อมกัน) สต็อกเริ่มที่ 0 รอใส่เอง รายการที่ชื่อซ้ำกับสินค้าที่มีอยู่แล้วของไอดีนี้จะถูกข้าม
      </p>
      {!eligible.length ? (
        <p className="py-6 text-center text-sm text-mute">ยังไม่มีแมพไหนมีรายการในแคตตาล็อก</p>
      ) : (
        <div className="space-y-1.5">
          {eligible.map((m) => (
            <button key={m.id} type="button" disabled={!!busyMapId}
              className="flex w-full items-center justify-between gap-2 rounded-lg bg-s2 px-3 py-2.5 text-left text-sm transition hover:bg-s3 disabled:cursor-not-allowed disabled:opacity-60"
              onClick={() => void apply(m)}>
              <span className="font-semibold">{m.icon} {m.name}</span>
              <span className="text-xs text-mute">
                {busyMapId === m.id ? 'กำลังดึง…' : done.has(m.id) ? '✅ ดึงแล้ว' : `${catalogCounts.get(m.id) ?? 0} รายการ`}
              </span>
            </button>
          ))}
        </div>
      )}
    </Modal>
  );
}

export default function ShopIdsPage() {
  const { can } = useAuth();
  const toast = useToast();
  const confirmDialog = useConfirm();
  const refresh = useRefreshData();
  const maps = useMaps();
  // หน้านี้แสดงและแก้รหัสผ่าน จึงต้องดึงรหัสด้วย (ถ้าไม่ดึง การบันทึกฟอร์มจะล้างรหัสเดิม)
  const shops = useShopIdsOrdered(true);
  const canAddProducts = can('products', 'add');
  const catalog = useCatalog(canAddProducts);
  const [sortMode, setSortMode] = useState(false);
  const [selMap, setSelMap] = useState('all');
  const [q, setQ] = useState('');
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [revealed, setRevealed] = useState<Set<string>>(new Set());
  const [editing, setEditing] = useState<ShopIdRow | 'new' | null>(null);
  const [bulk, setBulk] = useState(false);
  const [applyFor, setApplyFor] = useState<ShopIdRow | null>(null);

  const mapList = maps.data ?? [];
  const all = shops.data ?? [];
  const mapOf = (id: string | null) => mapList.find((m) => m.id === id);
  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    all.forEach((s) => { if (s.mapId) c[s.mapId] = (c[s.mapId] ?? 0) + 1; });
    return c;
  }, [all]);
  // จำนวนรายการแคตตาล็อกต่อแมพ ใช้ตัดสินว่าจะโชว์ปุ่ม "ดึงจากแคตตาล็อก" ของไอดีนั้นไหม
  const catalogCounts = useMemo(() => {
    const c = new Map<string, number>();
    (catalog.data ?? []).forEach((item) => c.set(item.mapId, (c.get(item.mapId) ?? 0) + 1));
    return c;
  }, [catalog.data]);

  const list = useMemo(() => {
    const k = q.toLowerCase().trim();
    return all
      .filter((s) => selMap === 'all' || s.mapId === selMap)
      .filter((s) => !k || s.shopId.toLowerCase().includes(k) || (mapOf(s.mapId)?.name ?? '').toLowerCase().includes(k) || (s.note ?? '').toLowerCase().includes(k));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [all, selMap, q, mapList]);

  const sortList = useMemo(() => (sortMode ? all.filter((s) => selMap === 'all' || s.mapId === selMap) : []), [sortMode, all, selMap]);
  const allIds = useMemo(() => all.map((s) => s.id), [all]);

  const toggle = (set: Set<string>, id: string) => { const n = new Set(set); if (n.has(id)) n.delete(id); else n.add(id); return n; };
  const allPicked = list.length > 0 && list.every((s) => picked.has(s.id));
  const canEdit = can('shopids', 'edit');
  const canDel = can('shopids', 'delete');

  async function copy(text: string, label: string) {
    try { await navigator.clipboard.writeText(text); toast(`คัดลอก${label}แล้ว ✅`); }
    catch { toast('คัดลอกไม่ได้ กรุณาเลือกข้อความแล้วคัดลอกเอง', 'error'); }
  }

  async function removeMany(ids: string[]) {
    if (!ids.length || !await confirmDialog({ title: 'ลบไอดีร้าน', message: `ลบ ${ids.length} รายการ?\nสินค้าที่ผูกกับไอดีเหล่านี้จะกลายเป็นไม่ระบุไอดี`, confirmLabel: '🗑️ ลบ', danger: true })) return;
    try { await deleteShopIds(ids); setPicked(new Set()); await refresh('shopIds'); toast('ลบสำเร็จ'); } catch (e) { toast(errMsg(e), 'error'); }
  }

  return (
    <div className="card">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h1 className="font-head text-2xl font-bold tracking-tight">🔑 Shop IDs</h1>
        <div className="flex flex-wrap gap-2">
          {canEdit && (
            <button
              className={`btn text-xs ${sortMode ? 'btn-p' : 'btn-g'}`}
              onClick={() => { setQ(''); setPicked(new Set()); setSortMode((m) => !m); }}
            >
              {sortMode ? '✅ เสร็จสิ้นการจัดเรียง' : '↕️ จัดเรียง'}
            </button>
          )}
          {!sortMode && can('shopids', 'add') && <button className="btn btn-g" onClick={() => setBulk(true)}>➕ เพิ่มหลายรายการ</button>}
          {!sortMode && can('shopids', 'add') && <button className="btn btn-p" onClick={() => setEditing('new')}>+ เพิ่ม ID</button>}
        </div>
      </div>
      <div className="mb-3"><MapChips maps={mapList} counts={counts} total={all.length} selected={selMap} onSelect={(id) => { setSelMap(id); setPicked(new Set()); }} /></div>
      {sortMode ? (
        <>
          <div className="mb-3 rounded-lg border border-accent/30 bg-accent/10 px-3 py-2 text-xs text-accent">
            ↕️ ลากที่ ⠿ เพื่อจัดลำดับ (มือถือกดค้างที่ ⠿ แล้วลาก) · ปุ่ม ⤒ ⤓ ย้ายไปบนสุด/ล่างสุด · บันทึกอัตโนมัติ · ลำดับเป็นแบบเดียวทั้งระบบ{selMap !== 'all' ? ' (เลือกแมพอยู่ จึงจัดเฉพาะลำดับของไอดีในแมพนี้ ไอดีอื่นอยู่ที่เดิม)' : ''} · {sortList.length} รายการ
          </div>
          {shops.isLoading ? <Spinner /> : shops.error ? <ErrorBox error={shops.error} /> : !sortList.length ? <Empty icon="🔑" text="ยังไม่มี Shop ID" /> : <ShopIdSortList shops={sortList} allIds={allIds} />}
        </>
      ) : (
        <>
      <input className="inp mb-3" placeholder="🔍 ค้นหา Shop ID, แมพ, หมายเหตุ…" value={q} onChange={(e) => setQ(e.target.value)} />
      {picked.size > 0 && canDel && (
        <div className="mb-3 flex items-center gap-2 text-sm">
          <span className="text-mute">{picked.size} รายการ</span>
          <button className="btn bg-danger/15 text-danger hover:bg-danger/25" onClick={() => removeMany([...picked])}>🗑️ ลบที่เลือก</button>
          <button className="btn btn-g" onClick={() => setPicked(new Set())}>✕ ยกเลิก</button>
        </div>
      )}
      {shops.isLoading ? <Spinner /> : shops.error ? <ErrorBox error={shops.error} /> : !list.length ? <Empty icon="🔑" text={all.length ? 'ไม่พบ Shop ID ที่ตรงกับตัวกรอง' : 'ยังไม่มี Shop ID'} /> : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead>
              <tr className="border-b border-line text-xs uppercase tracking-wider text-mute">
                <th className="w-8 py-2 pl-2">{canDel && <input type="checkbox" checked={allPicked} onChange={() => setPicked(allPicked ? new Set() : new Set(list.map((s) => s.id)))} />}</th>
                <th className="py-2">Shop ID</th><th>Password</th><th>แมพ</th><th>หมายเหตุ</th>{(canEdit || canDel || canAddProducts) && <th />}
              </tr>
            </thead>
            <tbody>
              {list.map((s) => (
                <tr key={s.id} className="border-b border-line/60 hover:bg-s2/60">
                  <td className="py-2 pl-2">{canDel && <input type="checkbox" checked={picked.has(s.id)} onChange={() => setPicked((p) => toggle(p, s.id))} />}</td>
                  <td className="whitespace-nowrap">
                    <Chip tone="id" className="text-sm">{s.shopId}</Chip>
                    <button type="button" className="icon-btn !h-7 !w-7" title="คัดลอก Shop ID" aria-label={`คัดลอก Shop ID ${s.shopId}`} onClick={() => void copy(s.shopId, ' Shop ID ')}>📋</button>
                  </td>
                  <td className="whitespace-nowrap">
                    {s.password ? <>
                      <span className={revealed.has(s.id) ? 'text-ink' : 'text-faint'}>{revealed.has(s.id) ? s.password : '••••••'}</span>
                      <button type="button" className="icon-btn !ml-1 !h-7 !w-7" title={revealed.has(s.id) ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'} aria-label={`${revealed.has(s.id) ? 'ซ่อน' : 'แสดง'}รหัสผ่านของ ${s.shopId}`} aria-pressed={revealed.has(s.id)} onClick={() => setRevealed((r) => toggle(r, s.id))}>{revealed.has(s.id) ? '🙈' : '👁'}</button>
                      <button type="button" className="icon-btn !h-7 !w-7" title="คัดลอกรหัสผ่าน" aria-label={`คัดลอกรหัสผ่านของ ${s.shopId}`} onClick={() => void copy(s.password!, 'รหัสผ่าน')}>📋</button>
                    </> : <span className="text-faint">(ไม่มี)</span>}
                  </td>
                  <td>{mapOf(s.mapId) ? <Chip tone="map" className="text-sm">{mapOf(s.mapId)!.icon} {mapOf(s.mapId)!.name}</Chip> : '—'}</td>
                  <td className="text-mute">{s.note || '—'}</td>
                  {(canEdit || canDel || canAddProducts) && (
                    <td className="whitespace-nowrap text-right">
                      {canAddProducts && catalogCounts.size > 0 && (
                        <button className="btn btn-g !px-2 !py-1 text-xs" title="ดึงจากแคตตาล็อก" aria-label={`ดึงจากแคตตาล็อกให้ ${s.shopId}`} onClick={() => setApplyFor(s)}>📥</button>
                      )}
                      {canEdit && <button className="btn btn-g !ml-1 !px-2 !py-1 text-xs" title="แก้ไข" aria-label={`แก้ไข ${s.shopId}`} onClick={() => setEditing(s)}>✏️</button>}
                      {canDel && <button className="btn !ml-1 !px-2 !py-1 text-xs bg-danger/15 text-danger hover:bg-danger/25" title="ลบ" aria-label={`ลบ ${s.shopId}`} onClick={() => void removeMany([s.id])}>🗑️</button>}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
        </>
      )}
      {editing && <ShopIdForm row={editing === 'new' ? null : editing} maps={mapList} defaultMap={selMap} onClose={() => setEditing(null)} />}
      {bulk && <BulkForm maps={mapList} existing={all} defaultMap={selMap} onClose={() => setBulk(false)} />}
      {applyFor && <ApplyCatalogModal shop={applyFor} maps={mapList} catalogCounts={catalogCounts} onClose={() => setApplyFor(null)} />}
    </div>
  );
}
