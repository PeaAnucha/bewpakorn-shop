import type { MapRow } from './types.ts';

/** ค่าตัวกรองแมพสำหรับสินค้าที่ไม่มีแมพ (เช่น แมพเดิมถูกลบไปแล้ว) */
export const NO_MAP = '__no_map__';
/** แถวแมพสมมติสำหรับแสดงในแถบเลือกแมพ */
export const NO_MAP_ROW: MapRow = { id: NO_MAP, name: 'ไม่ระบุแมพ', icon: '❔', description: null, sortOrder: null };
export const mapKey = (p: { mapId: string | null }) => p.mapId || NO_MAP;
