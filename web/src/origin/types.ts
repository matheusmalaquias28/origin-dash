// Espelho de server/src/origin/types.ts
export const LINHAS = ['EBM', 'EM', 'VP', 'HC', 'AC', 'DT', 'EPI'] as const;
export type Linha = (typeof LINHAS)[number];
export type StatusParcela = 'a_faturar' | 'faturado' | 'cancelado';

export interface Parcela {
  id: string;
  frente: string;
  cliente: string;
  aceite?: string | null;
  projeto: string;
  parcela: string;
  status: StatusParcela;
  etapa?: string | null;
  invoice: boolean;
  valor: number;
  liberacao?: string | null;
  faturamento?: string | null;
  opcional?: boolean;
  prazoDias: number;
  nf?: string | null;
  empresa: string;
  prazoFiscal?: string | null;
  marcos?: string | null;
  observacao?: string | null;
  totalProjeto: number;
  rateio: Partial<Record<Linha, number>>;
  recebimento?: string | null;
  updatedAt?: string;
  updatedBy?: string;
}

export interface Despesa {
  id: string;
  descricao: string;
  categoria: string;
  fornecedor?: string | null;
  valor: number;
  vencimento: string;
  pagamento?: string | null;
  empresa: string;
  frente?: string | null;
  recorrente?: boolean;
  demo?: boolean;
  updatedAt?: string;
  updatedBy?: string;
}

export interface OriginConfig {
  id: 'config';
  aliquota: number;
  fechamentoDia: number;
  fechamentoJaneiro: number;
  metas: { ano: number; unidades: Record<string, number>; trimestres: [number, number, number, number] };
  saldo: { valor: number; data: string; demo?: boolean };
  categorias: string[];
}

export interface OriginData {
  generatedAt: string;
  today: string;
  demoMode: boolean;
  parcelas: Parcela[];
  despesas: Despesa[];
  config: OriginConfig;
}
