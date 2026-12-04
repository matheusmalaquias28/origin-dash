/**
 * Controles personalizados (no lugar dos nativos do navegador): Select com lista suspensa,
 * controle segmentado e interruptor. Todos funcionam com teclado e leitor de tela.
 */
import clsx from 'clsx';
import { CalendarDays, Check, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';

export interface Option<V extends string | number> {
  value: V;
  label: ReactNode;
  /** texto para busca por digitação e leitores de tela */
  text?: string;
  hint?: ReactNode;
  icon?: ReactNode;
  disabled?: boolean;
}

export function Select<V extends string | number>({
  value,
  options,
  onChange,
  ariaLabel,
  placeholder = 'Selecione',
  prefix,
  className,
  buttonClassName,
  align = 'left',
  size = 'md',
}: {
  value: V | null;
  options: Option<V>[];
  onChange: (v: V) => void;
  ariaLabel: string;
  placeholder?: ReactNode;
  prefix?: ReactNode;
  className?: string;
  buttonClassName?: string;
  align?: 'left' | 'right';
  size?: 'sm' | 'md';
}) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const ref = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const id = useId();
  const selected = options.find((o) => o.value === value);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && !listRef.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  useEffect(() => {
    if (open) listRef.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [open, active]);

  const floating = useFloating(ref, open, { align });
  const openList = () => {
    setActive(Math.max(0, options.findIndex((o) => o.value === value)));
    setOpen(true);
  };
  const choose = (i: number) => {
    const o = options[i];
    if (!o || o.disabled) return;
    onChange(o.value);
    setOpen(false);
  };
  const move = (delta: number) => {
    let i = active;
    for (let n = 0; n < options.length; n++) {
      i = (i + delta + options.length) % options.length;
      if (!options[i].disabled) break;
    }
    setActive(i);
  };

  const onKey = (e: KeyboardEvent) => {
    if (!open) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) {
        e.preventDefault();
        openList();
      }
      return;
    }
    if (e.key === 'ArrowDown') { e.preventDefault(); move(1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); move(-1); }
    else if (e.key === 'Home') { e.preventDefault(); setActive(0); }
    else if (e.key === 'End') { e.preventDefault(); setActive(options.length - 1); }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose(active); }
    else if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); }
    else if (e.key === 'Tab') setOpen(false);
    else if (e.key.length === 1) {
      // busca pela primeira letra
      const k = e.key.toLowerCase();
      const i = options.findIndex((o, idx) => idx > active && (o.text ?? String(o.label)).toLowerCase().startsWith(k));
      const j = i >= 0 ? i : options.findIndex((o) => (o.text ?? String(o.label)).toLowerCase().startsWith(k));
      if (j >= 0) setActive(j);
    }
  };

  return (
    <div ref={ref} className={clsx('relative', className)}>
      <button
        type="button"
        role="combobox"
        aria-label={ariaLabel}
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-activedescendant={open ? `${id}-${active}` : undefined}
        onClick={() => (open ? setOpen(false) : openList())}
        onKeyDown={onKey}
        className={clsx(
          'inline-flex w-full items-center gap-2 rounded-xl border bg-surface text-left text-ink transition-colors',
          size === 'sm' ? 'h-9 px-3 text-[13px]' : 'h-10 px-3.5 text-[14px]',
          open ? 'border-[var(--accent-text)]' : 'border-line hover:border-line-strong',
          buttonClassName,
        )}
      >
        {prefix && <span className="shrink-0 text-muted">{prefix}</span>}
        {selected?.icon}
        <span className={clsx('min-w-0 flex-1 truncate font-medium', !selected && 'text-muted')}>{selected?.label ?? placeholder}</span>
        <ChevronDown size={15} className={clsx('shrink-0 text-muted transition-transform', open && 'rotate-180')} />
      </button>
      {open && createPortal(
        <ul
          ref={listRef}
          id={`${id}-list`}
          role="listbox"
          aria-label={ariaLabel}
          style={floating}
          className="pop-in z-[60] overflow-auto rounded-2xl border border-line-strong bg-surface-2 p-1.5 shadow-2xl shadow-black/40"
        >
          {options.map((o, i) => {
            const isSel = o.value === value;
            return (
              <li
                key={String(o.value)}
                id={`${id}-${i}`}
                data-index={i}
                role="option"
                aria-selected={isSel}
                aria-disabled={o.disabled}
                onMouseEnter={() => setActive(i)}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => choose(i)}
                className={clsx(
                  'flex cursor-pointer items-center gap-2.5 whitespace-nowrap rounded-xl px-3 py-2 text-[13px]',
                  i === active && 'bg-surface-3',
                  isSel ? 'font-semibold text-ink' : 'text-ink-2',
                  o.disabled && 'cursor-not-allowed opacity-40',
                )}
              >
                {o.icon}
                <span className="flex-1">{o.label}</span>
                {o.hint && <span className="text-[12px] text-muted">{o.hint}</span>}
                <Check size={15} strokeWidth={3} className={clsx('text-accent-text', !isSel && 'invisible')} />
              </li>
            );
          })}
        </ul>,
        document.body,
      )}
    </div>
  );
}

