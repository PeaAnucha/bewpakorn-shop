import { Component, createContext, useCallback, useContext, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { errMsg } from '../lib/data';
import { NO_MAP } from '../lib/products';
import type { MapRow } from '../lib/types';

// ───────── Toast ─────────
type ToastKind = 'success' | 'error' | 'info';
interface ToastItem { id: number; msg: string; kind: ToastKind }
const ToastCtx = createContext<(msg: string, kind?: ToastKind) => void>(() => {});
export const useToast = () => useContext(ToastCtx);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const seq = useRef(0);
  const push = useCallback((msg: string, kind: ToastKind = 'success') => {
    const id = ++seq.current;
    setItems((l) => [...l, { id, msg, kind }]);
    setTimeout(() => setItems((l) => l.filter((t) => t.id !== id)), kind === 'error' ? 5000 : 2800);
  }, []);
  const color = { success: 'border-green/50 text-green', error: 'border-danger/50 text-danger', info: 'border-info/50 text-info' };
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div role="status" aria-live="polite" className="pointer-events-none fixed bottom-4 right-4 z-[100] flex max-w-[90vw] flex-col gap-2">
        {items.map((t) => (
          <div key={t.id} className={`pointer-events-auto rounded-lg border bg-s2 px-4 py-3 text-sm font-semibold shadow-xl ${color[t.kind]}`}>{t.msg}</div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

// ───────── Modal ─────────
// กล่องที่เปิดซ้อนกัน (เช่นกล่องยืนยันบนหน้ารายละเอียดสินค้า) ให้ปุ่ม Esc ปิดเฉพาะกล่องบนสุด
const modalStack: object[] = [];
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex="0"]';
/**
 * วาดที่ document.body เสมอ: .card และ .modal-glass-panel ใช้ backdrop-filter ซึ่งทำให้ position: fixed ข้างในอิงกล่องนั้นแทนหน้าจอ
 * (เดิมกล่องแก้ไขในหน้าแมพ/ไอดีร้านจึงไปโผล่กลางตารางยาวๆ นอกจอ)
 * guard: มีข้อมูลที่ยังไม่บันทึก คลิกพื้นหลังแล้วไม่ปิด (เมื่อพิมพ์ในกล่องแล้วจะกันให้เอง)
 */
export function Modal({ title, onClose, children, footer, wide, guard }: {
  title: string; onClose: () => void; children: ReactNode; footer?: ReactNode; wide?: boolean; guard?: boolean;
}) {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const panelRef = useRef<HTMLDivElement>(null);
  const typed = useRef(false);
  const titleId = useId();
  const [opener] = useState(() => document.activeElement);
  useEffect(() => {
    const token = {};
    const panel = panelRef.current;
    modalStack.push(token);
    document.documentElement.style.overflow = 'hidden'; // หน้าด้านหลังไม่เลื่อนตาม
    if (panel && !panel.contains(document.activeElement)) panel.focus({ preventScroll: true });
    const h = (e: KeyboardEvent) => {
      if (modalStack[modalStack.length - 1] !== token) return;
      if (e.key === 'Escape') { closeRef.current(); return; }
      if (e.key !== 'Tab' || !panel) return;
      // วน Tab อยู่ในกล่อง ไม่หลุดไปกดปุ่มที่อยู่ข้างหลัง
      const items = [...panel.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.offsetParent !== null);
      const edge = e.shiftKey ? items[0] : items[items.length - 1];
      const inside = panel.contains(document.activeElement) && document.activeElement !== panel;
      if (!items.length || (inside && document.activeElement !== edge)) return;
      e.preventDefault();
      (e.shiftKey ? items[items.length - 1] : items[0]).focus();
    };
    window.addEventListener('keydown', h);
    return () => {
      window.removeEventListener('keydown', h);
      modalStack.splice(modalStack.indexOf(token), 1);
      if (!modalStack.length) document.documentElement.style.overflow = '';
      setTimeout(() => { if (!panel?.isConnected && opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true }); });
    };
  }, [opener]);
  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/60 p-3 backdrop-blur-sm sm:p-4"
      onMouseDown={(e) => {
        // กดที่แถบเลื่อนของพื้นหลังก็นับเป็นการกดพื้นหลัง ต้องไม่ปิดกล่อง
        const onScrollbar = e.clientX >= e.currentTarget.clientWidth;
        if (e.target === e.currentTarget && !onScrollbar && !typed.current && !guard) onClose();
      }}
    >
      <div ref={panelRef} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} onInput={() => { typed.current = true; }}
        className={`my-auto w-full ${wide ? 'max-w-2xl' : 'max-w-md'} rounded-lg shadow-2xl outline-none modal-glass-panel`}>
        <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
          <h2 id={titleId} className="min-w-0 break-words font-head text-xl font-bold tracking-tight">{title}</h2>
          <button type="button" onClick={onClose} className="shrink-0 rounded-lg px-2 py-1 text-mute hover:bg-s2 hover:text-ink" aria-label="ปิด">✕</button>
        </div>
        <div className="p-5">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-line px-5 py-4">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

// ───────── กล่องยืนยัน (แทน confirm() ของเบราว์เซอร์ ให้หน้าตาตรงกับธีมและใช้บนมือถือได้ดี) ─────────
export interface ConfirmOptions {
  title?: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
}
type PendingConfirm = ConfirmOptions & { id: number };
const ConfirmCtx = createContext<(options: ConfirmOptions) => Promise<boolean>>(async () => false);
/** เรียกแล้วรอผล: true = ผู้ใช้กดยืนยัน, false = ยกเลิก/ปิด */
export const useConfirm = () => useContext(ConfirmCtx);

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [pending, setPending] = useState<PendingConfirm | null>(null);
  const resolver = useRef<((ok: boolean) => void) | null>(null);
  const seq = useRef(0);
  const ask = useCallback((options: ConfirmOptions) => new Promise<boolean>((resolve) => {
    resolver.current?.(false); // ถ้ามีกล่องเดิมค้างอยู่ ถือว่ายกเลิกกล่องเดิม
    resolver.current = resolve;
    setPending({ ...options, id: ++seq.current });
  }), []);
  const settle = useCallback((ok: boolean) => {
    resolver.current?.(ok);
    resolver.current = null;
    setPending(null);
  }, []);
  const cancel = useCallback(() => settle(false), [settle]);
  return (
    <ConfirmCtx.Provider value={ask}>
      {children}
      {pending && (
        <Modal key={pending.id} title={pending.title ?? 'ยืนยันการทำรายการ'} onClose={cancel} footer={<>
          <button type="button" className="btn btn-g" onClick={cancel}>{pending.cancelLabel ?? 'ยกเลิก'}</button>
          <button type="button" autoFocus className={`btn ${pending.danger ? 'bg-danger text-white hover:bg-danger/85' : 'btn-p'}`} onClick={() => settle(true)}>{pending.confirmLabel ?? 'ยืนยัน'}</button>
        </>}>
          <p className="whitespace-pre-line break-words text-sm text-ink">{pending.message}</p>
        </Modal>
      )}
    </ConfirmCtx.Provider>
  );
}

// ───────── อื่นๆ ─────────
/** group: ใช้เมื่อข้างในเป็นปุ่มหลายปุ่ม (ถ้าเป็น <label> การคลิกที่ว่างจะไปกดปุ่มแรกให้เอง) */
export const Field = ({ label, children, hint, group }: { label: string; children: ReactNode; hint?: string; group?: boolean }) => {
  const Tag = group ? 'div' : 'label';
  return (
    <Tag className="mb-3.5 block" {...(group ? { role: 'group', 'aria-label': label } : {})}>
      <span className="mb-1 block text-xs font-bold uppercase tracking-wider text-mute">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-faint">{hint}</span>}
    </Tag>
  );
};

export const Spinner = () => (
  <div className="flex justify-center py-10"><div className="h-8 w-8 animate-spin rounded-full border-2 border-line border-t-accent" /></div>
);

export const Empty = ({ icon, text }: { icon: string; text: string }) => (
  <div className="py-12 text-center text-mute"><div className="mb-2 text-4xl">{icon}</div><p>{text}</p></div>
);

export const ErrorBox = ({ error }: { error: unknown }) => (
  <div className="rounded-lg border border-danger/40 bg-danger/10 p-4 text-sm text-danger">โหลดข้อมูลล้มเหลว: {errMsg(error)}</div>
);

/** กันทั้งเว็บเป็นจอขาวเมื่อหน้าใดหน้าหนึ่งเกิดข้อผิดพลาด (รวมถึงโหลดไฟล์ของหน้านั้นไม่ได้) */
export class ErrorBoundary extends Component<{ children: ReactNode }, { error: unknown }> {
  state: { error: unknown } = { error: null };
  static getDerivedStateFromError(error: unknown) { return { error: error ?? new Error('ไม่ทราบสาเหตุ') }; }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div role="alert" className="mx-auto my-10 max-w-md rounded-lg border border-danger/40 bg-s2 p-6 text-center">
        <div className="mb-2 text-4xl">😵</div>
        <p className="font-bold">หน้านี้เกิดข้อผิดพลาด</p>
        <p className="mb-4 mt-1 break-words text-sm text-mute">{errMsg(this.state.error)}</p>
        <button type="button" className="btn btn-p" onClick={() => window.location.reload()}>🔄 โหลดหน้าใหม่</button>
      </div>
    );
  }
}

