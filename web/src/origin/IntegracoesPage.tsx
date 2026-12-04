/**
 * Roadmap de integrações: o que já funciona, o que está pronto para ligar e o que vem depois.
 * Volume da Origin é baixo (centenas de parcelas por ano), então a ordem prioriza o que tira trabalho
 * manual do financeiro com menos dependência de terceiros.
 */
import clsx from 'clsx';
import { Banknote, Building2, Check, FileSpreadsheet, FileText, Handshake, Landmark, Mail, Sheet, Workflow } from 'lucide-react';
import { useEffect, type ReactNode } from 'react';
import type { AgentContext } from '../agent/AgentWidget';

type Status = 'ativo' | 'pronto' | 'proximo' | 'planejado';

const STATUS: Record<Status, { label: string; cls: string }> = {
  ativo: { label: 'Funcionando', cls: 'bg-[color-mix(in_oklab,var(--good)_18%,transparent)] text-good-ink' },
  pronto: { label: 'Pronto para ativar', cls: 'bg-accent-soft text-accent-text' },
  proximo: { label: 'Próxima fase', cls: 'bg-[color-mix(in_oklab,var(--series-plan)_20%,transparent)] text-[var(--series-plan)]' },
  planejado: { label: 'Planejado', cls: 'bg-surface-3 text-muted' },
};

interface Item {
  icon: ReactNode;
  nome: string;
  status: Status;
  oQueFaz: string;
  precisa?: string;
}

const FASES: Array<{ titulo: string; quando: string; itens: Item[] }> = [
  {
    titulo: 'Fase 1 · Base',
    quando: 'Disponível agora',
    itens: [
      { icon: <FileText size={18} />, nome: 'Lançamento no painel', status: 'ativo', oQueFaz: 'Parcelas com os mesmos campos da planilha, faturamento com número da NF, baixa de recebimento e despesas. Cada alteração guarda quem fez e quando.' },
      { icon: <FileSpreadsheet size={18} />, nome: 'Importação da planilha Excel', status: 'ativo', oQueFaz: 'Lê o .xlsx atual (aba com CLIENTE), reconhece as colunas pelo nome e atualiza as parcelas sem perder as baixas feitas no painel.' },
      { icon: <Sheet size={18} />, nome: 'Exportação CSV', status: 'ativo', oQueFaz: 'Exporta as parcelas filtradas para Excel/contabilidade, com valor líquido, competência e previsão de recebimento.' },
    ],
  },
  {
    titulo: 'Fase 2 · Menos digitação',
    quando: 'Próximas semanas',
    itens: [
      {
        icon: <Mail size={18} />,
        nome: 'E-mail do financeiro (Gmail ou Outlook)',
        status: 'pronto',
        oQueFaz: 'Agente lê a caixa do financeiro: POs e aceites de clientes (destravam "Aguardando PO"), comprovantes de pagamento (sugere a baixa), boletos e notas de fornecedores (viram despesas) e alerta cobranças falsas.',
        precisa: 'Qual caixa ler (ex.: financeiro@) e se é Google Workspace ou Microsoft 365. O conector do Gmail já existe; Outlook usa o Microsoft Graph.',
      },
      {
        icon: <Sheet size={18} />,
        nome: 'Planilha online (Google Sheets / OneDrive)',
        status: 'proximo',
        oQueFaz: 'Enquanto a equipe ainda usa a planilha, o painel lê a versão online automaticamente (a cada hora), sem precisar importar o arquivo.',
        precisa: 'Onde a planilha fica hoje e uma conta de serviço com acesso de leitura.',
      },
    ],
  },
  {
    titulo: 'Fase 3 · Banco e notas',
    quando: 'Depende de acesso dos bancos',
    itens: [
      {
        icon: <Landmark size={18} />,
        nome: 'Extrato bancário (OFX/CSV)',
        status: 'proximo',
        oQueFaz: 'Upload do extrato de qualquer banco: o painel cruza créditos com as parcelas a receber (valor líquido + cliente) e dá baixa automática; débitos viram despesas categorizadas.',
        precisa: 'Nada além do extrato exportado do internet banking. É o caminho mais rápido, funciona com qualquer banco.',
      },
      {
        icon: <Banknote size={18} />,
        nome: 'Open Finance (saldo e extrato automáticos)',
        status: 'planejado',
        oQueFaz: 'Saldo e movimentações de todas as contas PJ atualizados sozinhos (via agregador como Pluggy ou Belvo), sem upload. Substitui o saldo informado à mão.',
        precisa: 'Lista de bancos e contas de cada empresa (A, B, C) e consentimento do titular no app do banco.',
      },
      {
        icon: <FileText size={18} />,
        nome: 'Notas fiscais de serviço (NFS-e)',
        status: 'planejado',
        oQueFaz: 'Ao marcar "Faturar", o painel emite a NFS-e (ou busca a nota já emitida na prefeitura) e preenche número, PDF e impostos sem digitação.',
        precisa: 'Município e regime tributário de cada empresa e o certificado digital A1. Via provedor como Focus NFe, eNotas ou NFE.io.',
      },
    ],
  },
  {
    titulo: 'Fase 4 · Ponta a ponta',
    quando: 'Depois da fase 3',
    itens: [
      {
        icon: <Handshake size={18} />,
        nome: 'CRM / propostas',
        status: 'planejado',
        oQueFaz: 'Proposta aceita no CRM cria o projeto e as parcelas automaticamente, com aceite, cronograma e rateio entre as linhas de serviço.',
        precisa: 'Qual CRM a equipe comercial usa (HubSpot, Pipedrive, RD Station...).',
      },
      {
        icon: <Building2 size={18} />,
        nome: 'Contabilidade / ERP',
        status: 'planejado',
        oQueFaz: 'Envio mensal de faturamento, recebimentos e despesas para o escritório contábil ou ERP (Omie, Conta Azul), eliminando planilhas de fechamento.',
        precisa: 'Sistema e formato que a contabilidade usa.',
      },
      {
        icon: <Workflow size={18} />,
        nome: 'Folha e prestadores',
        status: 'planejado',
        oQueFaz: 'Folha, encargos e pagamentos de PJ entram como despesas por competência (o painel já tem um webhook de colaboradores que pode ser reaproveitado).',
        precisa: 'Sistema de folha / plataforma de pagamento de PJ.',
      },
    ],
  },
];

