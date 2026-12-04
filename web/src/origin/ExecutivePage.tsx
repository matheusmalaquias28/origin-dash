/**
 * Visão executiva (CEO): o que importa em uma tela. Ano contra a meta, mês fiscal, dinheiro a receber,
 * carteira a faturar, caixa projetado, unidades, etapas, concentração em clientes e despesas.
 * Linguagem visual: números grandes em peso leve, lima = realizado, listrado = previsto.
 */
import clsx from 'clsx';
import {
  ArrowDownRight, ArrowUpRight, CalendarCheck, Circle, FileClock, FileSignature, Flag, Info, PackageCheck, Sparkles,
} from 'lucide-react';
import { useEffect, useId, useMemo, useState, type ReactNode } from 'react';
import { Bar, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { AgentContext } from '../agent/AgentWidget';
import { Segmented, Select } from '../components/controls';
import { Hint } from '../components/ui';
import { addDays } from '../lib/period';
import { axisMoney, fmtDate, money, monthLabel, percent } from '../lib/format';
import {
  despesasPorCategoria, faturamentoAno, fluxoCaixa, mesFiscal, porEtapa, porUnidadeAno, proximosRecebimentos, resumo, topClientes,
  UNIDADE_META, UNIDADES, addMonthsYm, monthsOfYear, type Unidade,
} from './metrics';
import type { OriginData } from './types';

const axisProps = { stroke: 'transparent', tick: { fill: 'var(--muted)', fontSize: 12, fontWeight: 500 }, tickLine: false, axisLine: false } as const;
const mon = (ym: string) => {
  const s = fmtDate(`${ym}-01`, 'MMM');
  return s.charAt(0).toUpperCase() + s.slice(1);
};

export function ExecutivePage({ data, onAgentContext, onOpenLancamentos }: { data: OriginData; onAgentContext: (c: AgentContext) => void; onOpenLancamentos: () => void }) {
  const mesAtual = mesFiscal(data.today, data.config);
  const anos = useMemo(() => {
    const set = new Set<number>([Number(mesAtual.slice(0, 4))]);
    for (const p of data.parcelas) if (p.faturamento) set.add(Number(mesFiscal(p.faturamento, data.config).slice(0, 4)));
    return [...set].filter((y) => y >= 2026).sort();
  }, [data, mesAtual]);
  const [ano, setAno] = useState(Number(mesAtual.slice(0, 4)));
  const [mes, setMes] = useState(mesAtual);
  useEffect(() => {
    if (!mes.startsWith(`${ano}-`)) setMes(ano === Number(mesAtual.slice(0, 4)) ? mesAtual : `${ano}-01`);
  }, [ano, mes, mesAtual]);
  const [unidade, setUnidade] = useState<Unidade | 'todas'>('todas');

  const r = useMemo(() => resumo(data, ano, mes), [data, ano, mes]);
  const mesesTodos = useMemo(() => faturamentoAno(data, ano), [data, ano]);
  const meses = useMemo(() => (unidade === 'todas' ? mesesTodos : faturamentoAno(data, ano, unidade)), [data, ano, unidade, mesesTodos]);
  const unidades = useMemo(() => porUnidadeAno(data, ano), [data, ano]);
  const fluxoInicio = addMonthsYm(data.today.slice(0, 7), -5);
  const fluxo = useMemo(() => fluxoCaixa(data, fluxoInicio, 12), [data, fluxoInicio]);
  const etapas = useMemo(() => porEtapa(data), [data]);
  const clientes = useMemo(() => topClientes(data, ano), [data, ano]);
  const categorias = useMemo(() => despesasPorCategoria(data.despesas, `${ano}-01-01`, data.today), [data.despesas, ano, data.today]);
  const proximos = useMemo(() => proximosRecebimentos(data), [data]);

  const demo = data.despesas.some((d) => d.demo) || data.config.saldo.demo;

  useEffect(() => {
    onAgentContext({
      page: 'executivo',
      data: {
        hoje: data.today,
        ano,
        mesFiscalSelecionado: mes,
        resumo: r,
        faturamentoPorMes: mesesTodos,
        unidades: unidades.map((u) => ({ unidade: u.unidade, faturado: u.faturado, aFaturar: u.aFaturar, metaAnual: u.meta })),
        fluxoDeCaixa: fluxo,
        carteiraPorEtapa: etapas,
        topClientes: clientes.top.map((c) => ({ cliente: c.cliente, total: c.total, faturado: c.faturado, aFaturar: c.aFaturar })),
        despesasPorCategoria: categorias,
        saldoInformado: data.config.saldo,
        observacao: demo ? 'Despesas e saldo são dados de exemplo (a planilha só tem faturamento).' : undefined,
      },
    });
  }, [onAgentContext, data, ano, mes, r, mesesTodos, unidades, fluxo, etapas, clientes, categorias, demo]);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <Segmented value={String(ano)} onChange={(v) => setAno(Number(v))} ariaLabel="Ano" options={anos.map((y) => ({ value: String(y), label: String(y) }))} />
        <Select
          value={mes}
          onChange={setMes}
          ariaLabel="Mês fiscal"
          prefix="Mês fiscal"
          className="w-[250px]"
          options={monthsOfYear(ano).map((m) => ({ value: m, label: monthLabel(m), text: monthLabel(m), hint: m === mesAtual ? 'atual' : undefined }))}
        />
        <InfoTip title="Como funciona o mês fiscal">
          Cada nota conta no mês da sua <strong className="font-semibold text-ink">competência</strong>. Notas emitidas até o dia {data.config.fechamentoDia} entram no mês anterior; em janeiro, o corte é o dia {data.config.fechamentoJaneiro}.
          <span className="mt-2 block text-muted">Ex.: nota de 03/12 conta em novembro.</span>
        </InfoTip>
        {demo && (
          <span className="ml-auto inline-flex items-center gap-2 rounded-full border border-line-strong px-3.5 py-2 text-[12px] text-ink-2">
            <span className="size-1.5 rounded-full bg-warning" />
            Despesas e saldo em caixa são exemplos
          </span>
        )}
      </div>

      <div className="grid grid-flow-row-dense grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        <UnidadesDonut rows={unidades} ano={ano} />
        <FaturamentoCard className="md:col-span-2" meses={meses} data={data} ano={ano} mes={mes} onSelect={setMes} unidade={unidade} onUnidade={setUnidade} />
        <MetaCard r={r} meses={mesesTodos} ano={ano} />

        <AtencaoCard r={r} proximos={proximos} today={data.today} onOpen={onOpenLancamentos} />
        <FluxoCard className="md:col-span-2" data={fluxo} today={data.today} saldo={data.config.saldo} r={r} clientes={clientes.clientes} />
        <RecebimentosCard items={proximos} today={data.today} total={r.aReceber} onOpen={onOpenLancamentos} />

        <EtapasCard rows={etapas} onOpen={onOpenLancamentos} />
        <ClientesCard {...clientes} ano={ano} />
        <DespesasCard rows={categorias} ano={ano} impostos={r.impostosAno} />
        <ProximosCard items={proximos} today={data.today} />
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- peças visuais

const full = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

/** Valor em destaque, sempre completo: "R$" pequeno e apagado, reais fortes, centavos apagados */
function Amount({ value, className, dim = 'text-muted' }: { value: number; className?: string; dim?: string }) {
  const parts = full.formatToParts(value);
  return (
    <span className={clsx('tabular font-display inline-flex items-baseline whitespace-nowrap leading-none', className)} aria-label={money(value)}>
      {parts.map((p, i) => {
        if (p.type === 'currency') return <span key={i} className={clsx('mr-[0.12em] self-start pt-[0.12em] text-[0.42em] font-semibold', dim)}>{p.value}</span>;
        if (p.type === 'literal') return null;
        if (p.type === 'decimal' || p.type === 'fraction') return <span key={i} className={dim}>{p.value}</span>;
        return <span key={i}>{p.value}</span>;
      })}
    </span>
  );
}

function Panel({ title, sub, action, className, children, tone = 'default' }: {
  title: ReactNode;
  sub?: ReactNode;
  action?: ReactNode;
  className?: string;
  children: ReactNode;
  tone?: 'default' | 'accent';
}) {
  return (
    <section className={clsx('flex min-w-0 flex-col gap-5 rounded-[26px] p-5 sm:p-6', tone === 'accent' ? 'bg-accent text-on-accent' : 'card', className)}>
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className={clsx('text-[17px] font-semibold tracking-tight', tone === 'accent' ? 'text-on-accent' : 'text-ink')}>{title}</h2>
          {sub && <p className={clsx('mt-0.5 text-[12.5px]', tone === 'accent' ? 'text-on-accent/65' : 'text-muted')}>{sub}</p>}
        </div>
        {action}
      </header>
      {children}
    </section>
  );
}

function OpenButton({ onClick, label, tone = 'default' }: { onClick: () => void; label: string; tone?: 'default' | 'accent' }) {
  return (
    <Hint label={label} align="end">
      <button type="button" onClick={onClick} className={clsx('icon-btn', tone === 'accent' && '!border-on-accent/25 !text-on-accent hover:!bg-on-accent/10')} aria-label={label}>
        <ArrowUpRight size={17} />
      </button>
    </Hint>
  );
}

function Chip({ children, tone = 'neutral' }: { children: ReactNode; tone?: 'neutral' | 'good' | 'bad' }) {
  return (
    <span
      className={clsx(
        'inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-[12px] font-semibold',
        tone === 'good' && 'bg-accent-soft text-accent-text',
        tone === 'bad' && 'bg-[color-mix(in_oklab,var(--critical)_14%,transparent)] text-critical-ink',
        tone === 'neutral' && 'border border-line-strong text-ink-2',
      )}
    >
      {children}
    </span>
  );
}

/** Bolinha de cor de cada unidade (DTR é listrada) */
function UnitDot({ u, size = 10 }: { u: Unidade; size?: number }) {
  return (
    <span
      aria-hidden
      className={clsx('inline-block shrink-0 rounded-full', u === 'DTR' && 'hatch border border-line-strong')}
      style={{ width: size, height: size, background: u === 'DTR' ? undefined : UNIDADE_META[u].cor }}
    />
  );
}

/** padrão listrado para gráficos SVG */
function useHatchId() {
  return `hatch-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
}
function HatchPattern({ id, color = 'var(--hatch)' }: { id: string; color?: string }) {
  return (
    <pattern id={id} width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
      <rect width="3" height="7" fill={color} />
    </pattern>
  );
}

type TipSwatch = 'accent' | 'hatch' | 'meta' | 'out' | 'line';
const SWATCH: Record<TipSwatch, ReactNode> = {
  accent: <span className="size-2.5 shrink-0 rounded-full bg-accent" />,
  hatch: <span className="hatch size-2.5 shrink-0 rounded-full border border-line-strong" />,
  meta: <span className="inline-block w-2.5 shrink-0 border-t-2 border-dashed border-[var(--series-meta)]" />,
  out: <span className="size-2.5 shrink-0 rounded-full bg-[var(--series-3)]" />,
  line: <span className="inline-block w-2.5 shrink-0 border-t-2 border-ink" />,
};

/** Cartão dos popups de hover (gráficos e listas) */
function TipCard({ title, tag, rows, footer }: {
  title: ReactNode;
  tag?: { label: string; tone: 'good' | 'bad' | 'neutral' };
  rows: Array<{ label: string; value: number; swatch: TipSwatch; sign?: '-' }>;
  footer?: ReactNode;
}) {
  return (
    <div className="pop-in w-[248px] rounded-2xl border border-line-strong bg-surface-2 p-3.5 shadow-2xl shadow-black/30">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[13px] font-semibold text-ink">{title}</span>
        {tag && (
          <span
            className={clsx(
              'rounded-full px-2 py-0.5 text-[10.5px] font-semibold',
              tag.tone === 'good' && 'bg-accent-soft text-accent-text',
              tag.tone === 'bad' && 'bg-[color-mix(in_oklab,var(--critical)_14%,transparent)] text-critical-ink',
              tag.tone === 'neutral' && 'bg-surface-3 text-ink-2',
            )}
          >
            {tag.label}
          </span>
        )}
      </div>
      <ul className="mt-2.5 flex flex-col gap-1.5">
        {rows.map((r) => (
          <li key={r.label} className="flex items-center gap-2 text-[12.5px]">
            {SWATCH[r.swatch]}
            <span className="text-muted">{r.label}</span>
            <span className="tabular ml-auto font-semibold text-ink">{r.sign ?? ''}{money(r.value)}</span>
          </li>
        ))}
      </ul>
      {footer && <div className="mt-3 border-t border-line pt-2.5 text-[12px] text-ink-2">{footer}</div>}
    </div>
  );
}

function FaturamentoTip({ active, payload }: { active?: boolean; payload?: Array<{ payload: { ym: string; faturado: number; aFaturar: number; meta: number } }> }) {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload;
  const pct = p.meta > 0 ? p.faturado / p.meta : null;
  const pctPrev = p.meta > 0 ? (p.faturado + p.aFaturar) / p.meta : null;
  return (
    <TipCard
      title={monthLabel(p.ym)}
      tag={pct == null ? undefined : pct >= 1 ? { label: 'Meta batida', tone: 'good' } : { label: `${percent(pct)} da meta`, tone: 'neutral' }}
      rows={[
        { label: 'Faturado', value: p.faturado, swatch: 'accent' },
        ...(p.aFaturar > 0 ? [{ label: 'A faturar', value: p.aFaturar, swatch: 'hatch' as const }] : []),
        ...(p.meta > 0 ? [{ label: 'Meta', value: p.meta, swatch: 'meta' as const }] : []),
      ]}
      footer={
        pct != null && (
          <>
            <div className="flex h-1.5 overflow-hidden rounded-full bg-surface-3">
              <span className="h-full rounded-full bg-accent" style={{ width: `${Math.min(100, pct * 100)}%` }} />
              <span className="hatch h-full" style={{ width: `${Math.max(0, Math.min(100, pctPrev! * 100) - Math.min(100, pct * 100))}%` }} />
            </div>
            <div className="mt-1.5 flex justify-between">
              <span>{p.aFaturar > 0 ? `Com o previsto: ${percent(pctPrev!)}` : 'Realizado'}</span>
              <span className="text-muted">clique para detalhar</span>
            </div>
          </>
        )
      }
    />
  );
}

function FluxoTip({ active, payload }: { active?: boolean; payload?: Array<{ payload: { ym: string; entradas: number; entradasPrevistas: number; saidas: number; saldo: number; realizado: boolean } }> }) {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload;
  const resultado = p.entradas + p.entradasPrevistas - p.saidas;
  return (
    <TipCard
      title={monthLabel(p.ym)}
      tag={p.realizado ? { label: 'Realizado', tone: 'neutral' } : { label: 'Projeção', tone: 'good' }}
      rows={[
        { label: 'Entradas', value: p.entradas, swatch: 'accent' },
        ...(p.entradasPrevistas > 0 ? [{ label: 'Previstas (a faturar)', value: p.entradasPrevistas, swatch: 'hatch' as const }] : []),
        { label: 'Saídas', value: p.saidas, swatch: 'out', sign: '-' },
      ]}
      footer={
        <div className="flex flex-col gap-1">
          <div className="flex justify-between">
            <span className="text-muted">Resultado do mês</span>
            <span className={clsx('tabular font-semibold', resultado >= 0 ? 'text-accent-text' : 'text-critical-ink')}>{resultado >= 0 ? '+' : '-'}{money(Math.abs(resultado))}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted">Saldo no fim do mês</span>
            <span className="tabular font-semibold text-ink">{money(p.saldo)}</span>
          </div>
        </div>
      }
    />
  );
}

/** Ícone de informação com explicação (abre no hover, no foco e no toque) */
function InfoTip({ title, children }: { title: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <span className="relative inline-flex" onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}>
      <button type="button" className="icon-btn !size-10" aria-label={title} aria-expanded={open} onClick={() => setOpen((o) => !o)} onBlur={() => setOpen(false)}>
        <Info size={16} />
      </button>
      {open && (
        <span role="tooltip" className="pop-in absolute left-1/2 top-full z-30 mt-2 w-72 -translate-x-1/2 rounded-2xl border border-line-strong bg-surface-2 p-4 shadow-2xl shadow-black/30 max-sm:left-auto max-sm:right-0 max-sm:translate-x-0">
          <span className="flex items-center gap-2 text-[13px] font-semibold text-ink">
            <span className="grid size-6 place-items-center rounded-full bg-accent-soft text-accent-text"><Info size={13} /></span>
            {title}
          </span>
          <span className="mt-2 block text-[12.5px] leading-relaxed text-ink-2">{children}</span>
        </span>
      )}
    </span>
  );
}

// ---------------------------------------------------------------- linha 1

function UnidadesDonut({ rows, ano }: { rows: ReturnType<typeof porUnidadeAno>; ano: number }) {
  const hatch = useHatchId();
  const [hover, setHover] = useState<Unidade | null>(null);
  const total = rows.reduce((a, u) => a + u.faturado, 0);
  const meta = rows.reduce((a, u) => a + u.meta, 0);
  const R = 74;
  const W = 22;
  const C = 2 * Math.PI * R;
  const gap = W + 8;
  let offset = 0;
  const segs = rows
    .filter((u) => u.faturado > 0)
    .map((u) => {
      const len = (u.faturado / Math.max(1, total)) * C;
      const seg = { u: u.unidade, dash: Math.max(0.5, len - gap), offset };
      offset += len;
      return seg;
    });
  const h = hover ? rows.find((u) => u.unidade === hover)! : null;
  return (
    <Panel title="Faturado por unidade" sub={`Notas emitidas em ${ano}`}>
      <Amount value={total} className="-mt-1 text-[28px] text-ink" />
      <div className="relative mx-auto aspect-square w-full max-w-[220px]" onMouseLeave={() => setHover(null)}>
        <svg viewBox="0 0 200 200" className="size-full -rotate-90" role="img" aria-label={rows.map((u) => `${u.unidade} ${money(u.faturado)}`).join(', ')}>
          <defs>
            <HatchPattern id={hatch} color="var(--ink-2)" />
          </defs>
          {segs.length === 0 && <circle cx="100" cy="100" r={R} fill="none" stroke="var(--surface-3)" strokeWidth={W} />}
          {segs.map((s) => (
            <circle
              key={s.u}
              cx="100"
              cy="100"
              r={R}
              fill="none"
              stroke={s.u === 'DTR' ? `url(#${hatch})` : UNIDADE_META[s.u].cor}
              strokeWidth={hover === s.u ? W + 6 : W}
              strokeLinecap="round"
              strokeDasharray={`${s.dash} ${C - s.dash}`}
              strokeDashoffset={-(s.offset + gap / 2)}
              className="cursor-pointer transition-[stroke-width,opacity] duration-150"
              opacity={hover && hover !== s.u ? 0.35 : 1}
              onMouseEnter={() => setHover(s.u)}
            />
          ))}
        </svg>
        <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
          {h ? (
            <div className="pop-in">
              <div className="flex items-center justify-center gap-1.5 text-[13px] font-semibold text-ink"><UnitDot u={h.unidade} /> {h.unidade}</div>
              <div className="font-display mt-1 text-[30px] leading-none text-ink">{percent(total ? h.faturado / total : 0)}</div>
              <div className="mt-1 text-[11.5px] text-muted">{h.meta ? `${percent(h.faturado / h.meta)} da meta` : 'do faturado'}</div>
            </div>
          ) : (
            <div>
              <div className="font-display text-[34px] leading-none text-ink">{percent(meta ? total / meta : 0)}</div>
              <div className="mt-1 text-[12px] text-muted">da meta anual</div>
            </div>
          )}
        </div>
      </div>
      <ul className="grid grid-cols-2 gap-x-4 gap-y-1">
        {rows.map((u) => (
          <li
            key={u.unidade}
            className={clsx('min-w-0 cursor-default rounded-xl px-2 py-1.5 transition-colors', hover === u.unidade && 'bg-surface-2')}
            onMouseEnter={() => setHover(u.unidade)}
            onMouseLeave={() => setHover(null)}
          >
            <div className="flex items-center gap-2 text-[13px] font-semibold text-ink">
              <UnitDot u={u.unidade} /> {u.unidade}
              <span className="ml-auto tabular text-[12px] font-medium text-muted">{percent(total ? u.faturado / total : 0)}</span>
            </div>
            <div className="tabular mt-0.5 pl-[18px] text-[12px] text-ink-2">{money(u.faturado)}</div>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

function MetaTick(props: { cx?: number; cy?: number; value?: number }) {
  const { cx, cy, value } = props;
  if (cx == null || cy == null || !value) return null;
  return <line x1={cx - 13} x2={cx + 13} y1={cy} y2={cy} stroke="var(--series-meta)" strokeWidth={2} strokeLinecap="round" strokeDasharray="3 3" />;
}

function FaturamentoCard({ className, meses, data, ano, mes, onSelect, unidade, onUnidade }: {
  className?: string;
  meses: ReturnType<typeof faturamentoAno>;
  data: OriginData;
  ano: number;
  mes: string;
  onSelect: (m: string) => void;
  unidade: Unidade | 'todas';
  onUnidade: (u: Unidade | 'todas') => void;
}) {
  const hatch = useHatchId();
  const atual = meses.find((m) => m.ym === mes);
  const prevYm = addMonthsYm(mes, -1);
  const prev = useMemo(() => {
    const u = unidade === 'todas' ? undefined : unidade;
    return (prevYm.startsWith(`${ano}-`) ? meses : faturamentoAno(data, ano - 1, u)).find((m) => m.ym === prevYm);
  }, [prevYm, ano, meses, data, unidade]);
  const delta = prev && prev.faturado > 0 && atual ? atual.faturado / prev.faturado - 1 : null;
  const pctMeta = atual && atual.meta > 0 ? atual.faturado / atual.meta : null;

  return (
    <Panel
      className={className}
      title="Faturamento mensal"
      sub="Por mês fiscal · clique numa barra para detalhar o mês"
      action={
        <div className="hidden overflow-x-auto sm:block">
          <Segmented size="sm" value={unidade} onChange={onUnidade} ariaLabel="Unidade" options={[{ value: 'todas' as const, label: 'Todas' }, ...UNIDADES.map((u) => ({ value: u, label: u }))]} />
        </div>
      }
    >
      <div className="-mt-1 overflow-x-auto sm:hidden">
        <Segmented size="sm" value={unidade} onChange={onUnidade} ariaLabel="Unidade" options={[{ value: 'todas' as const, label: 'Todas' }, ...UNIDADES.map((u) => ({ value: u, label: u }))]} />
      </div>
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div>
          <div className="text-[13px] font-medium text-muted">Faturado em {monthLabel(mes).toLowerCase()}</div>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <Amount value={atual?.faturado ?? 0} className="text-[32px] text-ink sm:text-[44px]" />
            {delta != null && (
              <Chip tone={delta >= 0 ? 'good' : 'bad'}>
                {delta >= 0 ? <ArrowUpRight size={13} /> : <ArrowDownRight size={13} />}
                {percent(Math.abs(delta))} vs {mon(prevYm).toLowerCase()}
              </Chip>
            )}
          </div>
        </div>
        <div className="flex flex-wrap gap-x-5 gap-y-1 text-[12px] text-ink-2">
          {pctMeta != null && (
            <span>
              meta do mês <strong className="tabular text-ink">{money(atual!.meta)}</strong> · {percent(pctMeta)}
            </span>
          )}
          {atual && atual.aFaturar > 0 && (
            <span>
              falta faturar <strong className="tabular text-ink">{money(atual.aFaturar)}</strong>
            </span>
          )}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-muted">
        <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-accent" /> Faturado</span>
        <span className="inline-flex items-center gap-1.5"><span className="hatch size-2.5 rounded-full border border-line-strong" /> A faturar</span>
        <span className="inline-flex items-center gap-1.5"><span className="inline-block w-3.5 border-t-2 border-dashed border-[var(--series-meta)]" /> Meta</span>
      </div>
      <div className="h-[250px]">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart
            data={meses}
            margin={{ top: 6, right: 4, bottom: 0, left: 0 }}
            barCategoryGap="30%"
            onClick={(s) => {
              const m = (s as { activeLabel?: string })?.activeLabel;
              if (m) onSelect(m);
            }}
            className="cursor-pointer"
          >
            <defs>
              <HatchPattern id={hatch} />
            </defs>
            <CartesianGrid vertical={false} stroke="var(--grid)" strokeDasharray="2 6" />
            <XAxis
              dataKey="ym"
              {...axisProps}
              interval="preserveStartEnd"
              minTickGap={6}
              tick={(t: { x?: string | number; y?: string | number; payload: { value: string } }) => (
                <text x={t.x} y={Number(t.y) + 14} textAnchor="middle" fontSize={11.5} fontWeight={t.payload.value === mes ? 700 : 500} fill={t.payload.value === mes ? 'var(--ink)' : 'var(--muted)'}>
                  {mon(t.payload.value)}
                </text>
              )}
            />
            <YAxis {...axisProps} tickFormatter={axisMoney} width={44} />
            <Tooltip
              cursor={{ fill: 'var(--surface-2)', radius: 12 } as object}
              content={(props) => <FaturamentoTip {...(props as object)} />}
            />
            <Bar dataKey="faturado" stackId="f" fill="var(--accent)" radius={[8, 8, 8, 8]} maxBarSize={34} isAnimationActive={false} />
            <Bar dataKey="aFaturar" stackId="f" fill={`url(#${hatch})`} stroke="var(--border-strong)" radius={[8, 8, 8, 8]} maxBarSize={34} isAnimationActive={false} />
            <Line dataKey="meta" stroke="none" dot={<MetaTick />} activeDot={false} isAnimationActive={false} legendType="none" />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </Panel>
  );
}

function MetaCard({ r, meses, ano }: { r: ReturnType<typeof resumo>; meses: ReturnType<typeof faturamentoAno>; ano: number }) {
  const pct = r.metaAno ? r.faturadoAno / r.metaAno : 0;
  const pctPrev = r.metaAno ? Math.min(1 - Math.min(1, pct), r.aFaturarAno / r.metaAno) : 0;
  const proj = r.faturadoAno + r.aFaturarAno;
  const ritmo = r.metaAteMes > 0 ? r.faturadoAno / r.metaAteMes : 0;
  const tri = [0, 1, 2, 3].map((q) => {
    const ms = meses.slice(q * 3, q * 3 + 3);
    return { q: q + 1, faturado: ms.reduce((a, m) => a + m.faturado, 0), aFaturar: ms.reduce((a, m) => a + m.aFaturar, 0), meta: ms.reduce((a, m) => a + m.meta, 0) };
  });
  return (
    <Panel title={`Meta ${ano}`} sub="Faturado contra a meta anual">
      <div>
        <Amount value={r.faturadoAno} className="text-[28px] text-ink" />
        <div className="tabular mt-1.5 text-[13px] text-muted">de {money(r.metaAno)}</div>
      </div>
      <div className="relative flex h-11 overflow-hidden rounded-full bg-surface-3" role="img" aria-label={`${percent(pct)} da meta faturado, mais ${money(r.aFaturarAno)} a faturar`}>
        <div className="flex h-full items-center justify-end rounded-full bg-accent pr-1.5" style={{ width: `max(${Math.min(100, pct * 100)}%, 52px)` }}>
          <span className="tabular grid h-8 min-w-11 place-items-center rounded-full bg-on-accent px-2 text-[12px] font-bold text-accent">{percent(pct)}</span>
        </div>
        <div className="hatch h-full" style={{ width: `${pctPrev * 100}%` }} />
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-2xl bg-surface-2 px-3.5 py-3">
          <div className="text-[11.5px] font-medium text-muted">Projeção do ano</div>
          <div className="tabular mt-0.5 text-[16px] font-semibold text-ink">{money(proj)}</div>
          <div className="text-[11.5px] text-muted">{percent(r.metaAno ? proj / r.metaAno : 0)} da meta</div>
        </div>
        <div className="rounded-2xl bg-surface-2 px-3.5 py-3">
          <div className="text-[11.5px] font-medium text-muted">Ritmo até {mon(r.mes).toLowerCase()}</div>
          <div className={clsx('tabular mt-0.5 text-[16px] font-semibold', ritmo >= 1 ? 'text-accent-text' : 'text-ink')}>{percent(ritmo)}</div>
          <div className="text-[11.5px] text-muted">da meta acumulada</div>
        </div>
      </div>
      <ul className="flex flex-col divide-y divide-[var(--border)]">
        {tri.map((t) => {
          const ok = t.meta > 0 && t.faturado >= t.meta;
          return (
            <li key={t.q} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
              <span className={clsx('grid size-9 shrink-0 place-items-center rounded-full text-[12px] font-bold', ok ? 'bg-accent text-on-accent' : 'bg-surface-3 text-ink')}>T{t.q}</span>
              <div className="min-w-0 flex-1">
                <div className="text-[13px] font-semibold text-ink">{t.meta ? percent(t.faturado / t.meta) : '—'} da meta</div>
                <div className="truncate text-[11.5px] text-muted">meta {money(t.meta)}{t.aFaturar > 0 ? ` · +${money(t.aFaturar)} a faturar` : ''}</div>
              </div>
              <span className="tabular shrink-0 text-[13.5px] font-semibold text-ink">{money(t.faturado)}</span>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

// ---------------------------------------------------------------- linha 2

function AtencaoCard({ r, proximos, today, onOpen }: { r: ReturnType<typeof resumo>; proximos: ReturnType<typeof proximosRecebimentos>; today: string; onOpen: () => void }) {
  const semana = proximos.filter((i) => i.prev >= today && i.prev <= addDays(today, 7));
  const itens: ReactNode[] = [];
  if (r.faturarAtrasadoQtd > 0)
    itens.push(
      <>
        <strong>{r.faturarAtrasadoQtd} parcelas</strong> passaram da data de faturamento, somando <strong>{money(r.faturarAtrasado)}</strong>.
      </>,
    );
  if (r.atrasadoQtd > 0)
    itens.push(
      <>
        <strong>{money(r.atrasado)}</strong> em recebimentos atrasados ({r.atrasadoQtd} {r.atrasadoQtd === 1 ? 'parcela' : 'parcelas'}).
      </>,
    );
  if (semana.length > 0)
    itens.push(
      <>
        <strong>{money(semana.reduce((a, i) => a + i.liq, 0))}</strong> previstos para entrar nos próximos 7 dias.
      </>,
    );
  if (r.opcional > 0)
    itens.push(
      <>
        <strong>{money(r.opcional)}</strong> em parcelas opcionais, ainda sem data.
      </>,
    );
  return (
    <Panel tone="accent" title={<span className="inline-flex items-center gap-2"><Sparkles size={17} /> Atenção hoje</span>} sub={fmtDate(today, "EEEE, d 'de' MMMM")} action={<OpenButton tone="accent" onClick={onOpen} label="Abrir lançamentos" />}>
      {itens.length === 0 ? (
        <p className="text-[22px] font-medium leading-snug tracking-tight">Tudo em dia: nada atrasado para faturar ou receber.</p>
      ) : (
        <>
          <p className="text-[22px] font-medium leading-snug tracking-tight [&_strong]:font-bold">{itens[0]}</p>
          {itens.length > 1 && (
            <ul className="mt-auto flex flex-col gap-2 text-[13px] leading-snug [&_strong]:font-bold">
              {itens.slice(1).map((t, i) => (
                <li key={i} className="flex gap-2 rounded-2xl bg-on-accent/[0.07] px-3 py-2.5">
                  <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-on-accent" />
                  <span>{t}</span>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </Panel>
  );
}

function FluxoCard({ className, data, today, saldo, r, clientes }: {
  className?: string;
  data: ReturnType<typeof fluxoCaixa>;
  today: string;
  saldo: OriginData['config']['saldo'];
  r: ReturnType<typeof resumo>;
  clientes: number;
}) {
  const hatch = useHatchId();
  const cur = today.slice(0, 7);
  const em3 = addMonthsYm(cur, 3);
  const saldo3 = data.find((f) => f.ym === em3)?.saldo;
  const rows = data.map((d) => ({
    ...d,
    saidasNeg: -d.saidas,
    saldoReal: d.ym <= cur ? d.saldo : null,
    saldoProj: d.ym >= cur ? d.saldo : null,
  }));
  const diff = saldo3 != null ? saldo3 - saldo.valor : 0;
  return (
    <Panel className={className} title="Fluxo de caixa" sub="6 meses realizados e 6 projetados · entradas líquidas e saídas">
      <div className="flex flex-col gap-5">
        <div className="flex flex-wrap items-end gap-x-8 gap-y-4">
          <div>
            <div className="text-[13px] font-medium text-muted">Saldo em caixa</div>
            <Amount value={saldo.valor} className="mt-2 text-[30px] text-ink sm:text-[36px]" />
            <div className="mt-1 text-[12px] text-muted">informado em {fmtDate(saldo.data)}{saldo.demo ? ' · exemplo' : ''}</div>
          </div>
          {saldo3 != null && (
            <div>
              <div className="text-[12px] text-muted">Projetado para {mon(em3).toLowerCase()}</div>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <span className="tabular text-[18px] font-semibold text-ink">{money(saldo3)}</span>
                <Chip tone={diff >= 0 ? 'good' : 'bad'}>
                  {diff >= 0 ? <ArrowUpRight size={13} /> : <ArrowDownRight size={13} />}
                  {money(Math.abs(diff))}
                </Chip>
              </div>
            </div>
          )}
          <div className="flex flex-wrap gap-2 sm:ml-auto">
            <Chip>{r.aReceberQtd} a receber</Chip>
            <Chip>{r.carteiraQtd} a faturar</Chip>
            <Chip>{clientes} clientes</Chip>
          </div>
        </div>
        <div className="min-w-0">
          <div className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-muted">
            <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-accent" /> Entradas</span>
            <span className="inline-flex items-center gap-1.5"><span className="hatch size-2.5 rounded-full border border-line-strong" /> Previstas (a faturar)</span>
            <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-full bg-[var(--series-3)]" /> Saídas</span>
            <span className="inline-flex items-center gap-1.5"><span className="inline-block w-3.5 border-t-2 border-ink" /> Saldo</span>
          </div>
          <div className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={rows} margin={{ top: 18, right: 6, bottom: 0, left: 0 }} stackOffset="sign" barCategoryGap="34%">
                <defs>
                  <HatchPattern id={hatch} />
                </defs>
                <CartesianGrid vertical={false} stroke="var(--grid)" strokeDasharray="2 6" />
                <XAxis
                  dataKey="ym"
                  {...axisProps}
                  interval="preserveStartEnd"
                  minTickGap={6}
                  tick={(t: { x?: string | number; y?: string | number; payload: { value: string } }) => (
                    <text x={t.x} y={Number(t.y) + 14} textAnchor="middle" fontSize={11.5} fontWeight={t.payload.value === cur ? 700 : 500} fill={t.payload.value === cur ? 'var(--ink)' : 'var(--muted)'}>
                      {t.payload.value === cur ? 'Hoje' : mon(t.payload.value)}
                    </text>
                  )}
                />
                <YAxis {...axisProps} tickFormatter={axisMoney} width={44} />
                <Tooltip
                  cursor={{ fill: 'var(--surface-2)', radius: 12 } as object}
                  content={(props) => <FluxoTip {...(props as object)} />}
                />
                <Bar dataKey="entradas" stackId="v" fill="var(--accent)" radius={[6, 6, 6, 6]} maxBarSize={18} isAnimationActive={false} />
                <Bar dataKey="entradasPrevistas" stackId="v" fill={`url(#${hatch})`} stroke="var(--border-strong)" radius={[6, 6, 6, 6]} maxBarSize={18} isAnimationActive={false} />
                <Bar dataKey="saidasNeg" stackId="v" fill="var(--series-3)" fillOpacity={0.55} radius={[6, 6, 6, 6]} maxBarSize={18} isAnimationActive={false} />
                <Line dataKey="saldoReal" type="monotone" stroke="var(--ink)" strokeWidth={2.5} dot={{ r: 3.5, fill: 'var(--surface)', stroke: 'var(--ink)', strokeWidth: 2 }} connectNulls={false} isAnimationActive={false} />
                <Line dataKey="saldoProj" type="monotone" stroke="var(--ink)" strokeWidth={2.5} strokeDasharray="5 6" dot={false} connectNulls={false} isAnimationActive={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </Panel>
  );
}

/** Recebimentos esperados por semana, em barras "equalizador" */
function RecebimentosCard({ items, today, total, onOpen }: { items: ReturnType<typeof proximosRecebimentos>; today: string; total: number; onOpen: () => void }) {
  const atrasado = items.filter((i) => i.prev < today);
  const cols = [
    { key: 'atr', label: 'Atr.', start: '', valor: atrasado.reduce((a, i) => a + i.liq, 0), qtd: atrasado.length, late: true },
    ...Array.from({ length: 7 }, (_, w) => {
      const start = addDays(today, w * 7);
      const end = addDays(today, w * 7 + 6);
      const its = items.filter((i) => i.prev >= start && i.prev <= end);
      return { key: start, label: fmtDate(start, 'dd/MM'), start, valor: its.reduce((a, i) => a + i.liq, 0), qtd: its.length, late: false };
    }),
  ];
  const max = Math.max(1, ...cols.map((c) => c.valor));
  const SEG = 12;
  const prox30 = items.filter((i) => i.prev >= today && i.prev <= addDays(today, 30)).reduce((a, i) => a + i.liq, 0);
  const [hover, setHover] = useState<number | null>(null);
  const hc = hover == null ? null : cols[hover];
  return (
    <Panel title="A receber" sub="Notas emitidas aguardando pagamento (líquido)" action={<OpenButton onClick={onOpen} label="Ver recebimentos" />}>
      <div className="flex flex-wrap items-center gap-3">
        <Amount value={total} className="text-[28px] text-ink" />
        {atrasado.length > 0 && <Chip tone="bad">{money(cols[0].valor)} atrasado</Chip>}
      </div>
      <div className="relative flex flex-1 items-end justify-between gap-1.5" onMouseLeave={() => setHover(null)} role="img" aria-label={cols.map((c) => `${c.late ? 'atrasado' : `semana de ${c.label}`}: ${money(c.valor)}`).join('; ')}>
        {cols.map((c) => {
          const lit = c.valor > 0 ? Math.max(1, Math.round((c.valor / max) * SEG)) : 0;
          return (
            <div key={c.key} className={clsx('flex min-w-0 flex-1 cursor-default flex-col items-center gap-2 transition-opacity', hover != null && hover !== cols.indexOf(c) && 'opacity-40')} onMouseEnter={() => setHover(cols.indexOf(c))}>
              <div className="flex w-full flex-col-reverse gap-[3px]">
                {Array.from({ length: SEG }, (_, i) => (
                  <span key={i} className={clsx('h-[7px] w-full rounded-full', i < lit ? (c.late ? 'bg-critical' : 'bg-accent') : 'bg-surface-3')} />
                ))}
              </div>
              <span className={clsx('text-[10.5px] font-medium', c.late ? 'text-critical-ink' : 'text-muted')}>{c.label}</span>
            </div>
          );
        })}
        {hc && (
          <div className="pointer-events-none absolute bottom-full z-20 mb-2" style={hover! < 4 ? { left: `${(hover! / cols.length) * 100}%` } : { right: `${((cols.length - hover! - 1) / cols.length) * 100}%` }}>
            <TipCard
              title={hc.late ? 'Recebimentos atrasados' : `Semana de ${hc.label} a ${fmtDate(addDays(hc.start, 6), 'dd/MM')}`}
              tag={hc.late ? { label: 'Atrasado', tone: 'bad' } : { label: `${hc.qtd} ${hc.qtd === 1 ? 'parcela' : 'parcelas'}`, tone: 'neutral' }}
              rows={[{ label: 'Valor líquido', value: hc.valor, swatch: hc.late ? 'out' : 'accent' }]}
              footer={hc.late ? `${hc.qtd} ${hc.qtd === 1 ? 'parcela passou' : 'parcelas passaram'} da data prevista de pagamento.` : hc.qtd === 0 ? 'Nenhum recebimento previsto.' : `${percent(total ? hc.valor / total : 0)} do total a receber.`}
            />
          </div>
        )}
      </div>
      <div className="flex items-center justify-between rounded-2xl bg-surface-2 px-3.5 py-3 text-[12.5px]">
        <span className="text-muted">Próximos 30 dias</span>
        <span className="tabular font-semibold text-ink">{money(prox30)}</span>
      </div>
    </Panel>
  );
}

// ---------------------------------------------------------------- linha 3: listas

function ListRow({ icon, title, sub, value, valueSub }: { icon: ReactNode; title: ReactNode; sub?: ReactNode; value: ReactNode; valueSub?: ReactNode }) {
  return (
    <li className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
      {icon}
      <div className="min-w-0 flex-1">
        <div className="truncate text-[13.5px] font-semibold text-ink">{title}</div>
        {sub && <div className="truncate text-[12px] text-muted">{sub}</div>}
      </div>
      <div className="shrink-0 text-right">
        <div className="tabular text-[13.5px] font-semibold text-ink">{value}</div>
        {valueSub && <div className="tabular text-[11.5px] text-muted">{valueSub}</div>}
      </div>
    </li>
  );
}

const Bubble = ({ children, tone = 'neutral' }: { children: ReactNode; tone?: 'neutral' | 'accent' | 'warn' }) => (
  <span
    aria-hidden
    className={clsx(
      'grid size-10 shrink-0 place-items-center rounded-full text-[12px] font-bold',
      tone === 'accent' && 'bg-accent text-on-accent',
      tone === 'warn' && 'border border-dashed border-line-strong text-ink-2',
      tone === 'neutral' && 'bg-surface-3 text-ink',
    )}
  >
    {children}
  </span>
);

const ETAPA_ICON: Record<string, ReactNode> = {
  Entrega: <PackageCheck size={17} />,
  'Data certa': <CalendarCheck size={17} />,
  'Aguardando PO': <FileClock size={17} />,
  'Aguardando contrato': <FileSignature size={17} />,
  'Aguardando KO': <Flag size={17} />,
};
const DEPENDE_CLIENTE = new Set(['Aguardando PO', 'Aguardando contrato', 'Aguardando KO']);

function EtapasCard({ rows, onOpen }: { rows: ReturnType<typeof porEtapa>; onOpen: () => void }) {
  const total = rows.reduce((a, r) => a + r.valor, 0);
  return (
    <Panel title="Carteira a faturar" sub={`${money(total)} por etapa do projeto`} action={<OpenButton onClick={onOpen} label="Ver parcelas a faturar" />}>
      <ul className="flex flex-col divide-y divide-[var(--border)]">
        {rows.map((r) => (
          <ListRow
            key={r.etapa}
            icon={<Bubble tone={DEPENDE_CLIENTE.has(r.etapa) ? 'warn' : r.etapa === 'Data certa' ? 'accent' : 'neutral'}>{ETAPA_ICON[r.etapa] ?? <Circle size={15} />}</Bubble>}
            title={r.etapa}
            sub={`${r.qtd} ${r.qtd === 1 ? 'parcela' : 'parcelas'}${DEPENDE_CLIENTE.has(r.etapa) ? ' · depende do cliente' : ''}`}
            value={money(r.valor)}
            valueSub={percent(total ? r.valor / total : 0)}
          />
        ))}
        {rows.length === 0 && <li className="py-6 text-center text-[13px] text-muted">Nenhuma parcela a faturar.</li>}
      </ul>
    </Panel>
  );
}

function ClientesCard({ top, total, clientes, top5, ano }: ReturnType<typeof topClientes> & { ano: number }) {
  return (
    <Panel title="Maiores clientes" sub={`${ano} · top 5 = ${percent(total ? top5 / total : 0)} de ${clientes} clientes`}>
      <ul className="flex flex-col divide-y divide-[var(--border)]">
        {top.slice(0, 6).map((c, i) => (
          <ListRow
            key={c.cliente}
            icon={<Bubble tone={i === 0 ? 'accent' : 'neutral'}>{i + 1}</Bubble>}
            title={c.cliente}
            sub={`${c.projetos} ${c.projetos === 1 ? 'projeto' : 'projetos'}${c.aFaturar > 0 ? ` · ${money(c.aFaturar)} a faturar` : ''}`}
            value={money(c.total)}
            valueSub={percent(total ? c.total / total : 0)}
          />
        ))}
      </ul>
    </Panel>
  );
}

function DespesasCard({ rows, ano, impostos }: { rows: ReturnType<typeof despesasPorCategoria>; ano: number; impostos: number }) {
  const total = rows.reduce((a, r) => a + r.valor, 0);
  const max = Math.max(1, rows[0]?.valor ?? 1);
  return (
    <Panel title="Para onde vai o dinheiro" sub={`Despesas pagas em ${ano} · ${money(total)} + ${money(impostos)} de impostos`}>
      <ul className="flex flex-col gap-3.5">
        {rows.slice(0, 6).map((r, i) => (
          <li key={r.categoria}>
            <div className="flex items-baseline justify-between gap-2 text-[13.5px]">
              <span className="truncate font-semibold text-ink">{r.categoria}</span>
              <span className="tabular shrink-0 text-muted">
                <span className="font-semibold text-ink">-{money(r.valor)}</span> · {percent(total ? r.valor / total : 0)}
              </span>
            </div>
            <div className="mt-1.5 flex h-2 overflow-hidden rounded-full bg-surface-3">
              <span className={clsx('h-full rounded-full', i === 0 ? 'bg-accent' : 'bg-ink-2')} style={{ width: `${(r.valor / max) * 100}%` }} />
            </div>
          </li>
        ))}
        {rows.length === 0 && <li className="py-6 text-center text-[13px] text-muted">Nenhuma despesa lançada no período.</li>}
      </ul>
    </Panel>
  );
}

function ProximosCard({ items, today }: { items: ReturnType<typeof proximosRecebimentos>; today: string }) {
  const lista = [...items.filter((i) => i.prev < today).slice(0, 2), ...items.filter((i) => i.prev >= today)].slice(0, 6);
  return (
    <Panel title="Próximos recebimentos" sub="Por data prevista de pagamento">
      <ul className="flex flex-col divide-y divide-[var(--border)]">
        {lista.map(({ p, prev, liq }) => {
          const late = prev < today;
          return (
            <ListRow
              key={p.id}
              icon={
                <span className={clsx('grid size-10 shrink-0 place-items-center rounded-full text-center leading-none', late ? 'bg-[color-mix(in_oklab,var(--critical)_16%,transparent)] text-critical-ink' : 'bg-surface-3 text-ink')}>
                  <span>
                    <span className="block text-[13px] font-bold">{prev.slice(8, 10)}</span>
                    <span className="block text-[9px] font-semibold uppercase">{fmtDate(prev, 'MMM')}</span>
                  </span>
                </span>
              }
              title={p.cliente}
              sub={`${p.projeto} · ${p.parcela}`}
              value={money(liq)}
              valueSub={late ? <span className="text-critical-ink">atrasado</span> : undefined}
            />
          );
        })}
        {lista.length === 0 && <li className="py-6 text-center text-[13px] text-muted">Nada a receber.</li>}
      </ul>
    </Panel>
  );
}
