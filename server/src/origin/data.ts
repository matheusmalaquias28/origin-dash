import { config } from '../config.js';
import { createStore } from '../store.js';
import { today } from '../util.js';
import type { Despesa, OriginConfig, Parcela } from './types.js';
// importado (e não lido do disco) para entrar no pacote da função na Vercel
import seedParcelas from './seed/parcelas.json' with { type: 'json' };

export const parcelas = createStore<Parcela>('origin-parcelas');
export const despesas = createStore<Despesa>('origin-despesas');
const configStore = createStore<OriginConfig>('origin-config');

export const DEFAULT_CONFIG: OriginConfig = {
  id: 'config',
  aliquota: 0.0615,
  fechamentoDia: 5,
  fechamentoJaneiro: 9,
  // aba "Resumo" da planilha: meta anual por unidade e peso de cada trimestre
  metas: { ano: 2026, unidades: { HE: 8_500_000, HC: 6_800_000, AC: 1_700_000, DTR: 7_650_000 }, trimestres: [0.15, 0.25, 0.3, 0.3] },
  saldo: { valor: 3_250_000, data: today(), demo: true },
  categorias: [
    'Folha e encargos',
    'Prestadores PJ',
    'Eventos e mídia',
    'Software e dados',
    'Escritório',
    'Viagens',
    'Marketing',
    'Outros',
  ],
};

export async function getConfig(): Promise<OriginConfig> {
  const saved = await configStore.get('config');
  return { ...DEFAULT_CONFIG, ...saved, id: 'config' };
}

export async function saveConfig(patch: Partial<OriginConfig>): Promise<OriginConfig> {
  const next = { ...(await getConfig()), ...patch, id: 'config' as const };
  await configStore.put(next);
  return next;
}

/**
 * Carga inicial (só em modo demonstração e com as coleções vazias): parcelas da planilha de exemplo
 * enviada pela Origin e despesas fictícias, marcadas com demo=true, para o painel não abrir vazio.
 */
let seeding: Promise<void> | null = null;
export function ensureSeed(): Promise<void> {
  if (!config.demoMode) return Promise.resolve();
  seeding ??= (async () => {
    const [p, d] = await Promise.all([parcelas.all(), despesas.all()]);
    if (p.length === 0) {
      await putAll(parcelas, seedParcelas as unknown as Parcela[]);
    }
    if (d.length === 0) await putAll(despesas, demoDespesas());
  })().catch((err) => {
    seeding = null;
    throw err;
  });
  return seeding;
}

async function putAll<T extends { id: string }>(store: { put(item: T): Promise<void> }, items: T[]) {
  for (let i = 0; i < items.length; i += 25) await Promise.all(items.slice(i, i + 25).map((it) => store.put(it)));
}

/** Gerador determinístico (mesma carga a cada execução) */
function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

/**
 * Despesas de EXEMPLO (a planilha da Origin só traz o faturamento). Ordem de grandeza compatível com
 * um faturamento de ~R$ 1,5 mi/mês. Vão de jan/2026 a jun/2027 para a projeção de caixa ter saídas futuras.
 */
function demoDespesas(): Despesa[] {
  const rand = rng(42);
  const now = today();
  const out: Despesa[] = [];
  const fixed: Array<[string, string, string, number, number, string | null]> = [
    // descrição, categoria, fornecedor, valor base, dia de vencimento, frente
    ['Folha de pagamento', 'Folha e encargos', 'Colaboradores CLT', 520_000, 5, null],
    ['Encargos (INSS/FGTS)', 'Folha e encargos', 'Receita Federal / Caixa', 148_000, 20, null],
    ['Benefícios (saúde, VR)', 'Folha e encargos', 'Operadora e VR', 46_000, 10, null],
    ['Modeladores e pesquisadores PJ', 'Prestadores PJ', 'Prestadores PJ', 165_000, 10, 'HE'],
    ['Medical writing PJ', 'Prestadores PJ', 'Prestadores PJ', 42_000, 15, 'HC'],
    ['Aluguel e condomínio', 'Escritório', 'Imobiliária', 38_500, 8, null],
    ['Licenças de software e bases de dados', 'Software e dados', 'Fornecedores SaaS', 46_000, 12, 'DTR'],
    ['Nuvem e infraestrutura de dados', 'Software e dados', 'Provedor de nuvem', 19_000, 18, 'DTR'],
    ['Mídia e conteúdo', 'Marketing', 'Agência', 28_000, 25, 'AC'],
  ];
  for (let ym = '2026-01'; ym <= '2027-06'; ym = nextYm(ym)) {
    for (const [desc, cat, forn, base, day, frente] of fixed) {
      const valor = Math.round(base * (0.94 + rand() * 0.12) * 100) / 100;
      const venc = `${ym}-${String(day).padStart(2, '0')}`;
      out.push({ id: `d-${ym}-${slug(desc)}`, descricao: desc, categoria: cat, fornecedor: forn, valor, vencimento: venc, pagamento: venc < now ? venc : null, empresa: 'EMPRESA A', frente, recorrente: true, demo: true });
    }
    // variáveis: eventos (MIT Technology Review), viagens
    if (rand() < 0.55) {
      const venc = `${ym}-${String(3 + Math.floor(rand() * 24)).padStart(2, '0')}`;
      out.push({ id: `d-${ym}-evento`, descricao: 'Evento presencial (produção e espaço)', categoria: 'Eventos e mídia', fornecedor: 'Produtora de eventos', valor: Math.round(60_000 + rand() * 140_000), vencimento: venc, pagamento: venc < now ? venc : null, empresa: 'EMPRESA B', frente: 'AC', recorrente: false, demo: true });
    }
    const venc = `${ym}-${String(3 + Math.floor(rand() * 24)).padStart(2, '0')}`;
    out.push({ id: `d-${ym}-viagens`, descricao: 'Viagens e hospedagem', categoria: 'Viagens', fornecedor: 'Agência de viagens', valor: Math.round(12_000 + rand() * 26_000), vencimento: venc, pagamento: venc < now ? venc : null, empresa: 'EMPRESA A', frente: null, recorrente: false, demo: true });
  }
  return out;
}

const nextYm = (ym: string) => {
  const [y, m] = ym.split('-').map(Number);
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
};
const slug = (s: string) => s.normalize('NFD').replace(/[^\w]+/g, '-').toLowerCase().replace(/^-|-$/g, '');