export function IntegracoesPage({ onAgentContext }: { onAgentContext: (c: AgentContext) => void }) {
  useEffect(() => {
    onAgentContext({ page: 'integracoes', data: FASES.map((f) => ({ fase: f.titulo, quando: f.quando, itens: f.itens.map(({ nome, status, oQueFaz, precisa }) => ({ nome, status, oQueFaz, precisa })) })) });
  }, [onAgentContext]);

  const all = FASES.flatMap((f) => f.itens);
  return (
    <div className="flex flex-col gap-5">
      <section className="card flex flex-wrap items-center gap-x-8 gap-y-3 p-6">
        <div className="min-w-[240px] flex-1">
          <div className="font-display text-[20px] text-ink">Da planilha para o painel, em etapas</div>
          <p className="mt-1 max-w-2xl text-[13px] text-muted">
            O volume de lançamentos é baixo, então a prioridade é tirar digitação do financeiro com o mínimo de dependência de terceiros: primeiro a planilha e o e-mail, depois banco e notas fiscais.
          </p>
        </div>
        <div className="flex gap-6">
          {(['ativo', 'pronto', 'proximo', 'planejado'] as Status[]).map((s) => (
            <div key={s} className="text-center">
              <div className="tabular text-[24px] font-bold text-ink">{all.filter((i) => i.status === s).length}</div>
              <div className="text-[11px] text-muted">{STATUS[s].label}</div>
            </div>
          ))}
        </div>
      </section>

      <ol className="relative flex flex-col gap-6 border-l border-line pl-6 sm:ml-3">
        {FASES.map((f, i) => (
          <li key={f.titulo} className="relative">
            <span className={clsx('absolute -left-[37px] top-0.5 grid size-6 place-items-center rounded-full border-4 border-page text-[11px] font-bold', i === 0 ? 'bg-accent text-on-accent' : 'bg-surface-3 text-ink-2')}>
              {i === 0 ? <Check size={12} strokeWidth={3} /> : i + 1}
            </span>
            <div className="mb-3 flex flex-wrap items-baseline gap-x-3">
              <h2 className="font-display text-[18px] text-ink">{f.titulo}</h2>
              <span className="text-[12px] text-muted">{f.quando}</span>
            </div>
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {f.itens.map((it) => (
                <article key={it.nome} className="card flex flex-col gap-3 p-5">
                  <div className="flex items-start justify-between gap-3">
                    <span className="grid size-10 place-items-center rounded-xl bg-surface-2 text-accent-text">{it.icon}</span>
                    <span className={clsx('rounded-full px-2.5 py-1 text-[11px] font-semibold', STATUS[it.status].cls)}>{STATUS[it.status].label}</span>
                  </div>
                  <h3 className="text-[15px] font-semibold text-ink">{it.nome}</h3>
                  <p className="text-[13px] leading-relaxed text-ink-2">{it.oQueFaz}</p>
                  {it.precisa && (
                    <p className="mt-auto rounded-xl bg-surface-2 px-3 py-2 text-[12px] text-muted">
                      <strong className="font-semibold text-ink-2">Precisamos da Origin:</strong> {it.precisa}
                    </p>
                  )}
                </article>
              ))}
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
