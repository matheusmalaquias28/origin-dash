/**
 * Regras de negócio da Origin Health, iguais às da planilha:
 * - valor líquido = valor - 6,15% (impostos retidos), exceto invoice/nota de débito;
 * - previsão de recebimento = data de faturamento + prazo de pagamento (dias);
 * - mês fiscal ("competência"): faturamento até o dia 5 conta no mês anterior (em janeiro, até o dia 9);
 * - metas: anual por unidade × peso do trimestre ÷ 3 (aba "Resumo");
 * - unidades: HE = EBM + EM + VP · HC · AC · DTR = DT + EPI.
 */
import { addDays } from '../lib/period';
import type { Despesa, Linha, OriginConfig, OriginData, Parcela } from './types';

export const UNIDADES = ['HE', 'HC', 'AC', 'DTR'] as const;
export type Unidade = (typeof UNIDADES)[number];

export const UNIDADE_DE: Record<Linha, Unidade> = { EBM: 'HE', EM: 'HE', VP: 'HE', HC: 'HC', AC: 'AC', DT: 'DTR', EPI: 'DTR' };

export const UNIDADE_META: Record<Unidade, { nome: string; cor: string }> = {
  HE: { nome: 'Health Economics', cor: 'var(--series-1)' },
  HC: { nome: 'HC', cor: 'var(--series-2)' },
  AC: { nome: 'AC', cor: 'var(--series-3)' },
  DTR: { nome: 'Data & Research', cor: 'var(--series-4)' },
};

export const LINHA_NOME: Record<Linha, string> = {
  EBM: 'EBM',
  EM: 'EM',
  VP: 'VP',
  HC: 'HC',
  AC: 'AC',
  DT: 'DT',
  EPI: 'EPI',
};

export const ETAPAS = ['Entrega', 'Data certa', 'Aguardando PO', 'Aguardando contrato', 'Aguardando KO'] as const;

export type Situacao = 'recebido' | 'a_receber' | 'atrasado' | 'a_faturar' | 'faturar_atrasado' | 'opcional' | 'cancelado';

export const SITUACAO_META: Record<Situacao, { label: string; tone: 'good' | 'info' | 'neutral' | 'critical' | 'muted' }> = {
  recebido: { label: 'Recebido', tone: 'good' },
  a_receber: { label: 'A receber', tone: 'info' },
  atrasado: { label: 'Recebimento atrasado', tone: 'critical' },
  a_faturar: { label: 'A faturar', tone: 'neutral' },
  faturar_atrasado: { label: 'Faturamento atrasado', tone: 'critical' },
  opcional: { label: 'Opcional', tone: 'neutral' },
  cancelado: { label: 'Cancelado', tone: 'muted' },
};

export const ym = (iso: string) => iso.slice(0, 7);

/** Mês fiscal (competência) de uma data de faturamento */
export function mesFiscal(iso: string, cfg: Pick<OriginConfig, 'fechamentoDia' | 'fechamentoJaneiro'>): string {
  let y = Number(iso.slice(0, 4));
  let m = Number(iso.slice(5, 7));
  const d = Number(iso.slice(8, 10));
  const corte = m === 1 ? cfg.fechamentoJaneiro : cfg.fechamentoDia;
  if (d <= corte) {
    m -= 1;
    if (m === 0) {
      m = 12;
      y -= 1;
    }
  }
  return `${y}-${String(m).padStart(2, '0')}`;
}

export const liquido = (p: Pick<Parcela, 'valor' | 'invoice'>, cfg: Pick<OriginConfig, 'aliquota'>) => (p.invoice ? p.valor : p.valor * (1 - cfg.aliquota));
export const impostos = (p: Pick<Parcela, 'valor' | 'invoice'>, cfg: Pick<OriginConfig, 'aliquota'>) => p.valor - liquido(p, cfg);

export const previsaoRecebimento = (p: Parcela) => (p.faturamento ? addDays(p.faturamento, p.prazoDias) : null);

export function situacao(p: Parcela, today: string): Situacao {
  if (p.status === 'cancelado') return 'cancelado';
  if (p.status === 'faturado') {
    if (p.recebimento) return 'recebido';
    const prev = previsaoRecebimento(p);
    return prev && prev < today ? 'atrasado' : 'a_receber';
  }
  if (!p.faturamento) return 'opcional';
  return p.faturamento < today ? 'faturar_atrasado' : 'a_faturar';
}

