// รัน: npm test (node --test แยกผลรายเคส เคสไหนพังจะเห็นชื่อชัดเจน)
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { calcBundle } from '../src/lib/bundle.ts';
import { cleanPerms, toggleAction } from '../src/lib/perms.ts';
import { userSetCommand } from '../src/lib/cmd.ts';
import { onlineUserIds } from '../src/lib/presence.ts';
import { buildPickItems, duplicateKey, emptyShopIds, filterSortProducts, mergeIntoGlobal, orderShopIds } from '../src/lib/products.ts';
import { NO_MAP } from '../src/lib/noMap.ts';

const P = (o: any) => ({ id: 'x', name: 'x', mapId: null, shopIdRef: null, stock: 0, description: null, status: 'active', thumbnail: null,
  isBundle: false, bundleItems: [], sortOrder: null, createdAt: '', updatedAt: '', ...o });
const G = (o: any) => ({ id: 'g', name: 'g', stock: 0, note: null, sortOrder: null, updatedAt: '', ...o });
const C = (o: any) => ({ id: 'c', mapId: 'm1', name: 'c', description: null, thumbnail: null, sortOrder: null, createdAt: '', updatedAt: '', ...o });

test('calcBundle matches calc_bundle_stock in the database', () => {
  const prods = [P({ id: 'a', name: 'A', stock: 23 }), P({ id: 'b', name: 'B', stock: 10 }), P({ id: 'bundle', isBundle: true, stock: 99 })];
  const ghosts = [G({ name: 'กล่อง', stock: 9 })];
  assert.equal(calcBundle([{ productId: 'a', ratio: 3 }], prods, ghosts).computed, 7, 'floor(23/3)');
  assert.equal(calcBundle([{ productId: 'a', ratio: 3 }, { productId: 'b', ratio: 5 }], prods, ghosts).computed, 2, 'min of 7 and 2');
  assert.equal(calcBundle([{ productId: 'a', ratio: 0 }], prods, ghosts).computed, 23, 'ratio 0 => 1');
  assert.equal(calcBundle([{ productId: 'missing', ratio: 1 }], prods, ghosts).computed, 0, 'missing product skipped => 0');
  assert.equal(calcBundle([{ productId: 'missing', ratio: 1 }, { productId: 'a', ratio: 1 }], prods, ghosts).computed, 23, 'missing skipped, others count');
  assert.equal(calcBundle([{ productId: 'bundle', ratio: 1 }], prods, ghosts).computed, 0, 'a bundle cannot be a component');
  assert.equal(calcBundle([{ productId: '__ghost__:  กล่อง ', ratio: 2 }], prods, ghosts).computed, 4, 'ghost looked up case/space-insensitively');
  assert.equal(calcBundle([{ productId: '__ghost__:กล่อง', ratio: 2, ghostStock: 1 }], prods, ghosts).computed, 0, 'form override wins');
  assert.equal(calcBundle([{ productId: '__ghost__:ใหม่', ratio: 1 }], prods, ghosts).computed, 0, 'unknown ghost => 0 stock');
  assert.equal(calcBundle([], prods, ghosts).computed, 0);
});

const maps = [{ id: 'm1', name: 'Anime', icon: null, description: null }, { id: 'm2', name: 'Blox', icon: null, description: null }];
const shops = [
  { id: 's1', shopId: 'ACC-1', password: null, mapId: 'm1', note: null },
  { id: 's2', shopId: 'ACC-2', password: null, mapId: 'm1', note: null },
  { id: 's3', shopId: 'ACC-3', password: null, mapId: 'm2', note: null },
];
const list = [
  P({ id: '1', name: 'ดาบ', mapId: 'm1', shopIdRef: 's1', stock: 5, sortOrder: 2 }),
  P({ id: '2', name: 'กระบี่', mapId: 'm1', shopIdRef: 's1', stock: 0, sortOrder: 1, status: 'inactive' }),
  P({ id: '3', name: 'Set', mapId: 'm2', shopIdRef: 's3', stock: 9, isBundle: true }),
];

