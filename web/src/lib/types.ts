export const GHOST_PREFIX = '__ghost__:';

export interface MapRow {
  id: string;
  name: string;
  icon: string | null;
  description: string | null;
  sortOrder: number | null;
}

export interface ShopIdRow {
  id: string;
  shopId: string;
  password: string | null;
  mapId: string | null;
  note: string | null;
  sortOrder: number | null;
}

export interface ShopIdMapBan {
  shopIdId: string;
  mapId: string;
}

/** ส่วนประกอบของ Bundle: สินค้าในระบบ หรือ Ghost (Non-sale component) */
export interface BundleItem {
  productId: string; // รหัสสินค้า หรือ "__ghost__:<ชื่อ>"
  ratio: number; // จำนวนที่ใช้ต่อ 1 ชุด
  ghostName?: string;
  ghostStock?: number; // ใช้เฉพาะในฟอร์ม/พรีวิว ฐานข้อมูลเก็บสต็อก ghost ในตาราง ghost_items
}

export interface Product {
  id: string;
  name: string;
  mapId: string | null;
  shopIdRef: string | null;
  stock: number;
  description: string | null;
  status: string;
  thumbnail: string | null;
  isBundle: boolean;
  bundleItems: BundleItem[];
  sortOrder: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface Ghost {
  id: string;
  name: string;
  stock: number;
  note: string | null;
  sortOrder: number | null;
  updatedAt: string;
}

export interface StockHistoryEntry {
  id: number;
  itemType: 'product' | 'ghost';
  itemId: string;
  itemName: string;
  action: 'created' | 'updated' | 'deleted';
  oldStock: number | null;
  newStock: number | null;
  actorUsername: string | null;
  createdAt: string;
}

export interface StockCountRound {
  id: string;
  countedIds: string[];
  skippedMapIds: string[];
  updatedAt: string;
}

/** รายการในแคตตาล็อกสินค้ากลางของแมพหนึ่ง ใช้ "ดึงจากแคตตาล็อก" สร้างสินค้าจริงให้ Shop ID ใดก็ได้ */
export interface CatalogItem {
  id: string;
  mapId: string;
  name: string;
  description: string | null;
  thumbnail: string | null;
  sortOrder: number | null;
  createdAt: string;
  updatedAt: string;
}
