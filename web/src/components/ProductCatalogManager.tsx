import { useMemo, useState, type ReactNode } from 'react';
import { DndContext, closestCenter } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { addCatalogItems, deleteCatalogItems, errMsg, reorderCatalogItems, saveCatalogItem, seedCatalogFromProducts, useCatalog, useRefreshData, type CatalogItemInput } from '../lib/data';
import type { CatalogItem, MapRow } from '../lib/types';
import { DragLayer, EdgeButtons, SortableItem, screenReaderTexts, useReorder } from './reorder';
import { ErrorBox, Field, Modal, Spinner, Thumb, useConfirm, useToast } from './ui';

const norm = (s: string) => s.trim().toLowerCase();

function CatalogForm({ mapId, item, onClose }: { mapId: string; item: CatalogItem | null; onClose: () => void }) {
  const toast = useToast();
  const refresh = useRefreshData();
  const [name, setName] = useState(item?.name ?? '');
  const [description, setDescription] = useState(item?.description ?? '');
  const [thumb, setThumb] = useState(item?.thumbnail ?? '');
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (!name.trim()) { toast('กรุณากรอกชื่อสินค้า', 'error'); return; }
    setBusy(true);
    try {
      await saveCatalogItem(item?.id ?? null, { mapId, name, description, thumbnail: thumb });
      await refresh('catalog');
      toast('บันทึกสำเร็จ ✅');
      onClose();
    } catch (e) { toast(errMsg(e), 'error'); } finally { setBusy(false); }
  }

  return (
    <Modal title={item ? 'แก้ไขรายการแคตตาล็อก' : 'เพิ่มรายการแคตตาล็อก'} onClose={onClose}
      footer={<><button className="btn btn-g" onClick={onClose}>ยกเลิก</button><button className="btn btn-p" disabled={busy} onClick={submit}>{busy ? 'กำลังบันทึก…' : 'บันทึก'}</button></>}>
      <Field label="ชื่อสินค้า *"><input className="inp" value={name} onChange={(e) => setName(e.target.value)} autoFocus /></Field>
      <Field label="รูปสินค้า (URL)">
        <div className="flex items-center gap-2">
          <input className="inp" value={thumb} onChange={(e) => setThumb(e.target.value)} placeholder="https://…" />
          {thumb && <button type="button" className="btn btn-g" onClick={() => setThumb('')}>ล้าง</button>}
        </div>
      </Field>
      {thumb && <div className="mb-3.5"><Thumb src={thumb} className="h-20 w-20" /></div>}
      <Field label="รายละเอียด"><textarea className="inp min-h-[70px]" value={description} onChange={(e) => setDescription(e.target.value)} /></Field>
    </Modal>
  );
}

function BulkCatalogForm({ mapId, existing, onClose }: { mapId: string; existing: CatalogItem[]; onClose: () => void }) {
  const toast = useToast();
  const refresh = useRefreshData();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);

  // แต่ละบรรทัด: ชื่อ, รายละเอียด, URL รูป (ไม่บังคับ)
  const { items, dup } = useMemo(() => {
    const seen = new Set(existing.map((c) => norm(c.name)));
    const out: CatalogItemInput[] = [];
    let skipped = 0;
    for (const line of text.split('\n').map((l) => l.trim()).filter(Boolean)) {
      const [name = '', description = '', ...rest] = line.split(',').map((s) => s.trim());
      if (!name) continue;
      if (seen.has(norm(name))) { skipped++; continue; }
      seen.add(norm(name));
      out.push({ mapId, name, description, thumbnail: rest.join(',') }); // URL รูปมีเครื่องหมายจุลภาคได้
    }
    return { items: out, dup: skipped };
  }, [text, mapId, existing]);

  async function submit() {
    if (!items.length) { toast('ไม่มีรายการที่เพิ่มได้', 'error'); return; }
    setBusy(true);
    try {
      await addCatalogItems(items);
      await refresh('catalog');
      toast(`เพิ่มสำเร็จ ${items.length} รายการ ✅`);
      onClose();
    } catch (e) { toast(errMsg(e), 'error'); } finally { setBusy(false); }
  }

  return (
    <Modal wide title="เพิ่มรายการแคตตาล็อกหลายรายการ" onClose={onClose}
      footer={<><button className="btn btn-g" onClick={onClose}>ยกเลิก</button><button className="btn btn-p" disabled={busy || !items.length} onClick={submit}>{busy ? 'กำลังเพิ่ม…' : `เพิ่ม ${items.length} รายการ`}</button></>}>
      <Field label="รายการ (1 บรรทัด = 1 สินค้า)" hint="รูปแบบ: ชื่อสินค้า, รายละเอียด, URL รูป (รายละเอียดและรูปไม่บังคับ)">
        <textarea className="inp min-h-[160px] font-mono text-sm" value={text} onChange={(e) => setText(e.target.value)} placeholder={'ดาบไฟ, ดาบระดับหายาก\nโล่เหล็ก'} />
      </Field>
      <p className="text-sm text-mute">จะเพิ่ม <b className="text-accent">{items.length}</b> รายการ{dup > 0 && <span className="text-warn"> · ข้าม {dup} ชื่อที่ซ้ำ</span>}</p>
    </Modal>
  );
}

