import { stockLevelMatches, type StockLevelFilter } from './stockCount.ts';
import type { BundleItem, CatalogItem, MapRow, Product, ShopIdRow } from './types.ts';

export type SortKey = 'custom' | 'name' | 'stock-asc' | 'stock-desc' | 'map';
export type TypeTab = 'all' | 'normal' | 'bundle';

export interface ProductFilter {
  q: string;
  status: string; // '' | 'active' | 'inactive'
  type: TypeTab;
  mapId: string; // 'all' | NO_MAP | id
  sort: SortKey;
  stock?: StockLevelFilter;
}

/** ค่าตัวกรองแมพสำหรับสินค้าที่ไม่มีแมพ (เช่น แมพเดิมถูกลบไปแล้ว) */
export const NO_MAP = '__no_map__';
export const inMap = (p: { mapId: string | null }, mapId: string) => mapId === 'all' || (mapId === NO_MAP ? !p.mapId : p.mapId === mapId);

const th = (a: string, b: string) => a.localeCompare(b, 'th');
const orderNum = (p: { sortOrder: number | null }) => (p.sortOrder === null ? 9999 : p.sortOrder);

/** ข้อมูลแมพที่ใช้ประกอบการเรียง: rank = ลำดับแมพที่ผู้ใช้จัดไว้, name = ชื่อแมพ */
export interface MapCtx {
  rank: (id: string | null) => number;
  name: (id: string | null) => string;
}

export function mapCtx(maps: MapRow[]): MapCtx {
  const idx = new Map(maps.map((m, i) => [m.id, i]));
  const byId = new Map(maps.map((m) => [m.id, m.name]));
  return {
    rank: (id) => (id === null ? 1e6 : (idx.get(id) ?? 1e6)), // ไม่มีแมพ -> ท้ายสุด
    name: (id) => (id === null ? '' : (byId.get(id) ?? '')),
  };
}

/**
 * custom = ตามลำดับแมพที่จัดไว้ แล้วตามลำดับสินค้าในแมพนั้น
 * map    = ตามลำดับแมพที่จัดไว้ แล้วตามชื่อสินค้า
 */
export function sortProducts<T extends Product>(list: T[], sort: SortKey, ctx: MapCtx): T[] {
  const out = [...list];
  switch (sort) {
    case 'custom': out.sort((a, b) => ctx.rank(a.mapId) - ctx.rank(b.mapId) || orderNum(a) - orderNum(b)); break;
    case 'name': out.sort((a, b) => th(a.name, b.name)); break;
    case 'stock-asc': out.sort((a, b) => a.stock - b.stock); break;
    case 'map': out.sort((a, b) => ctx.rank(a.mapId) - ctx.rank(b.mapId) || th(a.name, b.name)); break;
    default: out.sort((a, b) => b.stock - a.stock); // stock-desc
  }
  return out;
}

export function filterSortProducts(products: Product[], maps: MapRow[], shopIds: ShopIdRow[], f: ProductFilter): Product[] {
  const ctx = mapCtx(maps);
  const mapName = ctx.name;
  const shopText = (id: string | null) => shopIds.find((s) => s.id === id)?.shopId ?? '';
  const q = f.q.toLowerCase().trim();
  let list = products;
  if (f.mapId !== 'all') list = list.filter((p) => inMap(p, f.mapId));
  if (q) {
    list = list.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        mapName(p.mapId).toLowerCase().includes(q) ||
        (maps.find((m) => m.id === p.mapId)?.id ?? '').toLowerCase().includes(q) ||
        shopText(p.shopIdRef).toLowerCase().includes(q),
    );
  }
  if (f.status) list = list.filter((p) => p.status === f.status);
  if (f.type === 'normal') list = list.filter((p) => !p.isBundle);
  else if (f.type === 'bundle') list = list.filter((p) => p.isBundle);
  if (f.stock) list = list.filter((p) => stockLevelMatches(p.stock, f.stock!));
  return sortProducts(list, f.sort, ctx);
}

/**
 * ไอดีร้านที่ไม่มีสินค้าเลย / สินค้าหมดทั้งหมด (ภายในแมพที่เลือก หรือทุกแมพ)
 * ไอดีเดียวขายได้หลายแมพ (shop_ids.map_id เป็นแค่ค่าเริ่มต้น) จึงตรวจทุกไอดีที่มีสินค้าในแมพนั้นด้วย
 */