/** Grupo de botões em pílula (uma opção ativa) */
export function Segmented<V extends string>({ value, options, onChange, ariaLabel, size = 'md' }: {
  value: V;
  options: Array<{ value: V; label: ReactNode }>;
  onChange: (v: V) => void;
  ariaLabel: string;
  size?: 'sm' | 'md';
}) {
  return (
    <div role="radiogroup" aria-label={ariaLabel} className={clsx('inline-flex rounded-full border border-line bg-surface p-1', size === 'sm' ? 'h-9' : 'h-10')}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(o.value)}
            className={clsx(
              'whitespace-nowrap rounded-full px-3.5 text-[13px] font-semibold transition-colors',
              on ? 'bg-ink text-page' : 'text-muted hover:text-ink',
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/** Interruptor liga/desliga */
export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: ReactNode }) {
  return (
    <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)} className="inline-flex items-center gap-2.5 text-[13px] text-ink-2 hover:text-ink">
      <span className={clsx('relative h-5 w-9 rounded-full transition-colors', checked ? 'bg-accent' : 'bg-surface-3')}>
        <span className={clsx('absolute top-0.5 size-4 rounded-full shadow transition-all', checked ? 'left-[18px] bg-on-accent' : 'left-0.5 bg-muted')} />
      </span>
      {label}
    </button>
  );
}

/** Ícone dentro de um círculo colorido (como nas listas por categoria) */
export function IconBubble({ children, color, size = 'md' }: { children: ReactNode; color: string; size?: 'sm' | 'md' | 'lg' }) {
  return (
    <span
      aria-hidden
      className={clsx('grid shrink-0 place-items-center rounded-full', size === 'sm' ? 'size-8' : size === 'lg' ? 'size-11' : 'size-9')}
      style={{ background: `color-mix(in oklab, ${color} 16%, transparent)`, color }}
    >
      {children}
    </span>
  );
}

const brlInput = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

/**
 * Campo de valor em reais com máscara: os dígitos entram pela direita (centavos primeiro),
 * então "123456" vira "R$ 1.234,56". O valor sai como número (ou null se vazio).
 */
export function MoneyInput({ value, onChange, className, required, id, ariaLabel, placeholder = 'R$ 0,00' }: {
  value: number | null | undefined;
  onChange: (v: number | null) => void;
  className?: string;
  required?: boolean;
  id?: string;
  ariaLabel?: string;
  placeholder?: string;
}) {
  const shown = value == null || !Number.isFinite(value) ? '' : brlInput.format(value);
  return (
    <input
      id={id}
      className={clsx('field tabular', className)}
      inputMode="numeric"
      autoComplete="off"
      value={shown}
      placeholder={placeholder}
      required={required}
      aria-label={ariaLabel}
      onChange={(e) => {
        const digits = e.target.value.replace(/\D/g, '').replace(/^0+/, '').slice(0, 15);
        onChange(digits ? Number(digits) / 100 : null);
      }}
      onFocus={(e) => {
        const el = e.currentTarget;
        requestAnimationFrame(() => el.setSelectionRange(el.value.length, el.value.length));
      }}
    />
  );
}

// ---------------------------------------------------------------- listas flutuantes, combobox, data e caixa de seleção

/**
 * Posição de uma lista flutuante presa ao campo (position: fixed, num portal no <body>),
 * para não ser cortada por modais com rolagem. Abre para cima quando não cabe embaixo.
 */