export function Thumb({ src, className = 'h-16 w-16' }: { src?: string | null; className?: string }) {
  const [badSrc, setBadSrc] = useState(''); // จำว่า URL ไหนเสีย เปลี่ยน URL แล้วต้องลองโหลดใหม่
  if (!src || badSrc === src) return <div className={`${className} flex shrink-0 items-center justify-center rounded-lg bg-s3 text-2xl`}>🎁</div>;
  return <img src={src} alt="" onError={() => setBadSrc(src)} className={`${className} shrink-0 rounded-lg object-cover`} loading="lazy" decoding="async" />;
}

/** รูปโปรไฟล์วงกลม ไม่มีรูปหรือโหลดไม่ได้จะแสดงอักษรแรกของชื่อ (className = ขนาดและขนาดตัวอักษร) */
export function Avatar({ src, name, className = 'h-10 w-10 text-sm' }: { src?: string | null; name: string; className?: string }) {
  const [badSrc, setBadSrc] = useState('');
  return (
    <div className={`${className} flex shrink-0 items-center justify-center overflow-hidden rounded-full border border-line bg-accent/15 font-bold text-accent`}>
      {src && badSrc !== src ? <img src={src} alt="" className="h-full w-full object-cover" onError={() => setBadSrc(src)} /> : (name.trim().slice(0, 1).toUpperCase() || '?')}
    </div>
  );
}

