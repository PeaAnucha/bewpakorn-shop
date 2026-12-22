import { useMemo, useState } from 'react';
import { addProducts, errMsg, useRefreshData, type BulkProductInput } from '../lib/data';
import { buildPickItems, duplicateKey } from '../lib/products';
import type { CatalogItem, MapRow, Product, ShopIdRow } from '../lib/types';
import { Field, Modal, Thumb, useToast } from './ui';

const UNASSIGNED = '__unassigned__';
const norm = (s: string) => s.trim().toLowerCase();
let cartSeq = 1000;

interface CartItem { key: number; name: string; description: string; thumbnail: string; stock: string }

export default function BulkProducts({ maps, shops, products, catalog, defaultMapId, defaultShopId, onClose }: {
  maps: MapRow[]; shops: ShopIdRow[]; products: Product[]; catalog: CatalogItem[]; defaultMapId: string; defaultShopId: string; onClose: () => void;
}) {
  const toast = useToast();
  const refresh = useRefreshData();
  const [mapId, setMapId] = useState(defaultMapId !== 'all' ? defaultMapId : '');
  const [selectedShopIds, setSelectedShopIds] = useState<Set<string>>(() => new Set(defaultShopId ? [defaultShopId] : []));
  const [status, setStatus] = useState('active');
  const [pickQuery, setPickQuery] = useState('');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);

  // ไม่รวมเซ็ต: การเพิ่มหลายรายการสร้างเป็นสินค้าเดี่ยวเสมอ ถ้าเลือกเซ็ตมา ส่วนประกอบจะหาย
  const pickItems = useMemo(() => buildPickItems(products, catalog, mapId).filter((it) => !it.isBundle), [products, catalog, mapId]);
  const filteredPickItems = useMemo(() => {
    const q = norm(pickQuery);
    return q ? pickItems.filter((it) => norm(it.name).includes(q)) : pickItems;
  }, [pickItems, pickQuery]);
  const cartKeys = useMemo(() => new Set(cart.map((c) => norm(c.name))), [cart]);

  function addToCart(entry: { name: string; description?: string | null; thumbnail?: string | null; stock?: string }) {
    const key = norm(entry.name);
    if (cart.some((c) => norm(c.name) === key)) { toast(`"${entry.name}" อยู่ในรายการแล้ว`, 'info'); return; }
    setCart((c) => [...c, { key: ++cartSeq, name: entry.name, description: entry.description ?? '', thumbnail: entry.thumbnail ?? '', stock: entry.stock ?? '0' }]);
  }
  function addFromText() {
    const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
    const seen = new Set(cart.map((c) => norm(c.name)));
    const additions: CartItem[] = [];
    let dup = 0;
    for (const line of lines) {
      // แต่ละบรรทัด: ชื่อ, สต็อก, รายละเอียด (ไม่บังคับ)
      const [name = '', stock = '', ...rest] = line.split(',').map((s) => s.trim());
      const description = rest.join(', '); // รายละเอียดมีเครื่องหมายจุลภาคได้
      if (!name) continue;
      const key = norm(name);
      if (seen.has(key)) { dup++; continue; }
      seen.add(key);
      additions.push({ key: ++cartSeq, name, description, thumbnail: '', stock: stock || '0' });
    }
    if (additions.length) setCart((c) => [...c, ...additions]);
    setText('');
    if (additions.length) toast(`เพิ่มเข้ารายการ ${additions.length} รายการ${dup ? ` · ข้ามที่ซ้ำ ${dup}` : ''} ✅`);
    else toast(dup ? 'ทุกชื่อซ้ำกับรายการที่มีอยู่แล้ว' : 'ไม่มีรายการที่เพิ่มได้', 'error');
  }
  const removeCartItem = (key: number) => setCart((c) => c.filter((x) => x.key !== key));
  const patchCartItem = (key: number, patch: Partial<CartItem>) => setCart((c) => c.map((x) => (x.key === key ? { ...x, ...patch } : x)));

  function toggleShopId(id: string) {
    setSelectedShopIds((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  }

  const targetCount = selectedShopIds.size;
  const existingKeys = useMemo(() => new Set(products.map(duplicateKey)), [products]);
  // สินค้า × ไอดี ข้ามคู่ที่ไอดีนั้นมีชื่อนี้ในแมพนี้อยู่แล้ว (เหมือนการดึงจากแคตตาล็อก)
  const rows: BulkProductInput[] = [...selectedShopIds].map((id) => (id === UNASSIGNED ? '' : id)).flatMap((shopIdRef) => cart
    .filter((item) => !existingKeys.has(duplicateKey({ name: item.name, mapId, shopIdRef })))
    .map((item) => ({ name: item.name, mapId, shopIdRef, stock: Math.max(0, parseInt(item.stock, 10) || 0), description: item.description, status, thumbnail: item.thumbnail })));
  const skippedCount = cart.length * targetCount - rows.length;

  async function submit() {
    if (!cart.length) { toast('ยังไม่มีรายการสินค้า — เลือกจากรายการด้านบนหรือพิมพ์แล้วกด "เพิ่มเข้ารายการ"', 'error'); return; }
    if (!targetCount) { toast('กรุณาเลือก Shop ID อย่างน้อย 1 ไอดีที่จะเพิ่มสินค้าให้', 'error'); return; }
    setBusy(true);
    try {
      await addProducts(rows);
      await refresh('products');
      toast(`เพิ่มสำเร็จ ${rows.length} รายการ ✅${skippedCount ? ` · ข้าม ${skippedCount} ที่มีอยู่แล้ว` : ''}`);
      onClose();
    } catch (e) { toast(errMsg(e), 'error'); } finally { setBusy(false); }
  }

  return (
    <Modal wide guard={cart.length > 0} title="เพิ่มสินค้าหลายรายการ" onClose={onClose}
      footer={<><button className="btn btn-g" onClick={onClose}>ยกเลิก</button><button className="btn btn-p" disabled={busy || !rows.length} onClick={submit}>{busy ? 'กำลังเพิ่ม…' : `เพิ่ม ${rows.length} รายการ`}</button></>}>
      <div className="grid gap-x-3 sm:grid-cols-2">
        <Field label="แมพ">
          <select className="inp" value={mapId} onChange={(e) => setMapId(e.target.value)}>
            <option value="">— ไม่ระบุแมพ —</option>
            {maps.map((m) => <option key={m.id} value={m.id}>{m.icon} {m.name}</option>)}
          </select>
        </Field>
        <Field label="สถานะ">
          <select className="inp" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="active">✅ ใช้งาน</option><option value="inactive">🔴 ปิด</option>
          </select>
        </Field>
      </div>

      <div className="mb-3.5">
        <span className="mb-1 block text-xs font-bold uppercase tracking-wider text-mute">🖼️ เลือกจากรายการที่มีอยู่ (คลิกได้หลายรายการ · เซ็ตให้เพิ่มทีละรายการที่ปุ่ม “+ เพิ่มสินค้า”)</span>
        {!pickItems.length ? (
          <p className="rounded-lg bg-s2/50 p-3 text-xs text-mute">ยังไม่มีสินค้าหรือแคตตาล็อกให้เลือกในแมพนี้ — พิมพ์ชื่อใหม่ด้านล่างได้เลย</p>
        ) : (
          <>
            <input className="inp mb-2" placeholder="🔍 ค้นหาในรายการ…" value={pickQuery} onChange={(e) => setPickQuery(e.target.value)} />
            <div className="grid max-h-56 grid-cols-3 gap-2 overflow-y-auto rounded-lg border border-line bg-s2/50 p-2 sm:grid-cols-4">
              {filteredPickItems.map((item) => {
                const added = cartKeys.has(item.key);
                return (
                  <button key={item.key} type="button" disabled={added} onClick={() => addToCart(item)}
                    className={`flex flex-col items-center gap-1 rounded-lg border p-2 text-center transition ${added ? 'cursor-default border-green/40 bg-green/10' : 'border-transparent hover:bg-s3'}`}>
                    <Thumb src={item.thumbnail} className="h-12 w-12" />
                    <span className="w-full truncate text-xs font-semibold" title={item.name}>{item.name}</span>
                    {added && <span className="text-[0.65rem] font-bold text-green">✓ เพิ่มแล้ว</span>}
                  </button>
                );
              })}
              {!filteredPickItems.length && <p className="col-span-full py-3 text-center text-xs text-mute">ไม่พบชื่อที่ตรงกับคำค้นหา</p>}
            </div>
          </>
        )}
      </div>

      <Field label="หรือพิมพ์ชื่อใหม่หลายรายการ" hint="1 บรรทัด = 1 สินค้า · รูปแบบ: ชื่อสินค้า, สต็อก, รายละเอียด (ไม่บังคับ)">
        <div className="flex items-start gap-2">
          <textarea className="inp min-h-[80px] flex-1 font-mono text-sm" value={text} onChange={(e) => setText(e.target.value)} placeholder={'ดาบไฟ, 10, ดาบระดับหายาก\nโล่เหล็ก, 5'} />
          <button type="button" className="btn btn-g btn-sm shrink-0" disabled={!text.trim()} onClick={addFromText}>➕ เพิ่มเข้ารายการ</button>
        </div>
      </Field>

      <div className="mb-3.5">
        <span className="mb-1 block text-xs font-bold uppercase tracking-wider text-mute">🛒 รายการที่จะเพิ่ม ({cart.length})</span>
        {!cart.length ? (
          <p className="rounded-lg bg-s2/50 p-3 text-xs text-mute">ยังไม่มีรายการ — เลือกจากด้านบนหรือพิมพ์ชื่อใหม่</p>
        ) : (
          <div className="max-h-64 space-y-2 overflow-y-auto rounded-lg border border-line p-2">
            {cart.map((item) => (
              <div key={item.key} className="flex items-center gap-2 rounded-lg bg-s2 p-2">
                <Thumb src={item.thumbnail} className="h-10 w-10 shrink-0" />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-semibold">{item.name}</div>
                  <input className="inp mt-1 !py-1 text-xs" placeholder="URL รูป (ไม่บังคับ)" value={item.thumbnail} onChange={(e) => patchCartItem(item.key, { thumbnail: e.target.value })} />
                </div>
                <label className="shrink-0 text-center text-[0.65rem] font-bold text-faint">สต็อก
                  <input className="inp mt-1 !w-20 !py-1 text-center" type="number" min={0} value={item.stock} onChange={(e) => patchCartItem(item.key, { stock: e.target.value })} />
                </label>
                <button type="button" className="btn shrink-0 !px-2 !py-1 text-xs bg-danger/15 text-danger hover:bg-danger/25" onClick={() => removeCartItem(item.key)}>✕</button>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="mb-2">
        <span className="mb-1 block text-xs font-bold uppercase tracking-wider text-mute">🔑 เลือก Shop ID ที่จะเพิ่มให้ (เลือกได้หลายไอดี)</span>
        <div className="flex flex-wrap gap-2">
          {shops.map((s) => (
            <button key={s.id} type="button" onClick={() => toggleShopId(s.id)}
              className={`whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold transition ${selectedShopIds.has(s.id) ? 'bg-accent text-black' : 'bg-teal-400/10 text-teal-200 ring-1 ring-teal-300/20 hover:bg-teal-400/20'}`}>
              🔑 {s.shopId}
            </button>
          ))}
          <button type="button" onClick={() => toggleShopId(UNASSIGNED)}
            className={`whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold transition ${selectedShopIds.has(UNASSIGNED) ? 'bg-accent text-black' : 'bg-s2 text-mute ring-1 ring-line hover:bg-s3'}`}>
            ไม่ระบุไอดี
          </button>
        </div>
      </div>

      <p className="text-sm text-mute">
        จะเพิ่ม <b className="text-accent">{rows.length}</b> รายการ
        {cart.length > 0 && targetCount > 0 && <span className="text-xs"> ({cart.length} สินค้า × {targetCount} ไอดี)</span>}
        {skippedCount > 0 && <span className="text-warn"> · ข้าม {skippedCount} รายการที่ไอดีนั้นมีอยู่แล้ว</span>}
      </p>
    </Modal>
  );
}