function Row({ item, index, handle, edge, onEdit, onDelete }: {
  item: CatalogItem; index: number; handle?: ReactNode; edge?: ReactNode; onEdit?: () => void; onDelete?: () => void;
}) {
  return (
    <div className="mb-2 flex items-center gap-3 rounded-lg bg-s2/80 p-2.5">
      {handle}
      <span className="w-7 shrink-0 text-center font-head text-sm font-bold text-accent">{index + 1}</span>
      <Thumb src={item.thumbnail} className="h-11 w-11" />
      <div className="min-w-0 flex-1">
        <div className="truncate font-semibold text-sm">{item.name}</div>
        {item.description && <div className="truncate text-xs text-mute">{item.description}</div>}
      </div>
      {onEdit && <button type="button" className="btn btn-g !px-2 !py-1 text-xs" title="แก้ไข" aria-label={`แก้ไข ${item.name}`} onClick={onEdit}>✏️</button>}
      {onDelete && <button type="button" className="btn !px-2 !py-1 text-xs bg-danger/15 text-danger hover:bg-danger/25" title="ลบ" aria-label={`ลบ ${item.name}`} onClick={onDelete}>🗑️</button>}
      {edge}
    </div>
  );
}

/** จัดการแคตตาล็อกสินค้ากลางของแมพเดียว: เพิ่ม/แก้/ลบ/จัดลำดับ (ไม่มีสต็อก ไม่ผูกไอดี — เอาไว้ก๊อปไปสร้างสินค้าจริงให้ไอดีไหนก็ได้) */
export default function ProductCatalogManager({ map, canAdd, canEdit, canDel, onClose }: {
  map: MapRow; canAdd: boolean; canEdit: boolean; canDel: boolean; onClose: () => void;
}) {
  const toast = useToast();
  const confirmDialog = useConfirm();
  const refresh = useRefreshData();
  const catalog = useCatalog();
  const items = useMemo(() => (catalog.data ?? []).filter((c) => c.mapId === map.id), [catalog.data, map.id]);
  const [editing, setEditing] = useState<CatalogItem | 'new' | null>(null);
  const [bulk, setBulk] = useState(false);
  const [seeding, setSeeding] = useState(false);

  async function seed() {
    if (!await confirmDialog({
      title: 'ดึงจากสินค้าที่มีอยู่',
      message: `เติมแคตตาล็อกของ ${map.icon ?? ''} ${map.name} จากชื่อสินค้าที่ไม่ซ้ำกันซึ่งมีอยู่แล้วในแมพนี้ (ทุกไอดี)?\nไม่รวมเซ็ตสินค้าและสินค้าที่ปิดใช้งาน · ชื่อที่มีในแคตตาล็อกแล้วจะถูกข้าม`,
      confirmLabel: '📥 ดึงมา',
    })) return;
    setSeeding(true);
    try {
      const result = await seedCatalogFromProducts(map.id);
      await refresh('catalog');
      toast(
        result.inserted
          ? `เพิ่มเข้าแคตตาล็อกแล้ว ${result.inserted} รายการ ✅${result.skipped.length ? ` · ข้าม ${result.skipped.length} ชื่อที่มีอยู่แล้ว` : ''}`
          : 'ไม่มีชื่อใหม่ให้เพิ่ม · สินค้าที่มีอยู่ทั้งหมดอยู่ในแคตตาล็อกแล้ว',
        result.inserted ? 'success' : 'info',
      );
    } catch (e) { toast(errMsg(e), 'error'); } finally { setSeeding(false); }
  }

  async function persist(ids: string[]) {
    try {
      await reorderCatalogItems(ids);
      await refresh('catalog');
    } catch (e) {
      toast(`บันทึกลำดับไม่สำเร็จ: ${errMsg(e)}`, 'error');
    }
  }
  const r = useReorder(items, persist, 'list');
  const nameOf = (id: unknown) => r.list.find((c) => c.id === id)?.name ?? '';
  const active = r.activeId ? r.list.find((c) => c.id === r.activeId) : undefined;

  async function remove(id: string, name: string) {
    if (!await confirmDialog({ title: 'ลบรายการแคตตาล็อก', message: `ลบ "${name}" ออกจากแคตตาล็อก?\nไม่กระทบสินค้าที่เคยสร้างจากรายการนี้ไปแล้ว`, confirmLabel: '🗑️ ลบ', danger: true })) return;
    try { await deleteCatalogItems([id]); await refresh('catalog'); toast('ลบสำเร็จ'); } catch (e) { toast(errMsg(e), 'error'); }
  }

  return (
    <Modal wide title={`📋 แคตตาล็อกสินค้ากลาง · ${map.icon ?? ''} ${map.name}`} onClose={onClose}
      footer={<button className="btn btn-g" onClick={onClose}>ปิด</button>}>
      <p className="mb-3 text-sm text-mute">
        รายการสินค้าที่ทุกไอดีในแมพนี้มักขายเหมือนกัน ตั้งไว้ครั้งเดียว แล้วไปกด 📥 “ดึงจากแคตตาล็อก” ที่หน้าไอดีร้าน เพื่อสร้างสินค้าจริงให้ไอดีไหนก็ได้ (สต็อกเริ่มที่ 0 รอใส่เอง)
      </p>
      {canAdd && (
        <div className="mb-3 flex flex-wrap gap-2">
          <button type="button" className="btn btn-p btn-sm" onClick={() => setEditing('new')}>+ เพิ่มรายการ</button>
          <button type="button" className="btn btn-g btn-sm" onClick={() => setBulk(true)}>➕ เพิ่มหลายรายการ</button>
          <button type="button" className="btn btn-g btn-sm" disabled={seeding} onClick={() => void seed()}>
            {seeding ? '⏳ กำลังดึง…' : '📥 ดึงจากสินค้าที่มีอยู่'}
          </button>
        </div>
      )}
      {catalog.isLoading ? <Spinner /> : catalog.error ? <ErrorBox error={catalog.error} /> : !items.length ? (
        <div className="py-8 text-center text-mute"><div className="mb-2 text-3xl">📋</div><p>แมพนี้ยังไม่มีรายการในแคตตาล็อก</p></div>
      ) : (
        <DndContext sensors={r.sensors} collisionDetection={closestCenter} onDragStart={r.onDragStart} onDragEnd={r.onDragEnd}
          onDragCancel={r.onDragCancel} accessibility={screenReaderTexts(nameOf)}>
          <SortableContext items={r.ids} strategy={verticalListSortingStrategy}>
            {r.list.map((c, i) => (
              <SortableItem key={c.id} id={c.id} label={c.name} disabled={r.saving || !canEdit}>
                {({ handle }) => (
                  <Row item={c} index={i} handle={canEdit ? handle : undefined}
                    onEdit={canEdit ? () => setEditing(c) : undefined}
                    onDelete={canDel ? () => void remove(c.id, c.name) : undefined}
                    edge={canEdit ? <EdgeButtons disabled={r.saving} onTop={() => r.moveToEdge(c.id, 'top')} onBottom={() => r.moveToEdge(c.id, 'bottom')} /> : undefined} />
                )}
              </SortableItem>
            ))}
          </SortableContext>
          <DragLayer>
            {active && (
              <div className="rotate-1 cursor-grabbing opacity-95 shadow-2xl shadow-black/60">
                <Row item={active} index={r.list.findIndex((c) => c.id === active.id)} />
              </div>
            )}
          </DragLayer>
          {r.saving && <div className="sticky bottom-3 mx-auto mt-2 w-fit rounded-full border border-warn/40 bg-s2 px-4 py-1.5 text-xs font-semibold text-warn shadow-xl">⏳ กำลังบันทึกลำดับ…</div>}
        </DndContext>
      )}
      {editing && <CatalogForm mapId={map.id} item={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
      {bulk && <BulkCatalogForm mapId={map.id} existing={items} onClose={() => setBulk(false)} />}
    </Modal>
  );
}