test('filterSortProducts filters and sorts', () => {
  const F = { q: '', status: '', type: 'all', mapId: 'all', sort: 'stock-desc' } as const;
  assert.deepEqual(filterSortProducts(list, maps, shops, F).map((p) => p.id), ['3', '1', '2'], 'stock desc');
  assert.deepEqual(filterSortProducts(list, maps, shops, { ...F, sort: 'custom' }).map((p) => p.id), ['2', '1', '3'], 'custom; null last');
  const ids = filterSortProducts(list, maps, shops, { ...F, sort: 'name' }).map((p) => p.id);
  assert.ok(ids.indexOf('2') < ids.indexOf('1'), 'name (th): กระบี่ before ดาบ');
  assert.deepEqual(filterSortProducts(list, maps, shops, { ...F, q: 'acc-3' }).map((p) => p.id), ['3'], 'search by shop id');
  assert.deepEqual(filterSortProducts(list, maps, shops, { ...F, q: 'anime' }).map((p) => p.id), ['1', '2'], 'search by map name');
  assert.deepEqual(filterSortProducts(list, maps, shops, { ...F, type: 'bundle' }).map((p) => p.id), ['3']);
  assert.deepEqual(filterSortProducts(list, maps, shops, { ...F, type: 'normal' }).map((p) => p.id).sort(), ['1', '2']);
  assert.deepEqual(filterSortProducts(list, maps, shops, { ...F, status: 'inactive' }).map((p) => p.id), ['2']);
  assert.deepEqual(filterSortProducts(list, maps, shops, { ...F, mapId: 'm2' }).map((p) => p.id), ['3']);
});

test('NO_MAP filter lists only products whose map was removed', () => {
  const F = { q: '', status: '', type: 'all', mapId: NO_MAP, sort: 'name' } as const;
  const orphan = P({ id: '4', name: 'ของแมพเก่า', mapId: null, shopIdRef: 's2', stock: 0 });
  assert.deepEqual(filterSortProducts(list, maps, shops, F), []);
  assert.deepEqual(filterSortProducts([...list, orphan], maps, shops, F).map((p) => p.id), ['4']);
  assert.deepEqual(filterSortProducts([...list, orphan], maps, shops, { ...F, mapId: 'm1' }).map((p) => p.id).sort(), ['1', '2']);
  const flags = emptyShopIds(shops, [...list, orphan], NO_MAP);
  assert.deepEqual([flags.empty.length, flags.outOfStock.map((s) => s.id)], [0, ['s2']]);
});

test('buildPickItems merges catalog and existing products by name', () => {
  const prods = [
    P({ id: 'p1', name: 'ดาบไฟ', mapId: 'm1', thumbnail: 'p1.png', description: 'ของเดิม' }),
    P({ id: 'p2', name: 'โล่เหล็ก', mapId: 'm1', thumbnail: null, description: null }),
    P({ id: 'p3', name: 'Set', mapId: 'm1', isBundle: true, bundleItems: [{ productId: 'p1', ratio: 2 }] }),
    P({ id: 'p4', name: 'คทา', mapId: 'm2' }),
  ];
  const catalog = [
    C({ id: 'c1', mapId: 'm1', name: '  ดาบไฟ  ', thumbnail: 'c1.png', description: 'จากแคตตาล็อก' }), // ชื่อซ้ำ p1 (เว้นวรรคต่างกันไม่นับซ้ำ) — ของเดิมต้องไม่ถูกทับ
    C({ id: 'c2', mapId: 'm1', name: 'โล่เหล็ก', thumbnail: 'c2.png', description: 'โล่กันดาบ' }), // เติมรูป/รายละเอียดให้ p2 ที่ยังว่าง
    C({ id: 'c3', mapId: 'm1', name: 'คทาเวท', thumbnail: 'c3.png' }), // มีแต่ในแคตตาล็อก
    C({ id: 'c4', mapId: 'm2', name: 'โล่เหล็ก' }), // คนละแมพ ไม่ควรปนตอนกรอง m1
  ];

  const m1Items = buildPickItems(prods, catalog, 'm1');
  assert.deepEqual(
    m1Items.map((i) => i.name).sort((a, b) => a.localeCompare(b, 'th')),
    ['คทาเวท', 'ดาบไฟ', 'โล่เหล็ก', 'Set'].sort((a, b) => a.localeCompare(b, 'th')),
    'merged, deduped by name, scoped to m1',
  );

  const sword = m1Items.find((i) => i.name === 'ดาบไฟ')!;
  assert.equal(sword.thumbnail, 'p1.png', 'existing product image wins over catalog');
  assert.equal(sword.description, 'ของเดิม', 'existing product description wins over catalog');

  const shield = m1Items.find((i) => i.name === 'โล่เหล็ก')!;
  assert.equal(shield.thumbnail, 'c2.png', 'catalog fills in missing image');
  assert.equal(shield.description, 'โล่กันดาบ', 'catalog fills in missing description');

  const bundle = m1Items.find((i) => i.name === 'Set')!;
  assert.equal(bundle.isBundle, true);
  assert.deepEqual(bundle.bundleItems, [{ productId: 'p1', ratio: 2 }]);

  const catalogOnly = m1Items.find((i) => i.name === 'คทาเวท')!;
  assert.equal(catalogOnly.isBundle, false, 'catalog-only items are never bundles');
  assert.ok(!m1Items.some((i) => i.name === 'คทา'), 'products from other maps excluded when mapId given');

  const allItems = buildPickItems(prods, catalog, '');
  assert.ok(allItems.some((i) => i.name === 'คทา'), 'no mapId = include every map');
});

