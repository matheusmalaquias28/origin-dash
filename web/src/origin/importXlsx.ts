/**
 * Leitura da planilha de faturamento da Origin (.xlsx) no navegador.
 * Procura a linha de cabeçalho (a que tem "CLIENTE") e mapeia as colunas pelo nome, então a ordem
 * das colunas pode mudar. Lê o valor já calculado das fórmulas (o Excel guarda o resultado).
 */
import type { Linha, Parcela } from './types';

export type LinhaImportada = Partial<Parcela> & { __linha: number };

const norm = (s: unknown) =>
  String(s ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ�]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();

/** cabeçalho normalizado → campo. Aceita variações com e sem acento (o arquivo pode vir com encoding quebrado) */
const COLS: Array<[RegExp, string]> = [
  [/^cliente$/, 'cliente'],
  [/^aceite$/, 'aceite'],
  [/^nome do projeto$/, 'projeto'],
  [/^parcela$/, 'parcela'],
  [/^status$/, 'status'],
  [/^etapa$/, 'etapa'],
  [/^invoice/, 'invoice'],
  [/^valor da parcela$/, 'valor'],
  [/^data de libera/, 'liberacao'],
  [/^data faturamento$/, 'faturamento'],
  [/^prazo pagamento$/, 'prazoDias'],
  [/^nota$/, 'nf'],
  [/^empresa$/, 'empresa'],
  [/^prazo fiscal$/, 'prazoFiscal'],
  [/^marcos/, 'marcos'],
  [/^total projeto$/, 'totalProjeto'],
  [/^observa/, 'observacao'],
  [/^(frente|unidade|bu)$/, 'frente'],
  [/^ebm total$/, 'r:EBM'],
  [/^em total$/, 'r:EM'],
  [/^vp total$/, 'r:VP'],
  [/^hc total$/, 'r:HC'],
  [/^ac total$/, 'r:AC'],
  [/^dt total$/, 'r:DT'],
  [/^epi total$/, 'r:EPI'],
];

function excelDate(v: unknown, parse: (n: number) => { y: number; m: number; d: number } | null): string | null {
  if (typeof v === 'number' && v > 20000 && v < 80000) {
    const p = parse(v);
    return p ? `${p.y}-${String(p.m).padStart(2, '0')}-${String(p.d).padStart(2, '0')}` : null;
  }
  if (typeof v === 'string') {
    const br = v.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (br) return `${br[3]}-${br[2].padStart(2, '0')}-${br[1].padStart(2, '0')}`;
    if (/^\d{4}-\d{2}-\d{2}/.test(v)) return v.slice(0, 10);
  }
  return null;
}

const num = (v: unknown) => (typeof v === 'number' ? v : Number(String(v ?? '').replace(/[^\d,.-]/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.')) || 0);

export async function lerPlanilha(file: File): Promise<{ linhas: LinhaImportada[]; aba: string; avisos: string[] }> {
  const mod = await import('xlsx');
  // ESM (Vite) traz os exports nomeados; CommonJS (Node) os coloca em default
  const XLSX = (mod.SSF ? mod : (mod as unknown as { default: typeof mod }).default) as typeof mod;
  const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
  const parse = (n: number) => XLSX.SSF.parse_date_code(n) as { y: number; m: number; d: number } | null;
  const avisos: string[] = [];

  for (const aba of wb.SheetNames) {
    const rows = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[aba], { header: 1, raw: true, defval: null, blankrows: false });
    const hi = rows.findIndex((r) => r.slice(0, 10).some((c) => norm(c) === 'cliente'));
    if (hi < 0) continue;
    const header = rows[hi].map(norm);
    const map = new Map<number, string>();
    header.forEach((h, i) => {
      const hit = COLS.find(([re]) => re.test(h));
      if (hit && ![...map.values()].includes(hit[1])) map.set(i, hit[1]);
    });
    // a coluna da frente/unidade não tem título na planilha: é a coluna logo antes de CLIENTE
    if (![...map.values()].includes('frente')) {
      const ci = header.findIndex((h) => h === 'cliente');
      if (ci > 0) map.set(ci - 1, 'frente');
    }
    for (const req of ['cliente', 'valor']) if (![...map.values()].includes(req)) avisos.push(`Coluna obrigatória não encontrada: ${req}`);

    const linhas: LinhaImportada[] = [];
    rows.slice(hi + 1).forEach((r, k) => {
      const raw: Record<string, unknown> = {};
      for (const [i, f] of map) raw[f] = r[i];
      if (!raw.cliente || !String(raw.cliente).trim()) return;
      const statusTxt = norm(raw.status);
      const fat = excelDate(raw.faturamento, parse);
      const rateio: Partial<Record<Linha, number>> = {};
      for (const l of ['EBM', 'EM', 'VP', 'HC', 'AC', 'DT', 'EPI'] as Linha[]) {
        const v = num(raw[`r:${l}`]);
        if (v > 0) rateio[l] = v;
      }
      const nf = raw.nf == null ? null : String(raw.nf).replace(/\.0$/, '').trim();
      linhas.push({
        __linha: hi + k + 2,
        frente: raw.frente ? String(raw.frente).trim() : 'HE',
        cliente: String(raw.cliente).trim(),
        aceite: excelDate(raw.aceite, parse),
        projeto: String(raw.projeto ?? '').trim(),
        parcela: String(raw.parcela ?? '1/1').trim(),
        status: statusTxt === 'faturado' ? 'faturado' : statusTxt.startsWith('cancel') ? 'cancelado' : 'a_faturar',
        etapa: raw.etapa ? String(raw.etapa).trim() : null,
        invoice: norm(raw.invoice).startsWith('s'),
        valor: Math.round(num(raw.valor) * 100) / 100,
        liberacao: excelDate(raw.liberacao, parse),
        faturamento: fat,
        opcional: !fat && norm(raw.faturamento).startsWith('opcion'),
        prazoDias: Math.round(num(raw.prazoDias)) || 30,
        nf: nf && nf !== '-' ? nf : null,
        empresa: raw.empresa ? String(raw.empresa).trim() : 'EMPRESA A',
        prazoFiscal: excelDate(raw.prazoFiscal, parse),
        marcos: raw.marcos ? String(raw.marcos) : null,
        observacao: raw.observacao ? String(raw.observacao) : null,
        totalProjeto: num(raw.totalProjeto),
        rateio,
      });
    });
    return { linhas, aba, avisos };
  }
  throw new Error('Não encontrei a linha de cabeçalho com a coluna "CLIENTE" em nenhuma aba da planilha.');
}
