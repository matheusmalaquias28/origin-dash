/**
 * Tela do financeiro: lançar e manter as parcelas (como na planilha), faturar (NF), dar baixa no
 * recebimento, lançar despesas, importar a planilha e ajustar saldo e metas.
 */
import clsx from 'clsx';
import { AlertTriangle, CheckCircle2, Download, FileSpreadsheet, FileText, Pencil, Plus, Search, Trash2, Upload, Wallet } from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import type { AgentContext } from '../agent/AgentWidget';
import { Checkbox, Combobox, DateInput, MoneyInput, Segmented, Select } from '../components/controls';
import { Badge } from '../components/ui';
import { fmtDate, money, percent } from '../lib/format';
import { addDays, endOfMonth } from '../lib/period';
import { Button, Field, Modal } from './Modal';
import { lerPlanilha, type LinhaImportada } from './importXlsx';
import { ETAPAS, liquido, mesFiscal, previsaoRecebimento, SITUACAO_META, situacao, UNIDADES, type Situacao } from './metrics';
import type { Despesa, Linha, OriginData, Parcela } from './types';
import { LINHAS } from './types';
import type { OriginApi } from './useOrigin';

type Aba = 'parcelas' | 'despesas' | 'ajustes';
type Fila = 'todas' | 'faturar_mes' | 'faturar_atrasado' | 'receber_7' | 'atrasado' | Situacao;

export function LancamentosPage({ api, data, onAgentContext }: { api: OriginApi; data: OriginData; onAgentContext: (c: AgentContext) => void }) {
  const [aba, setAba] = useState<Aba>('parcelas');
  const [fila, setFila] = useState<Fila>('todas');
  const t = data.today;

  const filas = useMemo(() => {
    const fimMes = endOfMonth(t);
    const em7 = addDays(t, 7);
    const c = { faturar_mes: [0, 0], faturar_atrasado: [0, 0], receber_7: [0, 0], atrasado: [0, 0] } as Record<string, [number, number]>;
    for (const p of data.parcelas) {
      const s = situacao(p, t);
      const inc = (k: string, v: number) => ((c[k][0] += 1), (c[k][1] += v));
      if ((s === 'a_faturar' && p.faturamento! <= fimMes) || s === 'faturar_atrasado') inc('faturar_mes', p.valor);
      if (s === 'faturar_atrasado') inc('faturar_atrasado', p.valor);
      if (s === 'a_receber' && previsaoRecebimento(p)! <= em7) inc('receber_7', liquido(p, data.config));
      if (s === 'atrasado') inc('atrasado', liquido(p, data.config));
    }
    return c;
  }, [data, t]);

  useEffect(() => {
    onAgentContext({
      page: 'lancamentos',
      data: {
        hoje: t,
        filas: Object.fromEntries(Object.entries(filas).map(([k, [qtd, valor]]) => [k, { qtd, valor }])),
        faturamentoAtrasado: data.parcelas.filter((p) => situacao(p, t) === 'faturar_atrasado').map((p) => ({ cliente: p.cliente, projeto: p.projeto, parcela: p.parcela, valor: p.valor, faturamentoPrevisto: p.faturamento, etapa: p.etapa })),
        recebimentosAtrasados: data.parcelas.filter((p) => situacao(p, t) === 'atrasado').map((p) => ({ cliente: p.cliente, projeto: p.projeto, nf: p.nf, valorLiquido: liquido(p, data.config), previsao: previsaoRecebimento(p) })),
        aguardandoClientes: data.parcelas.filter((p) => p.status === 'a_faturar' && /aguardando/i.test(p.etapa ?? '')).map((p) => ({ cliente: p.cliente, projeto: p.projeto, etapa: p.etapa, valor: p.valor })),
      },
    });
  }, [onAgentContext, data, t, filas]);

  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <FilaCard active={fila === 'faturar_mes'} onClick={() => { setAba('parcelas'); setFila(fila === 'faturar_mes' ? 'todas' : 'faturar_mes'); }} icon={<FileText size={17} />} label="Faturar até o fim do mês" qtd={filas.faturar_mes[0]} valor={filas.faturar_mes[1]} />
        <FilaCard active={fila === 'faturar_atrasado'} onClick={() => { setAba('parcelas'); setFila(fila === 'faturar_atrasado' ? 'todas' : 'faturar_atrasado'); }} icon={<AlertTriangle size={17} />} label="Faturamento atrasado" qtd={filas.faturar_atrasado[0]} valor={filas.faturar_atrasado[1]} alert />
        <FilaCard active={fila === 'receber_7'} onClick={() => { setAba('parcelas'); setFila(fila === 'receber_7' ? 'todas' : 'receber_7'); }} icon={<Wallet size={17} />} label="Receber em 7 dias (líquido)" qtd={filas.receber_7[0]} valor={filas.receber_7[1]} />
        <FilaCard active={fila === 'atrasado'} onClick={() => { setAba('parcelas'); setFila(fila === 'atrasado' ? 'todas' : 'atrasado'); }} icon={<AlertTriangle size={17} />} label="Recebimento atrasado" qtd={filas.atrasado[0]} valor={filas.atrasado[1]} alert />
      </div>

      <div className="-mx-1 overflow-x-auto px-1">
        <Segmented value={aba} onChange={setAba} ariaLabel="Seção" options={[{ value: 'parcelas', label: 'Parcelas' }, { value: 'despesas', label: 'Despesas' }, { value: 'ajustes', label: 'Saldo e metas' }]} />
      </div>

      {aba === 'parcelas' && <Parcelas api={api} data={data} fila={fila} setFila={setFila} />}
      {aba === 'despesas' && <Despesas api={api} data={data} />}
      {aba === 'ajustes' && <Ajustes api={api} data={data} />}
    </div>
  );
}

