/**
 * API da Origin Health: parcelas (faturamento/recebimento), despesas e configuração.
 * Todas as rotas exigem login de administrador (CEO e financeiro).
 */
import { randomUUID } from 'node:crypto';
import { Router, type Request, type Response } from 'express';
import { config as appConfig } from '../config.js';
import { today } from '../util.js';
import { despesas, ensureSeed, getConfig, parcelas, saveConfig } from './data.js';
import { LINHAS, type Despesa, type Linha, type OriginConfig, type Parcela, type StatusParcela } from './types.js';

export const originApi = Router();

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const date = (v: unknown) => (typeof v === 'string' && ISO.test(v) ? v : null);
const text = (v: unknown, max = 300) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const money = (v: unknown) => {
  const n = typeof v === 'number' ? v : Number(String(v ?? '').replace(/[^\d,.-]/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.'));
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : NaN;
};

class BadRequest extends Error {}

/** Valida e normaliza uma parcela vinda do formulário ou da importação */
function cleanParcela(body: Record<string, unknown>, who: string): Parcela {
  const cliente = text(body.cliente, 160);
  const projeto = text(body.projeto, 200);
  const valor = money(body.valor);
  if (!cliente) throw new BadRequest('Informe o cliente.');
  if (!Number.isFinite(valor) || valor < 0) throw new BadRequest('Valor da parcela inválido.');
  const status = (['a_faturar', 'faturado', 'cancelado'] as StatusParcela[]).includes(body.status as StatusParcela) ? (body.status as StatusParcela) : 'a_faturar';
  const rateioIn = (body.rateio ?? {}) as Record<string, unknown>;
  const rateio: Parcela['rateio'] = {};
  for (const l of LINHAS) {
    const v = Number(rateioIn[l]);
    if (Number.isFinite(v) && v > 0) rateio[l] = v;
  }
  const soma = Object.values(rateio).reduce((a, b) => a + (b ?? 0), 0);
  if (soma > 0) for (const l of Object.keys(rateio) as Array<keyof typeof rateio>) rateio[l] = (rateio[l] ?? 0) / soma;
  const prazo = Math.round(Number(body.prazoDias));
  return {
    id: text(body.id, 80) || `p-${randomUUID()}`,
    frente: text(body.frente, 20) || 'HE',
    cliente,
    aceite: date(body.aceite),
    projeto: projeto || '(sem projeto)',
    parcela: text(body.parcela, 12) || '1/1',
    status,
    etapa: text(body.etapa, 60) || null,
    invoice: body.invoice === true,
    valor,
    liberacao: date(body.liberacao),
    faturamento: date(body.faturamento),
    opcional: body.opcional === true,
    prazoDias: Number.isFinite(prazo) && prazo >= 0 ? prazo : 30,
    nf: text(body.nf, 40) || null,
    empresa: text(body.empresa, 60) || 'EMPRESA A',
    prazoFiscal: date(body.prazoFiscal),
    marcos: text(body.marcos, 500) || null,
    observacao: text(body.observacao, 1000) || null,
    totalProjeto: Number.isFinite(money(body.totalProjeto)) ? money(body.totalProjeto) : valor,
    // sem rateio na planilha: 100% na linha principal da frente (HE→EBM, DTR→DT)
    rateio: soma > 0 ? rateio : { [({ HE: 'EBM', DTR: 'DT', HC: 'HC', AC: 'AC' } as Record<string, Linha>)[(text(body.frente, 20) || 'HE').split('/')[0]] ?? 'EBM']: 1 },
    recebimento: status === 'faturado' ? date(body.recebimento) : null,
    updatedAt: new Date().toISOString(),
    updatedBy: who,
  };
}

function cleanDespesa(body: Record<string, unknown>, who: string): Despesa {
  const descricao = text(body.descricao, 200);
  const valor = money(body.valor);
  const vencimento = date(body.vencimento);
  if (!descricao) throw new BadRequest('Informe a descrição.');
  if (!Number.isFinite(valor) || valor <= 0) throw new BadRequest('Valor inválido.');
  if (!vencimento) throw new BadRequest('Informe o vencimento.');
  return {
    id: text(body.id, 80) || `d-${randomUUID()}`,
    descricao,
    categoria: text(body.categoria, 60) || 'Outros',
    fornecedor: text(body.fornecedor, 160) || null,
    valor,
    vencimento,
    pagamento: date(body.pagamento),
    empresa: text(body.empresa, 60) || 'EMPRESA A',
    frente: text(body.frente, 20) || null,
    recorrente: body.recorrente === true,
    demo: false,
    updatedAt: new Date().toISOString(),
    updatedBy: who,
  };
}

function handle(fn: (req: Request, res: Response) => Promise<void>) {
  return async (req: Request, res: Response) => {
    try {
      await fn(req, res);
    } catch (err) {
      if (err instanceof BadRequest) res.status(400).json({ error: err.message });
      else {
        console.error('[origin]', err);
        res.status(500).json({ error: (err as Error).message });
      }
    }
  };
}

const who = (req: Request) => req.user?.name ?? 'desconhecido';

originApi.get(
  '/',
  handle(async (_req, res) => {
    await ensureSeed();
    const [p, d, cfg] = await Promise.all([parcelas.all(), despesas.all(), getConfig()]);
    res.json({ generatedAt: new Date().toISOString(), today: today(), demoMode: appConfig.demoMode, parcelas: p, despesas: d, config: cfg });
  }),
);

originApi.put(
  '/parcelas',
  handle(async (req, res) => {
    const item = cleanParcela(req.body ?? {}, who(req));
    await parcelas.put(item);
    res.json(item);
  }),
);

originApi.delete(
  '/parcelas/:id',
  handle(async (req, res) => {
    await parcelas.remove(String(req.params.id));
    res.json({ ok: true });
  }),
);

/**
 * Importação da planilha (o navegador lê o .xlsx e manda as linhas já mapeadas).
 * mode=merge: atualiza as que já existem (mesmo cliente + projeto + parcela) e cria as novas.
 * mode=replace: apaga todas as parcelas e grava as importadas.
 */
originApi.post(
  '/parcelas/import',
  handle(async (req, res) => {
    const rows = Array.isArray(req.body?.rows) ? (req.body.rows as Record<string, unknown>[]) : [];
    const mode = req.body?.mode === 'replace' ? 'replace' : 'merge';
    if (rows.length === 0) throw new BadRequest('Nenhuma linha para importar.');
    if (rows.length > 5000) throw new BadRequest('Limite de 5.000 linhas por importação.');
    const erros: Array<{ linha: number; erro: string }> = [];
    const ok: Parcela[] = [];
    rows.forEach((r, i) => {
      try {
        ok.push(cleanParcela(r, `${who(req)} (importação)`));
      } catch (err) {
        erros.push({ linha: Number(r.__linha ?? i + 2), erro: (err as Error).message });
      }
    });
    const existentes = await parcelas.all();
    const key = (p: Pick<Parcela, 'cliente' | 'projeto' | 'parcela'>) => `${p.cliente.trim().toLowerCase()}|${p.projeto.trim().toLowerCase().replace('(sem projeto)', '')}|${p.parcela}`;
    if (mode === 'replace') {
      for (let i = 0; i < existentes.length; i += 25) await Promise.all(existentes.slice(i, i + 25).map((p) => parcelas.remove(p.id)));
    } else {
      // a planilha pode ter linhas repetidas (mesma chave): cada parcela existente casa com no máximo uma linha
      const byKey = new Map<string, Parcela[]>();
      for (const p of existentes) byKey.set(key(p), [...(byKey.get(key(p)) ?? []), p]);
      for (const p of ok) {
        const old = byKey.get(key(p))?.shift();
        if (old) {
          p.id = old.id;
          // a planilha não tem a baixa: preserva o recebimento já lançado no painel
          p.recebimento ??= old.recebimento ?? null;
        }
      }
    }
    for (let i = 0; i < ok.length; i += 25) await Promise.all(ok.slice(i, i + 25).map((p) => parcelas.put(p)));
    res.json({ importadas: ok.length, erros });
  }),
);

originApi.put(
  '/despesas',
  handle(async (req, res) => {
    const item = cleanDespesa(req.body ?? {}, who(req));
    await despesas.put(item);
    res.json(item);
  }),
);

originApi.delete(
  '/despesas/:id',
  handle(async (req, res) => {
    await despesas.remove(String(req.params.id));
    res.json({ ok: true });
  }),
);

originApi.put(
  '/config',
  handle(async (req, res) => {
    const b = (req.body ?? {}) as Partial<OriginConfig>;
    const patch: Partial<OriginConfig> = {};
    if (b.saldo && Number.isFinite(money(b.saldo.valor))) patch.saldo = { valor: money(b.saldo.valor), data: date(b.saldo.data) ?? today() };
    if (b.metas?.unidades) {
      const unidades: Record<string, number> = {};
      for (const [k, v] of Object.entries(b.metas.unidades)) if (Number.isFinite(money(v))) unidades[text(k, 20)] = money(v);
      const cur = await getConfig();
      patch.metas = { ...cur.metas, ...b.metas, unidades };
    }
    if (Number.isFinite(Number(b.aliquota)) && Number(b.aliquota) >= 0 && Number(b.aliquota) < 1) patch.aliquota = Number(b.aliquota);
    res.json(await saveConfig(patch));
  }),
);