export function useFloating(anchor: RefObject<HTMLElement | null>, open: boolean, opts: { align?: 'left' | 'right'; width?: number; maxHeight?: number; matchWidth?: boolean } = {}) {
  const [style, setStyle] = useState<CSSProperties>({ position: 'fixed', visibility: 'hidden' });
  const { align = 'left', width, maxHeight = 300, matchWidth = false } = opts;
  useLayoutEffect(() => {
    if (!open) return;
    const update = () => {
      const r = anchor.current?.getBoundingClientRect();
      if (!r) return;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const below = vh - r.bottom - 12;
      const above = r.top - 12;
      const up = below < Math.min(maxHeight, 240) && above > below;
      const w = width ?? r.width;
      const next: CSSProperties = { position: 'fixed', minWidth: r.width, maxHeight: Math.min(maxHeight, up ? above : below) };
      if (width) next.width = Math.min(width, vw - 16);
      else if (matchWidth) next.width = r.width;
      if (align === 'right') next.right = Math.max(8, vw - r.right);
      else next.left = Math.max(8, Math.min(r.left, vw - Math.min(w, vw - 16) - 8));
      if (up) next.bottom = vh - r.top + 6;
      else next.top = r.bottom + 6;
      setStyle(next);
    };
    update();
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
    };
  }, [anchor, open, align, width, maxHeight, matchWidth]);
  return style;
}

function useOutside(refs: Array<RefObject<HTMLElement | null>>, open: boolean, onClose: () => void) {
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (refs.every((r) => !r.current?.contains(e.target as Node))) onClose();
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  });
}

const normTxt = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