function FilaCard({ icon, label, qtd, valor, active, onClick, alert }: { icon: ReactNode; label: string; qtd: number; valor: number; active: boolean; onClick: () => void; alert?: boolean }) {
  const hot = alert && qtd > 0;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={clsx(
        'flex min-w-0 flex-col gap-4 rounded-[24px] p-4 text-left transition-colors sm:p-5',
        active ? 'bg-accent text-on-accent' : 'card hover:border-line-strong',
      )}
    >
      <span className="flex items-center justify-between gap-2">
        <span
          className={clsx(
            'grid size-9 shrink-0 place-items-center rounded-full',
            active ? 'bg-on-accent/10' : hot ? 'bg-[color-mix(in_oklab,var(--critical)_16%,transparent)] text-critical-ink' : 'bg-surface-3 text-ink',
          )}
        >
          {icon}
        </span>
        <span className={clsx('tabular rounded-full px-2.5 py-0.5 text-[12px] font-semibold', active ? 'bg-on-accent/10' : 'border border-line-strong text-ink-2')}>{qtd}</span>
      </span>
      <span className="min-w-0">
        <span className={clsx('tabular block truncate text-[24px] font-medium leading-tight tracking-tight sm:text-[28px]', active ? 'text-on-accent' : 'text-ink')}>{money(valor)}</span>
        <span className={clsx('mt-0.5 block text-[12px] font-medium leading-snug', active ? 'text-on-accent/70' : 'text-muted')}>{label}</span>
      </span>
    </button>
  );
}

// ---------------------------------------------------------------- parcelas

/** Select com o mesmo visual dos campos de formulário */
const FIELD_BTN = '!h-[42px] !rounded-[14px] !border-line-strong !bg-surface-2';

const PAGE = 60;
const PRIORIDADE: Record<Situacao, number> = { faturar_atrasado: 0, atrasado: 1, a_faturar: 2, a_receber: 3, opcional: 4, recebido: 5, cancelado: 6 };

