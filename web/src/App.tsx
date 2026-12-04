import { AlertTriangle } from 'lucide-react';
import { useEffect, useState } from 'react';
import clsx from 'clsx';
import { Header, RefreshButton, type Shell } from './components/Header';
import { LoginPage } from './components/LoginPage';
import { AgentWidget, type AgentContext } from './agent/AgentWidget';
import { EmailsPage } from './emails/EmailsPage';
import { api } from './lib/useDashboard';
import { ExecutivePage } from './origin/ExecutivePage';
import { IntegracoesPage } from './origin/IntegracoesPage';
import { LancamentosPage } from './origin/LancamentosPage';
import { useOrigin } from './origin/useOrigin';
import type { User, View } from './types';

type Session = { authenticated: boolean; required: boolean; user?: User | null };

/** Navegação por hash (#/lancamentos) – funciona sem configurar rotas no servidor/Vercel */
function useHashView(): [View, (v: View) => void] {
  const read = (): View => (['lancamentos', 'integracoes', 'emails'] as const).find((v) => window.location.hash.startsWith(`#/${v}`)) ?? 'executivo';
  const [view, setView] = useState<View>(read);
  useEffect(() => {
    const onHash = () => setView(read());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  return [view, (v) => (window.location.hash = v === 'executivo' ? '#/' : `#/${v}`)];
}

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [view, setView] = useHashView();
  const [agentContext, setAgentContext] = useState<AgentContext | null>(null);

  useEffect(() => {
    api<Session>('/api/session')
      .then(setSession)
      .catch(() => setSession({ authenticated: false, required: true }));
  }, []);

  if (!session) return null;
  if (!session.authenticated || !session.user) {
    return <LoginPage onSuccess={(user) => setSession({ authenticated: true, required: true, user })} />;
  }

  const logout = async () => {
    await fetch('/api/logout', { method: 'POST' }).catch(() => undefined);
    setSession({ authenticated: false, required: true });
  };
  const onUnauthorized = () => setSession({ authenticated: false, required: true });
  const shell: Shell = { user: session.user, view, onView: setView, onLogout: session.required ? logout : undefined };

  return (
    <>
      {shell.view === 'emails' ? (
        <EmailsPage shell={shell} onUnauthorized={onUnauthorized} onAgentContext={setAgentContext} />
      ) : (
        <OriginApp shell={shell} onUnauthorized={onUnauthorized} onAgentContext={setAgentContext} />
      )}
      <AgentWidget key={`${shell.user.role}:${shell.user.name}`} user={shell.user} context={agentContext} view={shell.view} />
    </>
  );
}

/** Telas da Origin: visão executiva, lançamentos e integrações (mesmos dados, carregados uma vez) */
function OriginApp({ shell, onUnauthorized, onAgentContext }: { shell: Shell; onUnauthorized: () => void; onAgentContext: (c: AgentContext) => void }) {
  const origin = useOrigin(onUnauthorized);
  const { data, error, loading } = origin;
  return (
    <div className={clsx('mx-auto flex max-w-[1500px] flex-col gap-5 px-4 py-5 sm:px-6 lg:py-7', shell.view === 'executivo' && 'pb-28 lg:pb-32')}>
      <Header shell={shell}>
        {shell.view !== 'integracoes' && <RefreshButton onClick={() => void origin.reload()} loading={loading} at={data?.generatedAt} />}
      </Header>
      {error && (
        <div className="card flex items-center gap-2 border-[var(--critical)] px-4 py-3 text-[13px] text-critical-ink">
          <AlertTriangle size={16} /> {error}
        </div>
      )}
      {shell.view === 'integracoes' ? (
        <IntegracoesPage onAgentContext={onAgentContext} />
      ) : !data ? (
        !error && <Skeleton />
      ) : shell.view === 'lancamentos' ? (
        <LancamentosPage api={origin} data={data} onAgentContext={onAgentContext} />
      ) : (
        <ExecutivePage data={data} onAgentContext={onAgentContext} onOpenLancamentos={() => shell.onView('lancamentos')} />
      )}
      {data && (
        <footer className="pb-4 pt-2 text-center text-[12px] text-muted">
          {data.parcelas.length} parcelas · {data.despesas.length} despesas · atualizado em {new Date(data.generatedAt).toLocaleString('pt-BR')}
        </footer>
      )}
    </div>
  );
}

function Skeleton() {
  return (
    <div className="grid animate-pulse gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {Array.from({ length: 8 }, (_, i) => <div key={i} className={clsx('card h-32', i === 0 && 'sm:col-span-2')} />)}
    </div>
  );
}