/** Valor da parcela dividido entre as unidades de negócio (pelo rateio das linhas de serviço) */
export function porUnidade(p: Parcela, valor = p.valor): Record<Unidade, number> {
  const out: Record<Unidade, number> = { HE: 0, HC: 0, AC: 0, DTR: 0 };
  const entries = Object.entries(p.rateio) as Array<[Linha, number]>;
  if (entries.length === 0) out[(UNIDADES as readonly string[]).includes(p.frente) ? (p.frente as Unidade) : 'HE'] = valor;
  for (const [l, f] of entries) out[UNIDADE_DE[l]] += valor * f;
  return out;
}

/** Meta do mês (YYYY-MM) por unidade: anual × peso do trimestre ÷ 3 */
export function metaMes(cfg: OriginConfig, month: string): Record<Unidade, number> {
  const q = Math.floor((Number(month.slice(5, 7)) - 1) / 3);
  const peso = Number(month.slice(0, 4)) === cfg.metas.ano ? cfg.metas.trimestres[q] / 3 : 0;
  const out = { HE: 0, HC: 0, AC: 0, DTR: 0 } as Record<Unidade, number>;
  for (const u of UNIDADES) out[u] = (cfg.metas.unidades[u] ?? 0) * peso;
  return out;
}
export const soma = (r: Record<string, number>) => Object.values(r).reduce((a, b) => a + b, 0);