export const Chip = ({ children, tone = 'default', className = '' }: { children: ReactNode; tone?: 'default' | 'ok' | 'low' | 'shop' | 'off' | 'id' | 'map'; className?: string }) => {
  const tones = {
    default: 'bg-s3 text-mute', ok: 'bg-green/15 text-green', low: 'bg-danger/15 text-danger', shop: 'bg-accent/15 text-accent', off: 'bg-danger/10 text-danger',
    id: 'border border-sky-300/25 bg-sky-400/15 font-mono text-sky-200',
    map: 'border border-teal-300/25 bg-teal-400/15 text-teal-200',
  };
  return <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded px-2 py-0.5 text-xs font-semibold ${tones[tone]} ${className}`}>{children}</span>;
};

/**
 * แถบเลือกแมพ (ชิป) พร้อมจำนวน: ปกติแสดงแถวเดียว ถ้าชิปเกินแถวจะมีปุ่ม "ดูทั้งหมด" กางทุกอันออกมา
 * (ไม่ใช้การเลื่อนแนวนอนที่ซ่อนแถบเลื่อน เพราะเมาส์เลื่อนไม่ได้)
 */
export function MapChips({ maps, counts, total, noMapCount = 0, selected, onSelect }: {
  maps: MapRow[]; counts: Record<string, number>; total: number; noMapCount?: number; selected: string; onSelect: (id: string) => void;
}) {
  const showNoMap = noMapCount > 0 || selected === NO_MAP;
  const [expanded, setExpanded] = useState(false);
  const [overflow, setOverflow] = useState(false);
  const [rowH, setRowH] = useState(36);
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const first = el.firstElementChild as HTMLElement | null;
      if (!first) return;
      setRowH(first.offsetHeight);
      setOverflow(el.scrollHeight > first.offsetHeight + 4);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [maps.length, total, showNoMap]);

  // แถวเดียวตอนย่อ: เลื่อนไปแถวที่มีแมพที่เลือกอยู่ ไม่งั้นจะไม่รู้ว่าเลือกแมพไหน (เช่นตอนนับสต็อกแล้วระบบพาไปแมพถัดไป)
  useLayoutEffect(() => {
    const el = ref.current;
    const active = el?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (el) el.scrollTop = !expanded && active ? active.offsetTop - (el.firstElementChild as HTMLElement).offsetTop : 0;
  }, [selected, expanded, rowH, maps]);

  const cls = (on: boolean) =>
    `cursor-pointer whitespace-nowrap rounded-full px-3.5 py-1.5 text-sm font-semibold transition duration-200 ${on ? 'bg-accent text-black' : 'bg-teal-400/10 text-teal-200 ring-1 ring-teal-300/20 hover:bg-teal-400/20'}`;
  const count = (n: number, on: boolean) => <span className={`ml-1 text-xs ${on ? 'opacity-70' : 'text-mute'}`}>{n}</span>;
  return (
    <div className="flex items-start gap-2">
      <div ref={ref} className="flex min-w-0 flex-1 flex-wrap gap-2 overflow-hidden" style={expanded ? undefined : { maxHeight: rowH }}>
        <button type="button" aria-pressed={selected === 'all'} className={cls(selected === 'all')} onClick={() => onSelect('all')}>ทั้งหมด{count(total, selected === 'all')}</button>
        {maps.map((m) => (
          <button key={m.id} type="button" aria-pressed={selected === m.id} className={cls(selected === m.id)} onClick={() => onSelect(m.id)}>
            {m.icon} {m.name}{count(counts[m.id] ?? 0, selected === m.id)}
          </button>
        ))}
        {showNoMap && <button type="button" aria-pressed={selected === NO_MAP} className={cls(selected === NO_MAP)} onClick={() => onSelect(NO_MAP)}>❔ ไม่ระบุแมพ{count(noMapCount, selected === NO_MAP)}</button>}
      </div>
      {(overflow || expanded) && (
        <button className="btn btn-g btn-sm shrink-0 !normal-case" aria-expanded={expanded} onClick={() => setExpanded((v) => !v)}>
          {expanded ? 'ย่อ ▴' : `ดูทั้งหมด (${maps.length + (showNoMap ? 2 : 1)}) ▾`}
        </button>
      )}
    </div>
  );
}

/** เมนูเพิ่มเติม (⋯) สำหรับการกระทำที่ไม่ใช้บ่อย เพื่อไม่ให้หน้าจอรก */
export function Menu({ items }: { items: { key: string; label: string; onClick: () => void; hidden?: boolean }[] }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const down = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', down);
    document.addEventListener('keydown', key);
    return () => { document.removeEventListener('mousedown', down); document.removeEventListener('keydown', key); };
  }, [open]);
  const visible = items.filter((i) => !i.hidden);
  if (!visible.length) return null;
  return (
    <div ref={ref} className="relative">
      <button className="btn btn-g btn-sm !px-3" aria-haspopup="menu" aria-expanded={open} aria-label="เมนูเพิ่มเติม" onClick={() => setOpen((o) => !o)}>⋯</button>
      {open && (
        <div role="menu" className="absolute right-0 z-40 mt-2 min-w-[210px] overflow-hidden rounded-lg bg-s3 py-1 shadow-xl shadow-black/60">
          {visible.map((i) => (
            <button key={i.key} role="menuitem" className="block w-full px-4 py-2.5 text-left text-sm transition hover:bg-s4" onClick={() => { setOpen(false); i.onClick(); }}>{i.label}</button>
          ))}
        </div>
      )}
    </div>
  );
}

export const SortTabs = <K extends string>({ tabs, value, onChange }: { tabs: [K, string][]; value: K; onChange: (k: K) => void }) => (
  <div className="mb-3 flex flex-wrap gap-2">
    {tabs.map(([k, label]) => (
      <button key={k} onClick={() => onChange(k)}
        className={`rounded-full px-3 py-1.5 text-xs font-medium transition duration-200 ${value === k ? 'bg-accent text-black' : 'bg-s2 text-white hover:bg-s3'}`}>
        {label}
      </button>
    ))}
  </div>
);