test('buildPickItems fills gaps from same-name products of other shop IDs', () => {
  const items = buildPickItems([
    P({ id: 'p1', name: 'ดาบ', mapId: 'm1', shopIdRef: 's1' }),
    P({ id: 'p2', name: ' ดาบ ', mapId: 'm1', shopIdRef: 's2', thumbnail: 'p2.png', description: 'จากไอดีอื่น' }),
  ], [], 'm1');
  assert.equal(items.length, 1);
  assert.equal(items[0].thumbnail, 'p2.png');
  assert.equal(items[0].description, 'จากไอดีอื่น');
});

test('stock level filter', () => {
  const L = [P({ id: 'zero', stock: 0 }), P({ id: 'low', stock: 5 }), P({ id: 'ok', stock: 6 })];
  const F = { q: '', status: '', type: 'all', mapId: 'all', sort: 'stock-asc' } as const;
  const ids = (stock: any) => filterSortProducts(L, [], [], { ...F, stock }).map((p) => p.id);
  assert.deepEqual(ids(undefined), ['zero', 'low', 'ok']);
  assert.ok(ids('low').includes('low') && !ids('low').includes('ok'), 'low = at or under the threshold');
  assert.deepEqual(ids('zero'), ['zero']);
  assert.deepEqual(ids('ok'), ['ok']);
});

test('duplicateKey: same name, map and shop ID only', () => {
  const a = duplicateKey({ name: ' ดาบ A ', mapId: 'm1', shopIdRef: 's1' });
  assert.equal(a, duplicateKey({ name: 'ดาบ a', mapId: 'm1', shopIdRef: 's1' }));
  assert.notEqual(a, duplicateKey({ name: 'ดาบ a', mapId: 'm2', shopIdRef: 's1' }), 'one shop ID may sell the same item in two maps');
  assert.notEqual(a, duplicateKey({ name: 'ดาบ a', mapId: 'm1', shopIdRef: 's2' }));
});

test('onlineUserIds uses a 90 second window and tolerates a slow client clock', () => {
  const now = Date.parse('2026-01-01T00:10:00Z');
  const row = (userId: string, secondsAgo: number) => ({ userId, lastSeenAt: new Date(now - secondsAgo * 1000).toISOString() });
  assert.deepEqual([...onlineUserIds([row('a', 10), row('b', 90), row('c', 91)], now)], ['a', 'b']);
  assert.deepEqual([...onlineUserIds([row('a', -120), row('b', 300)], now)], ['a'], 'client clock 2 minutes slow: a is online, b is not');
  assert.equal(onlineUserIds([{ userId: 'x', lastSeenAt: 'bad' }], now).size, 0);
});

test('emptyShopIds flags empty and out-of-stock account IDs', () => {
  const e = emptyShopIds(shops, list, 'm1');
  assert.deepEqual(e.empty.map((s) => s.id), ['s2'], 's2 has no products');
  assert.deepEqual(e.outOfStock.map((s) => s.id), [], 's1 has stock 5');
  const all = emptyShopIds(shops, list.map((p) => (p.id === '1' ? { ...p, stock: 0 } : p)), 'all');
  assert.deepEqual(all.outOfStock.map((s) => s.id), ['s1'], 's1 total stock 0');
  assert.deepEqual(all.empty.map((s) => s.id), ['s2']);
  // s1 มีแมพเริ่มต้น m1 แต่ขายของใน m2 ด้วย และของใน m2 หมด
  const multi = emptyShopIds(shops, [...list, P({ id: '9', name: 'อื่น', mapId: 'm2', shopIdRef: 's1', stock: 0 })], 'm2');
  assert.deepEqual(multi.outOfStock.map((s) => s.id), ['s1'], 'an ID is checked in every map it sells in');
});

