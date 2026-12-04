/**
 * Modelo de dados da Origin Health. Espelha a planilha de faturamento ("Planilha1"):
 * cada linha é uma PARCELA de um projeto, com status de faturamento, etapa, prazo de pagamento,
 * empresa emissora e o rateio do valor entre as linhas de serviço (EBM, EM, VP, HC, AC, DT, EPI).
 * Espelho no frontend: web/src/origin/types.ts
 */

/** Linhas de serviço usadas no rateio (colunas "... TOTAL" da planilha) */
export const LINHAS = ['EBM', 'EM', 'VP', 'HC', 'AC', 'DT', 'EPI'] as const;
export type Linha = (typeof LINHAS)[number];

export type StatusParcela = 'a_faturar' | 'faturado' | 'cancelado';

export interface Parcela {
  id: string;
  /** frente/unidade da coluna B: HE, HC, AC, DTR ou combinações (HE/DTR) */
  frente: string;
  cliente: string;
  /** data do aceite da proposta */
  aceite?: string | null;
  /** "2.10.9787_Projeto 002": código + nome */
  projeto: string;
  /** "2/4" */
  parcela: string;
  status: StatusParcela;
  /** Entrega, Aguardando PO, Aguardando contrato, Aguardando KO, Data certa... */
  etapa?: string | null;
  /** invoice / nota de débito: sem retenção de impostos */
  invoice: boolean;
  /** valor bruto da parcela */
  valor: number;
  /** data de liberação do faturamento */
  liberacao?: string | null;
  /** data (prevista ou real) de faturamento */
  faturamento?: string | null;
  /** parcela opcional (sem data, pode não acontecer) */
  opcional?: boolean;
  /** prazo de pagamento do cliente, em dias após o faturamento */
  prazoDias: number;
  /** número da nota fiscal */
  nf?: string | null;
  /** empresa emissora (CNPJ do grupo) */
  empresa: string;
  prazoFiscal?: string | null;
  /** marcos administrativos (texto livre) */
  marcos?: string | null;
  observacao?: string | null;
  totalProjeto: number;
  /** fração da parcela por linha de serviço (soma 1) */
  rateio: Partial<Record<Linha, number>>;
  /** data em que o dinheiro entrou (baixa). Vazio = ainda não recebido */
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
  /** data do pagamento; vazio = em aberto */
  pagamento?: string | null;
  empresa: string;
  /** unidade que consome a despesa (opcional, para margem por frente) */
  frente?: string | null;
  recorrente?: boolean;
  demo?: boolean;
  updatedAt?: string;
  updatedBy?: string;
}

export interface OriginConfig {
  id: 'config';
  /** alíquota retida quando a parcela não é invoice/nota de débito (planilha: 6,15%) */
  aliquota: number;
  /** dia de fechamento do mês fiscal: faturamento até este dia conta no mês anterior */
  fechamentoDia: number;
  /** em janeiro o fechamento costuma ser mais tarde (planilha: dia 9) */
  fechamentoJaneiro: number;
  /** metas anuais por unidade e sazonalidade trimestral (planilha "Resumo") */
  metas: { ano: number; unidades: Record<string, number>; trimestres: [number, number, number, number] };
  /** saldo em conta informado à mão até a integração bancária */
  saldo: { valor: number; data: string; demo?: boolean };
  categorias: string[];
}