export function monthsOfYear(year: number) {
  return Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, '0')}`);
}

export function addMonthsYm(month: string, n: number) {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

// ---------------------------------------------------------------- visão executiva

export interface MesFaturamento {
  ym: string;
  faturado: number;
  aFaturar: number;
  meta: number;
  /** faturado + a faturar, para o gráfico empilhado */
  total: number;
}

/** Faturamento por mês fiscal do ano: faturado (realizado), a faturar (previsto) e meta */
export function faturamentoAno(d: OriginData, year: number, unidade?: Unidade): MesFaturamento[] {
  const cfg = d.config;
  const rows = new Map(monthsOfYear(year).map((m) => [m, { ym: m, faturado: 0, aFaturar: 0, meta: 0, total: 0 }]));
  for (const p of d.parcelas) {
    if (p.status === 'cancelado' || !p.faturamento) continue;
    const r = rows.get(mesFiscal(p.faturamento, cfg));
    if (!r) continue;
    const v = unidade ? porUnidade(p)[unidade] : p.valor;
    if (p.status === 'faturado') r.faturado += v;
    else r.aFaturar += v;
  }
  for (const r of rows.values()) {
    const meta = metaMes(cfg, r.ym);
    r.meta = unidade ? meta[unidade] : soma(meta);
    r.total = r.faturado + r.aFaturar;
  }
  return [...rows.values()];
}

export interface FluxoMes {
  ym: string;
  entradas: number;
  saidas: number;
  /** só para meses futuros: entradas previstas de parcelas ainda não faturadas */
  entradasPrevistas: number;
  saldo: number;
  realizado: boolean;
}

/**
 * Fluxo de caixa por mês civil: entradas = recebimentos (realizados ou previstos pelo prazo),
 * saídas = despesas + impostos das notas (vencem no dia 20 do mês seguinte ao faturamento).
 * O saldo parte do saldo informado e é projetado para frente.
 */
export function fluxoCaixa(d: OriginData, from: string, months: number): FluxoMes[] {
  const cfg = d.config;
  const today = d.today;
  const list = Array.from({ length: months }, (_, i) => addMonthsYm(from, i));
  const rows = new Map(list.map((m) => [m, { ym: m, entradas: 0, saidas: 0, entradasPrevistas: 0, saldo: 0, realizado: m < ym(today) }]));
  const add = (date: string | null | undefined, key: 'entradas' | 'saidas' | 'entradasPrevistas', v: number) => {
    if (!date) return;
    const r = rows.get(ym(date));
    if (r) r[key] += v;
  };
  for (const p of d.parcelas) {
    if (p.status === 'cancelado') continue;
    const liq = liquido(p, cfg);
    if (p.status === 'faturado') {
      if (p.recebimento) add(p.recebimento, 'entradas', liq);
      else {
        const prev = previsaoRecebimento(p)!;
        // atrasado: conta como expectativa no mês corrente
        add(prev < today ? today : prev, 'entradas', liq);
      }
      if (!p.invoice && p.faturamento) add(`${addMonthsYm(ym(p.faturamento), 1)}-20`, 'saidas', impostos(p, cfg));
    } else if (p.faturamento && !p.opcional) {
      const fat = p.faturamento < today ? today : p.faturamento;
      add(addDays(fat, p.prazoDias), 'entradasPrevistas', liq);
      if (!p.invoice) add(`${addMonthsYm(ym(fat), 1)}-20`, 'saidas', impostos(p, cfg));
    }
  }
  for (const x of d.despesas) add(x.pagamento ?? (x.vencimento < today ? today : x.vencimento), 'saidas', x.valor);

  // saldo: parte do saldo informado no mês corrente e anda para frente (e para trás) pelos resultados
  const out = [...rows.values()];
  const idx = out.findIndex((r) => r.ym === ym(cfg.saldo.data));
  if (idx >= 0) {
    out[idx].saldo = cfg.saldo.valor;
    for (let i = idx + 1; i < out.length; i++) out[i].saldo = out[i - 1].saldo + out[i].entradas + out[i].entradasPrevistas - out[i].saidas;
    for (let i = idx - 1; i >= 0; i--) out[i].saldo = out[i + 1].saldo - (out[i + 1].entradas + out[i + 1].entradasPrevistas - out[i + 1].saidas);
  }
  return out;
}

export interface ResumoExecutivo {
  ano: number;
  mes: string;
  faturadoAno: number;
  aFaturarAno: number;
  metaAno: number;
  metaAteMes: number;
  faturadoMes: number;
  aFaturarMes: number;
  metaMes: number;
  aReceber: number;
  aReceberQtd: number;
  atrasado: number;
  atrasadoQtd: number;
  recebido30: number;
  aReceber30: number;
  carteira: number;
  carteiraQtd: number;
  opcional: number;
  faturarAtrasado: number;
  faturarAtrasadoQtd: number;
  despesasAno: number;
  impostosAno: number;
  recebidoAno: number;
}

export function resumo(d: OriginData, ano: number, mes: string): ResumoExecutivo {
  const cfg = d.config;
  const t = d.today;
  const r: ResumoExecutivo = {
    ano, mes, faturadoAno: 0, aFaturarAno: 0, metaAno: 0, metaAteMes: 0, faturadoMes: 0, aFaturarMes: 0, metaMes: soma(metaMes(cfg, mes)),
    aReceber: 0, aReceberQtd: 0, atrasado: 0, atrasadoQtd: 0, recebido30: 0, aReceber30: 0, carteira: 0, carteiraQtd: 0, opcional: 0,
    faturarAtrasado: 0, faturarAtrasadoQtd: 0, despesasAno: 0, impostosAno: 0, recebidoAno: 0,
  };
  for (const m of monthsOfYear(ano)) {
    const v = soma(metaMes(cfg, m));
    r.metaAno += v;
    if (m <= mes) r.metaAteMes += v;
  }
  const in30 = addDays(t, 30);
  for (const p of d.parcelas) {
    const s = situacao(p, t);
    if (s === 'cancelado') continue;
    const fm = p.faturamento ? mesFiscal(p.faturamento, cfg) : null;
    if (fm && fm.startsWith(`${ano}-`)) {
      if (p.status === 'faturado') {
        r.faturadoAno += p.valor;
        r.impostosAno += impostos(p, cfg);
      } else r.aFaturarAno += p.valor;
    }
    if (fm === mes) {
      if (p.status === 'faturado') r.faturadoMes += p.valor;
      else r.aFaturarMes += p.valor;
    }
    const liq = liquido(p, cfg);
    if (s === 'recebido' && p.recebimento?.startsWith(`${ano}-`)) r.recebidoAno += liq;
    if (s === 'a_receber' || s === 'atrasado') {
      r.aReceber += liq;
      r.aReceberQtd++;
      const prev = previsaoRecebimento(p)!;
      if (prev <= in30) r.aReceber30 += liq;
    }
    if (s === 'atrasado') {
      r.atrasado += liq;
      r.atrasadoQtd++;
    }
    if (s === 'a_faturar' || s === 'faturar_atrasado') {
      r.carteira += p.valor;
      r.carteiraQtd++;
    }
    if (s === 'faturar_atrasado') {
      r.faturarAtrasado += p.valor;
      r.faturarAtrasadoQtd++;
    }
    if (s === 'opcional') r.opcional += p.valor;
  }
  for (const x of d.despesas) if ((x.pagamento ?? x.vencimento).startsWith(`${ano}-`) && (x.pagamento ?? x.vencimento) <= t) r.despesasAno += x.valor;
  return r;
}

export interface UnidadeResumo {
  unidade: Unidade;
  faturado: number;
  aFaturar: number;
  meta: number;
  linhas: Array<{ linha: Linha; valor: number }>;
}

export function porUnidadeAno(d: OriginData, ano: number): UnidadeResumo[] {
  const cfg = d.config;
  const acc = new Map<Unidade, UnidadeResumo>(UNIDADES.map((u) => [u, { unidade: u, faturado: 0, aFaturar: 0, meta: cfg.metas.ano === ano ? cfg.metas.unidades[u] ?? 0 : 0, linhas: [] }]));
  const linhas = new Map<Linha, number>();
  for (const p of d.parcelas) {
    if (p.status === 'cancelado' || !p.faturamento || !mesFiscal(p.faturamento, cfg).startsWith(`${ano}-`)) continue;
    const parts = porUnidade(p);
    for (const u of UNIDADES) {
      const r = acc.get(u)!;
      if (p.status === 'faturado') r.faturado += parts[u];
      else r.aFaturar += parts[u];
    }
    if (p.status === 'faturado') for (const [l, f] of Object.entries(p.rateio) as Array<[Linha, number]>) linhas.set(l, (linhas.get(l) ?? 0) + p.valor * f);
  }
  for (const [l, v] of linhas) acc.get(UNIDADE_DE[l])!.linhas.push({ linha: l, valor: v });
  for (const r of acc.values()) r.linhas.sort((a, b) => b.valor - a.valor);
  return [...acc.values()];
}

export function porEtapa(d: OriginData) {
  const out = new Map<string, { etapa: string; valor: number; qtd: number }>();
  for (const p of d.parcelas) {
    const s = situacao(p, d.today);
    if (s !== 'a_faturar' && s !== 'faturar_atrasado') continue;
    const e = (p.etapa ?? 'Sem etapa').trim() || 'Sem etapa';
    const r = out.get(e) ?? { etapa: e, valor: 0, qtd: 0 };
    r.valor += p.valor;
    r.qtd++;
    out.set(e, r);
  }
  return [...out.values()].sort((a, b) => b.valor - a.valor);
}

export function topClientes(d: OriginData, ano: number, n = 8) {
  const cfg = d.config;
  const acc = new Map<string, { cliente: string; faturado: number; aFaturar: number; projetos: Set<string> }>();
  for (const p of d.parcelas) {
    if (p.status === 'cancelado' || !p.faturamento || !mesFiscal(p.faturamento, cfg).startsWith(`${ano}-`)) continue;
    const r = acc.get(p.cliente) ?? { cliente: p.cliente, faturado: 0, aFaturar: 0, projetos: new Set<string>() };
    if (p.status === 'faturado') r.faturado += p.valor;
    else r.aFaturar += p.valor;
    r.projetos.add(p.projeto);
    acc.set(p.cliente, r);
  }
  const all = [...acc.values()].map((r) => ({ ...r, total: r.faturado + r.aFaturar, projetos: r.projetos.size })).sort((a, b) => b.total - a.total);
  const total = all.reduce((a, r) => a + r.total, 0);
  return { top: all.slice(0, n), total, clientes: all.length, top5: all.slice(0, 5).reduce((a, r) => a + r.total, 0) };
}

export function despesasPorCategoria(despesas: Despesa[], from: string, to: string) {
  const acc = new Map<string, number>();
  for (const x of despesas) {
    const dt = x.pagamento ?? x.vencimento;
    if (dt < from || dt > to) continue;
    acc.set(x.categoria, (acc.get(x.categoria) ?? 0) + x.valor);
  }
  return [...acc.entries()].map(([categoria, valor]) => ({ categoria, valor })).sort((a, b) => b.valor - a.valor);
}

/** Próximos recebimentos (faturado, ainda não recebido), mais antigos primeiro */
export function proximosRecebimentos(d: OriginData) {
  return d.parcelas
    .filter((p) => p.status === 'faturado' && !p.recebimento)
    .map((p) => ({ p, prev: previsaoRecebimento(p)!, liq: liquido(p, d.config) }))
    .sort((a, b) => a.prev.localeCompare(b.prev));
}