function Parcelas({ api, data, fila, setFila }: { api: OriginApi; data: OriginData; fila: Fila; setFila: (f: Fila) => void }) {
  const t = data.today;
  const [q, setQ] = useState('');
  const [empresa, setEmpresa] = useState('todas');
  const [frente, setFrente] = useState('todas');
  const [limit, setLimit] = useState(PAGE);
  const [edit, setEdit] = useState<Partial<Parcela> | null>(null);
  const [faturar, setFaturar] = useState<Parcela | null>(null);
  const [baixa, setBaixa] = useState<Parcela | null>(null);
  const [importOpen, setImportOpen] = useState(false);

  const empresas = useMemo(() => [...new Set(data.parcelas.map((p) => p.empresa))].sort(), [data.parcelas]);
  const frentes = useMemo(() => [...new Set(data.parcelas.map((p) => p.frente))].sort(), [data.parcelas]);

  const rows = useMemo(() => {
    const term = q.trim().toLowerCase();
    const fimMes = endOfMonth(t);
    const em7 = addDays(t, 7);
    return data.parcelas
      .map((p) => ({ p, s: situacao(p, t), prev: previsaoRecebimento(p) }))
      .filter(({ p, s, prev }) => {
        if (term && !`${p.cliente} ${p.projeto} ${p.nf ?? ''}`.toLowerCase().includes(term)) return false;
        if (empresa !== 'todas' && p.empresa !== empresa) return false;
        if (frente !== 'todas' && p.frente !== frente) return false;
        switch (fila) {
          case 'todas': return true;
          case 'faturar_mes': return (s === 'a_faturar' && p.faturamento! <= fimMes) || s === 'faturar_atrasado';
          case 'receber_7': return s === 'a_receber' && prev! <= em7;
          default: return s === fila;
        }
      })
      // o que pede ação primeiro: atrasos, depois o que vem a seguir; recebidas (mais recentes primeiro) e canceladas no fim
      .sort((a, b) => {
        const d = PRIORIDADE[a.s] - PRIORIDADE[b.s];
        if (d) return d;
        const ka = a.s === 'a_receber' || a.s === 'atrasado' ? a.prev! : a.s === 'recebido' ? a.p.recebimento! : a.p.faturamento ?? '9999';
        const kb = b.s === 'a_receber' || b.s === 'atrasado' ? b.prev! : b.s === 'recebido' ? b.p.recebimento! : b.p.faturamento ?? '9999';
        return a.s === 'recebido' ? kb.localeCompare(ka) : ka.localeCompare(kb);
      });
  }, [data.parcelas, q, empresa, frente, fila, t]);
  const total = rows.reduce((a, r) => a + r.p.valor, 0);

  const exportCsv = () => {
    const head = ['Frente', 'Cliente', 'Aceite', 'Projeto', 'Parcela', 'Status', 'Etapa', 'Invoice', 'Valor', 'Líquido', 'Faturamento', 'Mês fiscal', 'Prazo (dias)', 'Previsão recebimento', 'Recebimento', 'NF', 'Empresa', 'Situação'];
    const lines = rows.map(({ p, s, prev }) => [
      p.frente, p.cliente, p.aceite ?? '', p.projeto, p.parcela, p.status, p.etapa ?? '', p.invoice ? 'Sim' : 'Não', p.valor.toFixed(2).replace('.', ','), liquido(p, data.config).toFixed(2).replace('.', ','),
      p.faturamento ?? (p.opcional ? 'OPCIONAL' : ''), p.faturamento ? mesFiscal(p.faturamento, data.config) : '', p.prazoDias, prev ?? '', p.recebimento ?? '', p.nf ?? '', p.empresa, SITUACAO_META[s].label,
    ]);
    const csv = [head, ...lines].map((l) => l.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(';')).join('\r\n');
    const url = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: `parcelas-${t}.csv` });
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section className="card flex min-w-0 flex-col">
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-5 py-4">
        <div className="relative min-w-[220px] flex-1">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar cliente, projeto ou NF" className="field !pl-9" aria-label="Buscar" />
        </div>
        <Select size="sm" value={fila} onChange={setFila} ariaLabel="Situação" className="w-[210px]" options={[
          { value: 'todas', label: 'Todas as situações' },
          { value: 'faturar_mes', label: 'Faturar até o fim do mês' },
          { value: 'receber_7', label: 'Receber em 7 dias' },
          ...(Object.keys(SITUACAO_META) as Situacao[]).map((s) => ({ value: s as Fila, label: SITUACAO_META[s].label })),
        ]} />
        <Select size="sm" value={empresa} onChange={setEmpresa} ariaLabel="Empresa" className="w-[150px]" options={[{ value: 'todas', label: 'Todas empresas' }, ...empresas.map((e) => ({ value: e, label: e }))]} />
        <Select size="sm" value={frente} onChange={setFrente} ariaLabel="Frente" className="w-[130px]" options={[{ value: 'todas', label: 'Todas frentes' }, ...frentes.map((e) => ({ value: e, label: e }))]} />
        <div className="ml-auto flex flex-wrap gap-2">
          <Button onClick={() => setImportOpen(true)}><Upload size={15} /> Importar planilha</Button>
          <Button onClick={exportCsv}><Download size={15} /> CSV</Button>
          <Button variant="primary" onClick={() => setEdit({ status: 'a_faturar', prazoDias: 30, empresa: empresas[0] ?? 'EMPRESA A', frente: 'HE', parcela: '1/1', invoice: false, rateio: {} })}><Plus size={15} /> Nova parcela</Button>
        </div>
      </div>
      <div className="flex items-center justify-between px-5 py-2.5 text-[12px] text-muted">
        <span>{rows.length} parcelas · {money(total)}</span>
        {fila !== 'todas' && <button type="button" className="font-semibold text-accent-text hover:underline" onClick={() => setFila('todas')}>limpar filtro</button>}
      </div>
      <ul className="flex flex-col divide-y divide-[var(--border)] border-t border-line md:hidden">
        {rows.slice(0, limit).map(({ p, s, prev }) => (
          <li key={p.id} className="flex flex-col gap-2.5 px-5 py-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="truncate text-[14px] font-semibold text-ink">{p.cliente}</div>
                <div className="truncate text-[12px] text-muted">{p.projeto} · {p.parcela} · {p.frente}</div>
              </div>
              <div className="shrink-0 text-right">
                <div className="tabular text-[14px] font-semibold text-ink">{money(p.valor)}</div>
                <div className="text-[11px] text-muted">{p.invoice ? 'invoice' : `líq. ${money(liquido(p, data.config))}`}</div>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-[12px] text-ink-2">
              <Badge tone={SITUACAO_META[s].tone}>{SITUACAO_META[s].label}</Badge>
              <span>
                {p.recebimento ? `recebido ${fmtDate(p.recebimento)}` : prev ? `prev. ${fmtDate(prev)}` : p.faturamento ? `faturar ${fmtDate(p.faturamento)}` : p.opcional ? 'opcional' : '—'}
              </span>
              <div className="ml-auto flex gap-1.5">
                {p.status === 'a_faturar' && <SmallBtn onClick={() => setFaturar(p)}>Faturar</SmallBtn>}
                {p.status === 'faturado' && !p.recebimento && <SmallBtn onClick={() => setBaixa(p)}>Dar baixa</SmallBtn>}
                <button type="button" onClick={() => setEdit(p)} className="grid size-8 place-items-center rounded-full border border-line-strong text-muted hover:text-ink" aria-label="Editar" title="Editar">
                  <Pencil size={14} />
                </button>
              </div>
            </div>
          </li>
        ))}
        {rows.length === 0 && <li className="py-10 text-center text-[13px] text-muted">Nenhuma parcela com esses filtros.</li>}
      </ul>
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full min-w-[1080px] text-[13px]">
          <thead>
            <tr className="border-y border-line text-left">
              {['Cliente / projeto', 'Parcela', 'Frente', 'Etapa', 'Valor', 'Faturamento', 'NF', 'Recebimento', 'Situação', ''].map((h, i) => (
                <th key={i} className={clsx('eyebrow px-3 py-2.5 first:pl-5 last:pr-5', i === 4 && 'text-right')}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="tabular">
            {rows.slice(0, limit).map(({ p, s, prev }) => (
              <tr key={p.id} className="border-b border-line last:border-0 hover:bg-surface-2">
                <td className="max-w-[280px] py-2.5 pl-5 pr-3">
                  <div className="truncate font-semibold text-ink">{p.cliente}</div>
                  <div className="truncate text-[12px] text-muted" title={p.projeto}>{p.projeto}</div>
                </td>
                <td className="px-3 text-ink-2">{p.parcela}</td>
                <td className="px-3 text-ink-2">{p.frente}</td>
                <td className="max-w-[150px] truncate px-3 text-ink-2">{p.etapa ?? '—'}</td>
                <td className="px-3 text-right">
                  <div className="font-semibold text-ink">{money(p.valor)}</div>
                  <div className="text-[11px] text-muted">{p.invoice ? 'invoice' : `líq. ${money(liquido(p, data.config))}`}</div>
                </td>
                <td className="px-3 text-ink-2">
                  {p.faturamento ? fmtDate(p.faturamento) : p.opcional ? 'opcional' : '—'}
                  {p.faturamento && <div className="text-[11px] text-muted">comp. {mesFiscal(p.faturamento, data.config).split('-').reverse().join('/')}</div>}
                </td>
                <td className="px-3 text-ink-2">{p.nf ?? '—'}<div className="text-[11px] text-muted">{p.empresa}</div></td>
                <td className="px-3 text-ink-2">
                  {p.recebimento ? fmtDate(p.recebimento) : prev ? <span>prev. {fmtDate(prev)}</span> : '—'}
                  <div className="text-[11px] text-muted">{p.prazoDias} dias</div>
                </td>
                <td className="px-3"><Badge tone={SITUACAO_META[s].tone}>{SITUACAO_META[s].label}</Badge></td>
                <td className="py-2 pl-3 pr-5">
                  <div className="flex justify-end gap-1.5">
                    {p.status === 'a_faturar' && <SmallBtn onClick={() => setFaturar(p)}>Faturar</SmallBtn>}
                    {p.status === 'faturado' && !p.recebimento && <SmallBtn onClick={() => setBaixa(p)}>Dar baixa</SmallBtn>}
                    <button type="button" onClick={() => setEdit(p)} className="grid size-8 place-items-center rounded-full text-muted hover:bg-surface-3 hover:text-ink" aria-label="Editar" title="Editar">
                      <Pencil size={14} />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr><td colSpan={10} className="py-10 text-center text-muted">Nenhuma parcela com esses filtros.</td></tr>
            )}
          </tbody>
        </table>
      </div>
      {rows.length > limit && (
        <div className="border-t border-line p-3 text-center">
          <Button onClick={() => setLimit((l) => l + PAGE)}>Mostrar mais ({rows.length - limit})</Button>
        </div>
      )}

      {edit && <ParcelaForm initial={edit} data={data} onClose={() => setEdit(null)} onSave={api.saveParcela} onDelete={api.deleteParcela} />}
      {faturar && <FaturarDialog p={faturar} today={t} onClose={() => setFaturar(null)} onSave={api.saveParcela} />}
      {baixa && <BaixaDialog p={baixa} today={t} liq={liquido(baixa, data.config)} onClose={() => setBaixa(null)} onSave={api.saveParcela} />}
      {importOpen && <ImportDialog onClose={() => setImportOpen(false)} onImport={api.importParcelas} />}
    </section>
  );
}

function SmallBtn({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="h-8 whitespace-nowrap rounded-full bg-accent-soft px-3 text-[12px] font-semibold text-accent-text hover:bg-accent hover:text-on-accent">
      {children}
    </button>
  );
}

function useSubmit(fn: () => Promise<unknown>, onDone: () => void) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (e?: FormEvent) => {
    e?.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await fn();
      onDone();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, run };
}

function FaturarDialog({ p, today, onClose, onSave }: { p: Parcela; today: string; onClose: () => void; onSave: OriginApi['saveParcela'] }) {
  const [nf, setNf] = useState(p.nf ?? '');
  const [data, setData] = useState(today);
  const { busy, error, run } = useSubmit(() => onSave({ ...p, status: 'faturado', nf: nf || null, faturamento: data }), onClose);
  return (
    <Modal title="Registrar faturamento" subtitle={`${p.cliente} · ${p.projeto} · ${p.parcela}`} onClose={onClose}
      footer={<><Button onClick={onClose}>Cancelar</Button><Button variant="primary" onClick={() => void run()} disabled={busy || !data}>{busy ? 'Salvando…' : 'Marcar como faturado'}</Button></>}>
      <form onSubmit={run} className="grid gap-4">
        <div className="rounded-xl bg-surface-2 px-4 py-3 text-[13px] text-ink-2">Valor da parcela: <strong className="text-ink">{money(p.valor)}</strong> · prazo de {p.prazoDias} dias</div>
        <Field label="Data de faturamento"><DateInput value={data} onChange={(v) => setData(v ?? '')} required /></Field>
        <Field label={p.invoice ? 'Número da invoice / nota de débito' : 'Número da nota fiscal'}><input className="field" value={nf} onChange={(e) => setNf(e.target.value)} placeholder="ex.: 2954" /></Field>
        {data && <p className="text-[12px] text-muted">Previsão de recebimento: {fmtDate(addDays(data, p.prazoDias))}</p>}
        {error && <p role="alert" className="text-[13px] text-critical-ink">{error}</p>}
      </form>
    </Modal>
  );
}

function BaixaDialog({ p, today, liq, onClose, onSave }: { p: Parcela; today: string; liq: number; onClose: () => void; onSave: OriginApi['saveParcela'] }) {
  const [data, setData] = useState(today);
  const { busy, error, run } = useSubmit(() => onSave({ ...p, recebimento: data }), onClose);
  return (
    <Modal title="Registrar recebimento" subtitle={`${p.cliente} · NF ${p.nf ?? '—'}`} onClose={onClose}
      footer={<><Button onClick={onClose}>Cancelar</Button><Button variant="primary" onClick={() => void run()} disabled={busy || !data}>{busy ? 'Salvando…' : 'Confirmar recebimento'}</Button></>}>
      <form onSubmit={run} className="grid gap-4">
        <div className="rounded-xl bg-surface-2 px-4 py-3 text-[13px] text-ink-2">Valor esperado (líquido): <strong className="text-ink">{money(liq)}</strong> · previsto para {fmtDate(previsaoRecebimento(p)!)}</div>
        <Field label="Data em que o valor entrou na conta"><DateInput value={data} onChange={(v) => setData(v ?? '')} required /></Field>
        {error && <p role="alert" className="text-[13px] text-critical-ink">{error}</p>}
      </form>
    </Modal>
  );
}

function ParcelaForm({ initial, data, onClose, onSave, onDelete }: { initial: Partial<Parcela>; data: OriginData; onClose: () => void; onSave: OriginApi['saveParcela']; onDelete: OriginApi['deleteParcela'] }) {
  const [f, setF] = useState<Partial<Parcela>>(initial);
  const set = <K extends keyof Parcela>(k: K, v: Parcela[K]) => setF((x) => ({ ...x, [k]: v }));
  // rateio em % na tela
  const [rateio, setRateio] = useState<Record<string, string>>(() => Object.fromEntries(LINHAS.map((l) => [l, initial.rateio?.[l] ? String(Math.round(initial.rateio[l]! * 1000) / 10) : ''])));
  const somaRateio = Object.values(rateio).reduce((a, v) => a + (Number(v.replace(',', '.')) || 0), 0);
  const clientes = useMemo(() => [...new Set(data.parcelas.map((p) => p.cliente))].sort(), [data.parcelas]);
  const frentes = useMemo(() => [...new Set([...UNIDADES, 'HE/DTR', 'HE/HC', ...data.parcelas.map((p) => p.frente)])].sort(), [data.parcelas]);
  const empresas = useMemo(() => [...new Set(data.parcelas.map((p) => p.empresa))].sort(), [data.parcelas]);
  const isNew = !initial.id;
  const { busy, error, run } = useSubmit(
    () =>
      onSave({
        ...f,
        rateio: Object.fromEntries(Object.entries(rateio).filter(([, v]) => Number(v.replace(',', '.')) > 0).map(([k, v]) => [k, Number(v.replace(',', '.')) / 100])) as Partial<Record<Linha, number>>,
      }),
    onClose,
  );
  const del = useSubmit(() => onDelete(initial.id!), onClose);

  return (
    <Modal wide title={isNew ? 'Nova parcela' : 'Editar parcela'} subtitle={isNew ? 'Mesmos campos da planilha de faturamento' : `${initial.cliente} · ${initial.parcela}`} onClose={onClose}
      footer={
        <>
          {!isNew && <Button variant="danger" className="mr-auto" disabled={del.busy} onClick={() => confirm('Apagar esta parcela? Não dá para desfazer.') && void del.run()}><Trash2 size={14} /> Apagar</Button>}
          <Button onClick={onClose}>Cancelar</Button>
          <Button variant="primary" onClick={() => void run()} disabled={busy}>{busy ? 'Salvando…' : 'Salvar'}</Button>
        </>
      }>
      <form onSubmit={run} className="grid gap-4 sm:grid-cols-2">
        <Field label="Cliente" className="sm:col-span-2"><Combobox value={f.cliente ?? ''} onChange={(v) => set('cliente', v)} options={clientes} placeholder="Busque ou digite um cliente novo" newHint="novo cliente" required /></Field>
        <Field label="Projeto (código_nome)" className="sm:col-span-2"><input className="field" value={f.projeto ?? ''} onChange={(e) => set('projeto', e.target.value)} placeholder="2.10.9787_Projeto 002" /></Field>
        <Field label="Parcela"><input className="field" value={f.parcela ?? ''} onChange={(e) => set('parcela', e.target.value)} placeholder="1/2" /></Field>
        <Field label="Frente">
          <Combobox value={f.frente ?? ''} onChange={(v) => set('frente', v)} options={frentes} placeholder="HE, HC, AC, DTR…" />
        </Field>
        <Field label="Status">
          <Select
            value={f.status ?? 'a_faturar'}
            onChange={(v) => set('status', v)}
            ariaLabel="Status"
            buttonClassName={FIELD_BTN}
            options={[
              { value: 'a_faturar' as const, label: 'A faturar', icon: <span className="hatch size-2.5 rounded-full border border-line-strong" /> },
              { value: 'faturado' as const, label: 'Faturado', icon: <span className="size-2.5 rounded-full bg-accent" /> },
              { value: 'cancelado' as const, label: 'Cancelado', icon: <span className="size-2.5 rounded-full bg-[var(--critical)]" /> },
            ]}
          />
        </Field>
        <Field label="Etapa">
          <Combobox value={f.etapa ?? ''} onChange={(v) => set('etapa', v)} options={[...ETAPAS]} placeholder="Etapa do projeto" />
        </Field>
        <Field label="Valor da parcela"><MoneyInput value={f.valor} onChange={(v) => setF((x) => ({ ...x, valor: v ?? undefined }))} required /></Field>
        <Field label="Total do projeto"><MoneyInput value={f.totalProjeto} onChange={(v) => setF((x) => ({ ...x, totalProjeto: v ?? undefined }))} /></Field>
        <Field label="Aceite"><DateInput value={f.aceite} onChange={(v) => set('aceite', v)} /></Field>
        <Field label="Liberação do faturamento"><DateInput value={f.liberacao} onChange={(v) => set('liberacao', v)} /></Field>
        <Field label="Data de faturamento" hint={f.faturamento ? `competência ${mesFiscal(f.faturamento, data.config).split('-').reverse().join('/')}` : 'vazio = opcional'}>
          <DateInput value={f.faturamento} onChange={(v) => set('faturamento', v)} />
        </Field>
        <Field label="Prazo de pagamento">
          <div className="relative">
            <input className="field tabular !pr-14" inputMode="numeric" value={f.prazoDias ?? ''} onChange={(e) => set('prazoDias', Number(e.target.value.replace(/\D/g, '').slice(0, 3)))} />
            <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-[13px] text-muted">dias</span>
          </div>
        </Field>
        <Field label="Empresa emissora"><Combobox value={f.empresa ?? ''} onChange={(v) => set('empresa', v)} options={empresas} /></Field>
        <Field label="Nota fiscal"><input className="field" value={f.nf ?? ''} onChange={(e) => set('nf', e.target.value)} /></Field>
        <Field label="Prazo fiscal"><DateInput value={f.prazoFiscal} onChange={(v) => set('prazoFiscal', v)} /></Field>
        <Field label="Recebido em" hint="só para parcelas faturadas"><DateInput value={f.recebimento} onChange={(v) => set('recebimento', v)} disabled={f.status !== 'faturado'} /></Field>
        <div className="sm:col-span-2">
          <Checkbox checked={!!f.invoice} onChange={(v) => set('invoice', v)} label="Invoice / nota de débito" hint={`Sem retenção de ${percent(data.config.aliquota)} de impostos: o valor líquido é o valor cheio.`} />
        </div>
        <fieldset className="sm:col-span-2 rounded-2xl border border-line p-4">
          <legend className="px-1 text-[12px] font-semibold text-ink-2">Rateio entre linhas de serviço (%)</legend>
          <div className="grid grid-cols-4 gap-3 sm:grid-cols-7">
            {LINHAS.map((l) => (
              <Field key={l} label={l}><input className="field !px-2 text-center" inputMode="decimal" value={rateio[l]} onChange={(e) => setRateio((r) => ({ ...r, [l]: e.target.value }))} /></Field>
            ))}
          </div>
          <p className={clsx('mt-2 text-[12px]', Math.abs(somaRateio - 100) < 0.5 || somaRateio === 0 ? 'text-muted' : 'text-critical-ink')}>
            Soma: {somaRateio.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}% {somaRateio !== 0 && Math.abs(somaRateio - 100) >= 0.5 && '· será ajustado proporcionalmente para 100%'}
          </p>
        </fieldset>
        <Field label="Marcos administrativos" className="sm:col-span-2"><textarea rows={2} className="field" value={f.marcos ?? ''} onChange={(e) => set('marcos', e.target.value)} /></Field>
        <Field label="Observação" className="sm:col-span-2"><textarea rows={2} className="field" value={f.observacao ?? ''} onChange={(e) => set('observacao', e.target.value)} /></Field>
        {initial.updatedBy && <p className="sm:col-span-2 text-[11px] text-muted">Última alteração: {initial.updatedBy}{initial.updatedAt ? ` em ${new Date(initial.updatedAt).toLocaleString('pt-BR')}` : ''}</p>}
        {(error || del.error) && <p role="alert" className="sm:col-span-2 text-[13px] text-critical-ink">{error ?? del.error}</p>}
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}

function ImportDialog({ onClose, onImport }: { onClose: () => void; onImport: OriginApi['importParcelas'] }) {
  const [file, setFile] = useState<File | null>(null);
  const [lidas, setLidas] = useState<{ linhas: LinhaImportada[]; aba: string; avisos: string[] } | null>(null);
  const [mode, setMode] = useState<'merge' | 'replace'>('merge');
  const [err, setErr] = useState<string | null>(null);
  const [res, setRes] = useState<{ importadas: number; erros: Array<{ linha: number; erro: string }> } | null>(null);
  const [busy, setBusy] = useState(false);

  const pick = async (f: File | null) => {
    setFile(f);
    setLidas(null);
    setErr(null);
    setRes(null);
    if (!f) return;
    try {
      setLidas(await lerPlanilha(f));
    } catch (e) {
      setErr((e as Error).message);
    }
  };
  const go = async () => {
    if (!lidas) return;
    setBusy(true);
    try {
      setRes(await onImport(lidas.linhas, mode));
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const total = lidas?.linhas.reduce((a, l) => a + (l.valor ?? 0), 0) ?? 0;

  return (
    <Modal wide title="Importar planilha de faturamento" subtitle="Arquivo .xlsx no mesmo modelo da planilha atual (a aba com a coluna CLIENTE)" onClose={onClose}
      footer={res ? <Button variant="primary" onClick={onClose}>Concluir</Button> : <><Button onClick={onClose}>Cancelar</Button><Button variant="primary" onClick={() => void go()} disabled={!lidas || busy || lidas.linhas.length === 0}>{busy ? 'Importando…' : `Importar ${lidas?.linhas.length ?? ''} parcelas`}</Button></>}>
      <div className="grid gap-4">
        <label className="flex cursor-pointer flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-line-strong px-4 py-8 text-center hover:border-[var(--accent-text)]">
          <FileSpreadsheet size={28} className="text-accent-text" />
          <span className="text-[14px] font-semibold text-ink">{file ? file.name : 'Escolher arquivo .xlsx'}</span>
          <span className="text-[12px] text-muted">O arquivo é lido no seu navegador; só as linhas mapeadas são enviadas.</span>
          <input type="file" accept=".xlsx,.xlsm,.xls" className="sr-only" onChange={(e) => void pick(e.target.files?.[0] ?? null)} />
        </label>
        {err && <p role="alert" className="text-[13px] text-critical-ink">{err}</p>}
        {lidas && !res && (
          <>
            <div className="rounded-xl bg-surface-2 px-4 py-3 text-[13px] text-ink-2">
              Aba <strong className="text-ink">{lidas.aba}</strong>: {lidas.linhas.length} parcelas · {money(total)} ·{' '}
              {lidas.linhas.filter((l) => l.status === 'faturado').length} faturadas, {lidas.linhas.filter((l) => l.status === 'a_faturar').length} a faturar, {lidas.linhas.filter((l) => l.status === 'cancelado').length} canceladas
              {lidas.avisos.map((a) => <div key={a} className="mt-1 text-critical-ink">{a}</div>)}
            </div>
            <Segmented value={mode} onChange={setMode} ariaLabel="Modo" options={[{ value: 'merge', label: 'Atualizar e acrescentar' }, { value: 'replace', label: 'Substituir tudo' }]} />
            <p className="text-[12px] text-muted">
              {mode === 'merge'
                ? 'Parcelas com o mesmo cliente, projeto e número de parcela são atualizadas; as novas são criadas. Baixas de recebimento já registradas no painel são mantidas.'
                : 'Apaga todas as parcelas do painel e grava as da planilha. Baixas de recebimento feitas no painel serão perdidas.'}
            </p>
          </>
        )}
        {res && (
          <div className="flex items-start gap-2 rounded-xl bg-accent-soft px-4 py-3 text-[13px] text-ink">
            <CheckCircle2 size={17} className="mt-0.5 shrink-0 text-accent-text" />
            <div>
              {res.importadas} parcelas importadas.
              {res.erros.length > 0 && <div className="mt-1 text-critical-ink">{res.erros.length} linhas com erro: {res.erros.slice(0, 5).map((e) => `linha ${e.linha} (${e.erro})`).join('; ')}</div>}
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------- despesas

function Despesas({ api, data }: { api: OriginApi; data: OriginData }) {
  const t = data.today;
  const [mes, setMes] = useState(t.slice(0, 7));
  const [edit, setEdit] = useState<Partial<Despesa> | null>(null);
  const meses = useMemo(() => [...new Set(data.despesas.map((d) => d.vencimento.slice(0, 7)))].sort().reverse(), [data.despesas]);
  const rows = data.despesas.filter((d) => d.vencimento.startsWith(mes)).sort((a, b) => a.vencimento.localeCompare(b.vencimento));
  const total = rows.reduce((a, r) => a + r.valor, 0);
  const pago = rows.filter((r) => r.pagamento).reduce((a, r) => a + r.valor, 0);

  return (
    <section className="card flex min-w-0 flex-col">
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-5 py-4">
        <Select size="sm" value={mes} onChange={setMes} ariaLabel="Mês" className="w-[180px]" options={[...new Set([t.slice(0, 7), ...meses])].sort().reverse().map((m) => ({ value: m, label: fmtDate(`${m}-01`, 'MMMM yyyy') }))} />
        <span className="text-[12px] text-muted">{rows.length} despesas · {money(total)} · pago {money(pago)}</span>
        <Button variant="primary" className="ml-auto" onClick={() => setEdit({ vencimento: t, empresa: 'EMPRESA A', categoria: data.config.categorias[0] })}><Plus size={15} /> Nova despesa</Button>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[820px] text-[13px]">
          <thead>
            <tr className="border-b border-line text-left">
              {['Vencimento', 'Descrição', 'Categoria', 'Empresa', 'Valor', 'Situação', ''].map((h, i) => <th key={i} className={clsx('eyebrow px-3 py-2.5 first:pl-5 last:pr-5', i === 4 && 'text-right')}>{h}</th>)}
            </tr>
          </thead>
          <tbody className="tabular">
            {rows.map((d) => {
              const late = !d.pagamento && d.vencimento < t;
              return (
                <tr key={d.id} className="border-b border-line last:border-0 hover:bg-surface-2">
                  <td className="py-2.5 pl-5 pr-3 text-ink-2">{fmtDate(d.vencimento)}</td>
                  <td className="px-3"><div className="font-semibold text-ink">{d.descricao}</div><div className="text-[12px] text-muted">{d.fornecedor ?? ''}{d.demo ? ' · exemplo' : ''}</div></td>
                  <td className="px-3 text-ink-2">{d.categoria}</td>
                  <td className="px-3 text-ink-2">{d.empresa}</td>
                  <td className="px-3 text-right font-semibold text-ink">{money(d.valor)}</td>
                  <td className="px-3">{d.pagamento ? <Badge tone="good">Pago {fmtDate(d.pagamento, 'dd/MM')}</Badge> : late ? <Badge tone="critical">Vencida</Badge> : <Badge tone="neutral">A pagar</Badge>}</td>
                  <td className="py-2 pl-3 pr-5">
                    <div className="flex justify-end gap-1.5">
                      {!d.pagamento && <SmallBtn onClick={() => void api.saveDespesa({ ...d, pagamento: t })}>Pagar hoje</SmallBtn>}
                      <button type="button" onClick={() => setEdit(d)} className="grid size-8 place-items-center rounded-full text-muted hover:bg-surface-3 hover:text-ink" aria-label="Editar"><Pencil size={14} /></button>
                    </div>
                  </td>
                </tr>
              );
            })}
            {rows.length === 0 && <tr><td colSpan={7} className="py-10 text-center text-muted">Nenhuma despesa neste mês.</td></tr>}
          </tbody>
        </table>
      </div>
      {edit && <DespesaForm initial={edit} categorias={data.config.categorias} onClose={() => setEdit(null)} onSave={api.saveDespesa} onDelete={api.deleteDespesa} />}
    </section>
  );
}

function DespesaForm({ initial, categorias, onClose, onSave, onDelete }: { initial: Partial<Despesa>; categorias: string[]; onClose: () => void; onSave: OriginApi['saveDespesa']; onDelete: OriginApi['deleteDespesa'] }) {
  const [f, setF] = useState<Partial<Despesa>>(initial);
  const set = <K extends keyof Despesa>(k: K, v: Despesa[K]) => setF((x) => ({ ...x, [k]: v }));
  const { busy, error, run } = useSubmit(() => onSave(f), onClose);
  const del = useSubmit(() => onDelete(initial.id!), onClose);
  return (
    <Modal title={initial.id ? 'Editar despesa' : 'Nova despesa'} onClose={onClose}
      footer={<>
        {initial.id && <Button variant="danger" className="mr-auto" onClick={() => confirm('Apagar esta despesa?') && void del.run()}><Trash2 size={14} /> Apagar</Button>}
        <Button onClick={onClose}>Cancelar</Button>
        <Button variant="primary" onClick={() => void run()} disabled={busy}>{busy ? 'Salvando…' : 'Salvar'}</Button>
      </>}>
      <form onSubmit={run} className="grid gap-4 sm:grid-cols-2">
        <Field label="Descrição" className="sm:col-span-2"><input className="field" value={f.descricao ?? ''} onChange={(e) => set('descricao', e.target.value)} required /></Field>
        <Field label="Categoria"><Select value={f.categoria ?? categorias[0]} onChange={(v) => set('categoria', v)} ariaLabel="Categoria" buttonClassName={FIELD_BTN} options={categorias.map((c) => ({ value: c, label: c }))} /></Field>
        <Field label="Fornecedor"><input className="field" value={f.fornecedor ?? ''} onChange={(e) => set('fornecedor', e.target.value)} /></Field>
        <Field label="Valor"><MoneyInput value={f.valor} onChange={(v) => setF((x) => ({ ...x, valor: v ?? undefined }))} required /></Field>
        <Field label="Empresa"><Combobox value={f.empresa ?? ''} onChange={(v) => set('empresa', v)} options={['EMPRESA A', 'EMPRESA B', 'EMPRESA C']} /></Field>
        <Field label="Vencimento"><DateInput value={f.vencimento} onChange={(v) => setF((x) => ({ ...x, vencimento: v ?? undefined }))} required /></Field>
        <Field label="Pago em"><DateInput value={f.pagamento} onChange={(v) => set('pagamento', v)} /></Field>
        <Field label="Frente (opcional)"><Combobox value={f.frente ?? ''} onChange={(v) => set('frente', v || null)} options={[...UNIDADES]} /></Field>
        <div className="self-end"><Checkbox checked={!!f.recorrente} onChange={(v) => set('recorrente', v)} label="Recorrente" hint="Repete todo mês" /></div>
        {(error || del.error) && <p role="alert" className="sm:col-span-2 text-[13px] text-critical-ink">{error ?? del.error}</p>}
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}

// ---------------------------------------------------------------- saldo e metas

function Ajustes({ api, data }: { api: OriginApi; data: OriginData }) {
  const cfg = data.config;
  const [saldo, setSaldo] = useState<number | null>(cfg.saldo.valor);
  const [saldoData, setSaldoData] = useState(cfg.saldo.data);
  const [metas, setMetas] = useState<Record<string, number | null>>(() => Object.fromEntries(UNIDADES.map((u) => [u, cfg.metas.unidades[u] ?? 0])));
  const [ok, setOk] = useState<string | null>(null);
  const s1 = useSubmit(() => api.saveConfig({ saldo: { valor: saldo ?? 0, data: saldoData } }), () => setOk('Saldo atualizado.'));
  const s2 = useSubmit(() => api.saveConfig({ metas: { ...cfg.metas, unidades: Object.fromEntries(Object.entries(metas).map(([k, v]) => [k, v ?? 0])) } }), () => setOk('Metas atualizadas.'));
  const totalMeta = Object.values(metas).reduce<number>((a, v) => a + (v ?? 0), 0);

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <section className="card p-6">
        <h2 className="font-display text-[18px] text-ink">Saldo em conta</h2>
        <p className="mt-1 text-[13px] text-muted">Até a integração bancária, o financeiro informa o saldo consolidado das contas. A projeção de caixa parte dele.</p>
        <form onSubmit={s1.run} className="mt-4 grid gap-4 sm:grid-cols-2">
          <Field label="Saldo"><MoneyInput value={saldo} onChange={setSaldo} /></Field>
          <Field label="Data de referência"><DateInput value={saldoData} onChange={(v) => v && setSaldoData(v)} /></Field>
          <div className="sm:col-span-2 flex items-center gap-3">
            <Button type="submit" variant="primary" disabled={s1.busy}>Salvar saldo</Button>
            {cfg.saldo.demo && <span className="text-[12px] text-muted">Valor atual é um exemplo.</span>}
          </div>
          {s1.error && <p className="sm:col-span-2 text-[13px] text-critical-ink">{s1.error}</p>}
        </form>
      </section>
      <section className="card p-6">
        <h2 className="font-display text-[18px] text-ink">Metas de faturamento {cfg.metas.ano}</h2>
        <p className="mt-1 text-[13px] text-muted">
          Meta anual por unidade. Distribuição por trimestre: {cfg.metas.trimestres.map((x) => percent(x)).join(' · ')} (cada mês = trimestre ÷ 3).
        </p>
        <form onSubmit={s2.run} className="mt-4 grid gap-4 sm:grid-cols-2">
          {UNIDADES.map((u) => (
            <Field key={u} label={u}><MoneyInput value={metas[u]} onChange={(v) => setMetas((m) => ({ ...m, [u]: v }))} /></Field>
          ))}
          <div className="sm:col-span-2 flex items-center gap-3">
            <Button type="submit" variant="primary" disabled={s2.busy}>Salvar metas</Button>
            <span className="text-[12px] text-muted">Total: {money(totalMeta)}</span>
          </div>
          {s2.error && <p className="sm:col-span-2 text-[13px] text-critical-ink">{s2.error}</p>}
        </form>
      </section>
      {ok && <p className="text-[13px] text-good-ink lg:col-span-2">{ok}</p>}
    </div>
  );
}