export function emptyShopIds(shopIds: ShopIdRow[], products: Product[], mapId: string) {
  const relevant = products.filter((p) => inMap(p, mapId));
  const empty: ShopIdRow[] = [];
  const outOfStock: ShopIdRow[] = [];
  for (const s of shopIds) {
    const mine = relevant.filter((p) => p.shopIdRef === s.id);
    if (!mine.length) { if (mapId === 'all' || s.mapId === mapId) empty.push(s); }
    else if (mine.reduce((sum, p) => sum + p.stock, 0) <= 0) outOfStock.push(s);
  }
  return { empty, outOfStock };
}

/** Shop ID เรียงตามลำดับเดียวทั้งระบบ (ไม่ผูกกับแมพ เพราะไอดีหนึ่งอาจเก็บของหลายเกม) ไม่มีลำดับไว้ท้ายสุด */
export function orderShopIds(shops: ShopIdRow[]): ShopIdRow[] {
  return [...shops].sort((a, b) => (a.sortOrder ?? 1e9) - (b.sortOrder ?? 1e9));
}

/**
 * ใช้เมื่อจัดลำดับเฉพาะบางส่วนของรายการ (เช่น กรองตามแมพ):
 * นำลำดับใหม่ของส่วนนั้นไปใส่ในตำแหน่งเดิมที่ส่วนนั้นเคยอยู่ในลำดับรวม รายการอื่นอยู่ที่เดิมทุกตัว
 */
export function mergeIntoGlobal(globalIds: string[], subsetNewOrder: string[]): string[] {
  const subset = new Set(subsetNewOrder);
  let k = 0;
  return globalIds.map((id) => (subset.has(id) ? subsetNewOrder[k++] : id));
}

const normName = (s: string) => s.trim().toLowerCase();

/** รายการให้เลือกด้วยรูป+ชื่อแทนการพิมพ์ (ใช้ในฟอร์มเพิ่มสินค้าเดี่ยวและหลายรายการ) */
export interface PickableItem {
  key: string;
  name: string;
  mapId: string | null;
  description: string | null;
  thumbnail: string | null;
  isBundle: boolean;
  bundleItems: BundleItem[];
}

function fillMissing(item: PickableItem, from: { thumbnail: string | null; description: string | null }) {
  item.thumbnail ||= from.thumbnail;
  item.description ||= from.description;
}

/** ตัวระบุสินค้าซ้ำ: ชื่อเดียวกัน (ไม่สนตัวพิมพ์/เว้นวรรคหัวท้าย) ของไอดีเดียวกันในแมพเดียวกัน กติกาเดียวกับ apply_catalog_to_shop_id */
export const duplicateKey = (p: { name: string; mapId: string | null; shopIdRef: string | null }) => `${p.mapId || ''}\u0000${p.shopIdRef || ''}\u0000${normName(p.name)}`;

/**
 * รวมแคตตาล็อกกับสินค้าที่มีอยู่แล้ว ไม่ซ้ำชื่อ (ไม่สนตัวพิมพ์เล็กใหญ่/เว้นวรรคหัวท้าย)
 * ถ้าระบุ mapId จะกรองเฉพาะแมพนั้น ไม่ระบุ = ทุกแมพ · รายการชื่อซ้ำ (ไอดีอื่นหรือแคตตาล็อก) เติมรูป/รายละเอียดให้เฉพาะช่องที่ยังไม่มี
 * โครงสร้าง Bundle มาจากสินค้าที่มีอยู่เท่านั้น (แคตตาล็อกยังไม่รองรับ Bundle)
 */
export function buildPickItems(products: Product[], catalog: CatalogItem[], mapId: string): PickableItem[] {
  const byKey = new Map<string, PickableItem>();
  for (const p of products) {
    if (mapId && p.mapId !== mapId) continue;
    const key = normName(p.name);
    const existing = byKey.get(key);
    if (existing) fillMissing(existing, p);
    else byKey.set(key, { key, name: p.name, mapId: p.mapId, description: p.description, thumbnail: p.thumbnail, isBundle: p.isBundle, bundleItems: p.bundleItems });
  }
  for (const c of catalog) {
    if (mapId && c.mapId !== mapId) continue;
    const key = normName(c.name);
    const existing = byKey.get(key);
    if (existing) fillMissing(existing, c);
    else {
      byKey.set(key, { key, name: c.name, mapId: c.mapId, description: c.description, thumbnail: c.thumbnail, isBundle: false, bundleItems: [] });
    }
  }
  return [...byKey.values()].sort((a, b) => a.name.localeCompare(b.name, 'th'));
}