test('custom/map sort follow the user map order', () => {
  const M = [{ id: 'z', name: 'Zed', icon: null, description: null, sortOrder: 1 }, { id: 'a', name: 'Alpha', icon: null, description: null, sortOrder: 2 }];
  const L = [P({ id: 'p1', name: 'A1', mapId: 'a', sortOrder: 1 }), P({ id: 'p2', name: 'Z2', mapId: 'z', sortOrder: 2 }), P({ id: 'p3', name: 'Z1', mapId: 'z', sortOrder: 1 }), P({ id: 'p4', name: 'N', mapId: null, sortOrder: 1 })];
  const F = { q: '', status: '', type: 'all', mapId: 'all', sort: 'custom' } as const;
  assert.deepEqual(filterSortProducts(L, M, [], F).map((p) => p.id), ['p3', 'p2', 'p1', 'p4'], 'custom: map order, then sortOrder; no-map last');
  assert.deepEqual(filterSortProducts(L, M, [], { ...F, sort: 'map' }).map((p) => p.id), ['p3', 'p2', 'p1', 'p4'], 'map sort follows user map order');
});

test('shop IDs use one global order and subset reorder keeps others in place', () => {
  const S = [
    { id: 's1', shopId: 'b', password: null, mapId: 'a', note: null, sortOrder: 2 },
    { id: 's2', shopId: 'a', password: null, mapId: 'a', note: null, sortOrder: 1 },
    { id: 's3', shopId: 'c', password: null, mapId: 'z', note: null, sortOrder: 9 },
    { id: 's4', shopId: 'd', password: null, mapId: null, note: null, sortOrder: 1 },
    { id: 's5', shopId: 'e', password: null, mapId: 'z', note: null, sortOrder: null },
  ];
  assert.deepEqual(orderShopIds(S).map((s) => s.id), ['s2', 's4', 's1', 's3', 's5'], 'shop ids: one global order (null last), maps ignored');
  const g = ['a', 'b', 'c', 'd', 'e', 'f'];
  assert.deepEqual(mergeIntoGlobal(g, ['e', 'b', 'd']), ['a', 'e', 'c', 'b', 'd', 'f'], 'subset b,d,e permuted inside its own slots');
  assert.deepEqual(mergeIntoGlobal(g, ['f', 'e', 'd', 'c', 'b', 'a']), ['f', 'e', 'd', 'c', 'b', 'a'], 'full list = plain reorder');
  assert.deepEqual(mergeIntoGlobal(g, ['b', 'd']), g, 'unchanged subset = unchanged list');
  assert.deepEqual(mergeIntoGlobal(g, ['d', 'b']).filter((x) => !['b', 'd'].includes(x)), ['a', 'c', 'e', 'f'], 'others untouched');
});

test('permission matrix rules', () => {
  let m: any = {};
  m = toggleAction(m, 'products', 'edit', true);
  assert.deepEqual(m.products, ['view', 'edit'], 'ticking edit also ticks view');
  m = toggleAction(m, 'products', 'export', true);
  assert.deepEqual(m.products, ['view', 'edit', 'export'], 'canonical order');
  m = toggleAction(m, 'products', 'edit', false);
  assert.deepEqual(m.products, ['view', 'export'], 'unticking edit keeps others');
  m = toggleAction(m, 'products', 'view', false);
  assert.deepEqual(m.products, [], 'unticking view clears the whole page');
  assert.deepEqual(cleanPerms({ a: ['edit', 'view', 'view'], b: [], c: ['view'] }), { a: ['view', 'edit'], c: ['view'] }, 'cleanPerms drops empty + dedupes + orders');
});

test('user:set command generator', () => {
  const r = userSetCommand({ username: 'mark2', pin: '123456', roles: ['staff', 'admin_สำรอง'], employeeId: 'ABC123', displayName: 'มาร์ค' });
  assert.ok(r.ok && r.cmd === 'npm run user:set -- "mark2" "123456" --roles "staff,admin_สำรอง" --employee "ABC123" --name "มาร์ค"', r.ok ? r.cmd : r.error);
  const reset = userSetCommand({ username: 'mark2', pin: 'newpin99' });
  assert.ok(reset.ok && reset.cmd === 'npm run user:set -- "mark2" "newpin99"');
  assert.equal(userSetCommand({ username: 'x', pin: '123' }).ok, false, 'PIN < 6 rejected');
  assert.equal(userSetCommand({ username: 'a"b', pin: '123456' }).ok, false, 'quote rejected');
  assert.equal(userSetCommand({ username: 'a', pin: '12$456' }).ok, false, '$ rejected');
  assert.equal(userSetCommand({ username: '  ', pin: '123456' }).ok, false, 'empty username rejected');
  const rolesOnly = userSetCommand({ username: 'u', roles: ['staff'] });
  assert.ok(rolesOnly.ok && rolesOnly.cmd === 'npm run user:set -- "u" --roles "staff"');
});