/** Campo de texto com lista de sugestões filtrada enquanto digita (aceita valor novo) */
export function Combobox({ value, onChange, options, placeholder, required, ariaLabel, newHint, className }: {
  value: string;
  onChange: (v: string) => void;
  options: string[];
  placeholder?: string;
  required?: boolean;
  ariaLabel?: string;
  /** texto exibido quando o valor digitado não está na lista, ex.: "novo cliente" */
  newHint?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [typed, setTyped] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const id = useId();
  const floating = useFloating(wrap, open, { maxHeight: 280, matchWidth: true });
  useOutside([wrap, list], open, () => setOpen(false));

  const exists = options.some((o) => normTxt(o) === normTxt(value));
  const shown = useMemo(() => {
    const q = normTxt(value);
    if (!typed || !q) return options.slice(0, 80);
    return options.filter((o) => normTxt(o).includes(q)).slice(0, 80);
  }, [options, value, typed]);

  useEffect(() => {
    if (open) list.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [open, active]);

  const pick = (o: string) => {
    onChange(o);
    setTyped(false);
    setOpen(false);
  };
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); if (!open) setOpen(true); else setActive((a) => Math.min(shown.length - 1, a + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
    else if (e.key === 'Enter' && open && shown[active]) { e.preventDefault(); pick(shown[active]); }
    else if (e.key === 'Escape' && open) { e.stopPropagation(); setOpen(false); }
    else if (e.key === 'Tab') setOpen(false);
  };

  return (
    <div ref={wrap} className={clsx('relative', className)}>
      <input
        role="combobox"
        aria-label={ariaLabel}
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
        aria-activedescendant={open && shown[active] ? `${id}-${active}` : undefined}
        className={clsx('field !pr-9', open && '!border-[var(--accent-text)]')}
        value={value}
        placeholder={placeholder}
        required={required}
        autoComplete="off"
        onChange={(e) => {
          onChange(e.target.value);
          setTyped(true);
          setActive(0);
          setOpen(true);
        }}
        onClick={() => setOpen(true)}
        onKeyDown={onKey}
      />
      <ChevronDown size={15} className={clsx('pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted transition-transform', open && 'rotate-180')} />
      {open && (shown.length > 0 || (newHint && value.trim() && !exists)) && createPortal(
        <ul ref={list} id={`${id}-list`} role="listbox" style={floating} className="pop-in z-[60] overflow-auto rounded-2xl border border-line-strong bg-surface-2 p-1.5 shadow-2xl shadow-black/40">
          {shown.map((o, i) => {
            const sel = normTxt(o) === normTxt(value);
            return (
              <li
                key={o}
                id={`${id}-${i}`}
                data-index={i}
                role="option"
                aria-selected={sel}
                onMouseEnter={() => setActive(i)}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(o)}
                className={clsx('flex cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-[13px]', i === active && 'bg-surface-3', sel ? 'font-semibold text-ink' : 'text-ink-2')}
              >
                <span className="flex-1 truncate">{o}</span>
                <Check size={15} strokeWidth={3} className={clsx('text-accent-text', !sel && 'invisible')} />
              </li>
            );
          })}
          {newHint && value.trim() && !exists && (
            <li className="mt-1 flex items-center gap-2 rounded-xl border border-dashed border-line-strong px-3 py-2 text-[12.5px] text-muted">
              <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-semibold text-accent-text">novo</span>
              “{value.trim()}” será salvo como {newHint}
            </li>
          )}
        </ul>,
        document.body,
      )}
    </div>
  );
}

const WEEK = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
const MONTHS = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const pad = (n: number) => String(n).padStart(2, '0');
const toIso = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`;
const isoToBr = (iso: string | null | undefined) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '');
function brToIso(br: string): string | null {
  const m = br.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!m) return null;
  const [d, mo, y] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const dt = new Date(y, mo - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === mo - 1 && dt.getDate() === d ? toIso(y, mo - 1, d) : null;
}
function todayIso() {
  const t = new Date();
  return toIso(t.getFullYear(), t.getMonth(), t.getDate());
}

/** Campo de data com máscara dd/mm/aaaa e calendário próprio */
export function DateInput({ value, onChange, required, disabled, ariaLabel, className }: {
  value: string | null | undefined;
  onChange: (iso: string | null) => void;
  required?: boolean;
  disabled?: boolean;
  ariaLabel?: string;
  className?: string;
}) {
  const [text, setText] = useState(isoToBr(value));
  const [open, setOpen] = useState(false);
  const base = value ?? todayIso();
  const [view, setView] = useState({ y: Number(base.slice(0, 4)), m: Number(base.slice(5, 7)) - 1 });
  const wrap = useRef<HTMLDivElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const floating = useFloating(wrap, open, { width: 304, maxHeight: 380 });
  useOutside([wrap, pop], open, () => setOpen(false));

  // valor mudou por fora (ex.: botão "Hoje" de outro lugar): atualiza o texto
  useEffect(() => {
    if ((brToIso(text) ?? null) !== (value ?? null) && !(text === '' && !value)) setText(isoToBr(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  useEffect(() => {
    if (!open) return;
    const b = value ?? todayIso();
    setView({ y: Number(b.slice(0, 4)), m: Number(b.slice(5, 7)) - 1 });
    const esc = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
      }
    };
    document.addEventListener('keydown', esc, true);
    return () => document.removeEventListener('keydown', esc, true);
  }, [open, value]);

  const typeText = (raw: string) => {
    const d = raw.replace(/\D/g, '').slice(0, 8);
    const masked = d.length > 4 ? `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}` : d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d;
    setText(masked);
    if (!d) onChange(null);
    else {
      const iso = brToIso(masked);
      if (iso) {
        onChange(iso);
        setView({ y: Number(iso.slice(0, 4)), m: Number(iso.slice(5, 7)) - 1 });
      }
    }
  };
  const choose = (iso: string | null) => {
    onChange(iso);
    setText(isoToBr(iso));
    setOpen(false);
  };

  const first = new Date(view.y, view.m, 1).getDay();
  const days = new Date(view.y, view.m + 1, 0).getDate();
  const prevDays = new Date(view.y, view.m, 0).getDate();
  const cells = Array.from({ length: 42 }, (_, i) => {
    const n = i - first + 1;
    if (n < 1) return { iso: toIso(view.m === 0 ? view.y - 1 : view.y, (view.m + 11) % 12, prevDays + n), day: prevDays + n, out: true };
    if (n > days) return { iso: toIso(view.m === 11 ? view.y + 1 : view.y, (view.m + 1) % 12, n - days), day: n - days, out: true };
    return { iso: toIso(view.y, view.m, n), day: n, out: false };
  });
  const hoje = todayIso();
  const shift = (k: number) => setView(({ y, m }) => ({ y: y + Math.floor((m + k) / 12), m: (((m + k) % 12) + 12) % 12 }));
  const invalid = text.length === 10 && !brToIso(text);

  return (
    <div ref={wrap} className={clsx('relative', className)}>
      <input
        className={clsx('field tabular !pr-10', open && '!border-[var(--accent-text)]', invalid && '!border-[var(--critical)]', disabled && 'cursor-not-allowed opacity-50')}
        value={text}
        placeholder="dd/mm/aaaa"
        inputMode="numeric"
        autoComplete="off"
        aria-label={ariaLabel}
        aria-invalid={invalid || undefined}
        required={required}
        disabled={disabled}
        onChange={(e) => typeText(e.target.value)}
        onClick={() => !disabled && setOpen(true)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); }
          if (e.key === 'Tab') setOpen(false);
        }}
      />
      <button
        type="button"
        tabIndex={-1}
        disabled={disabled}
        onClick={() => setOpen((o) => !o)}
        className="absolute right-1.5 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-full text-muted hover:bg-surface-3 hover:text-ink disabled:pointer-events-none"
        aria-label="Abrir calendário"
      >
        <CalendarDays size={16} />
      </button>
      {open && createPortal(
        <div ref={pop} style={floating} role="dialog" aria-label="Calendário" className="pop-in z-[60] overflow-auto rounded-[22px] border border-line-strong bg-surface-2 p-3 shadow-2xl shadow-black/40" onMouseDown={(e) => e.preventDefault()}>
          <div className="flex items-center justify-between gap-2 pb-2">
            <button type="button" onClick={() => shift(-1)} className="icon-btn !size-8" aria-label="Mês anterior"><ChevronLeft size={16} /></button>
            <div className="text-[14px] font-semibold text-ink">{MONTHS[view.m]} <span className="text-muted">{view.y}</span></div>
            <button type="button" onClick={() => shift(1)} className="icon-btn !size-8" aria-label="Próximo mês"><ChevronRight size={16} /></button>
          </div>
          <div className="grid grid-cols-7 gap-0.5 text-center">
            {WEEK.map((w, i) => <span key={i} className="py-1.5 text-[11px] font-semibold text-muted">{w}</span>)}
            {cells.map((c) => {
              const sel = c.iso === value;
              const isToday = c.iso === hoje;
              return (
                <button
                  key={c.iso}
                  type="button"
                  onClick={() => choose(c.iso)}
                  aria-label={isoToBr(c.iso)}
                  aria-pressed={sel}
                  className={clsx(
                    'tabular mx-auto grid size-9 place-items-center rounded-full text-[13px] transition-colors',
                    sel ? 'bg-accent font-bold text-on-accent' : c.out ? 'text-muted/60 hover:bg-surface-3' : 'font-medium text-ink hover:bg-surface-3',
                    isToday && !sel && 'ring-1 ring-[var(--accent-text)] ring-inset',
                  )}
                >
                  {c.day}
                </button>
              );
            })}
          </div>
          <div className="mt-2 flex items-center justify-between border-t border-line pt-2.5">
            <button type="button" onClick={() => choose(null)} className="rounded-full px-3 py-1.5 text-[12.5px] font-semibold text-muted hover:text-ink">Limpar</button>
            <button type="button" onClick={() => choose(hoje)} className="rounded-full bg-accent-soft px-3.5 py-1.5 text-[12.5px] font-semibold text-accent-text hover:bg-accent hover:text-on-accent">Hoje</button>
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}

/** Caixa de seleção no visual do painel */
export function Checkbox({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: ReactNode; hint?: ReactNode }) {
  return (
    <label className="group flex cursor-pointer items-start gap-3 rounded-2xl border border-line-strong bg-surface-2 px-3.5 py-3 text-[13px] transition-colors hover:border-[var(--accent-text)]">
      <input type="checkbox" className="peer sr-only" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span
        aria-hidden
        className={clsx(
          'mt-px grid size-5 shrink-0 place-items-center rounded-md border transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-[var(--accent-text)]',
          checked ? 'border-transparent bg-accent text-on-accent' : 'border-line-strong bg-surface',
        )}
      >
        {checked && <Check size={13} strokeWidth={3.5} />}
      </span>
      <span className="min-w-0">
        <span className="block font-semibold text-ink">{label}</span>
        {hint && <span className="mt-0.5 block text-[12px] text-muted">{hint}</span>}
      </span>
    </label>
  );
}
