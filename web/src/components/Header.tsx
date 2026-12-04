import clsx from 'clsx';
import { LayoutDashboard, LogOut, Mail, Menu, Moon, Plug, ReceiptText, RefreshCw, Sun, X } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { OriginLogo } from '../origin/Logo';
import { Hint } from './ui';
import type { LiveState } from '../lib/useDashboard';
import type { User, View } from '../types';

/** O que é comum a todas as telas: navegação, usuário, tema e sair */
export interface Shell {
  user: User;
  view: View;
  onView: (v: View) => void;
  onLogout?: () => void;
}

const SUBTITLE: Record<View, string> = {
  executivo: 'Faturamento, metas, recebimentos e caixa',
  lancamentos: 'Parcelas de projetos, notas, recebimentos e despesas',
  integracoes: 'O que já está conectado e o que vem a seguir',
  emails: 'Cobranças, notas e recebimentos na caixa de e-mail',
  financeiro: 'Recebimentos, saídas e projeções',
  checkout: 'Cobranças',
  colaboradores: 'Remuneração fixa e variável',
};

const TITLE: Record<View, string> = {
  executivo: 'Visão executiva',
  lancamentos: 'Lançamentos',
  integracoes: 'Integrações',
  emails: 'E-mails',
  financeiro: 'Financeiro',
  checkout: 'Checkout',
  colaboradores: 'Colaboradores',
};
const TAB: Record<View, string> = { ...TITLE, executivo: 'Executivo' };
const ICON: Partial<Record<View, ReactNode>> = {
  executivo: <LayoutDashboard size={18} />,
  lancamentos: <ReceiptText size={18} />,
  integracoes: <Plug size={18} />,
  emails: <Mail size={18} />,
};
/** telas na navegação (as demais são do painel original e ficam ocultas) */
export const NAV: View[] = ['executivo', 'lancamentos', 'integracoes', 'emails'];

function useTheme(): [boolean, (d: boolean) => void] {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'));
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    try {
      localStorage.setItem('theme', dark ? 'dark' : 'light');
    } catch {
      // storage indisponível (modo privado) – só não lembra a preferência
    }
  }, [dark]);
  return [dark, setDark];
}

function ThemeSwitch({ dark, onChange, full }: { dark: boolean; onChange: (d: boolean) => void; full?: boolean }) {
  return (
    <div role="radiogroup" aria-label="Tema" className={clsx('flex h-11 rounded-full border border-line-strong p-1', full && 'w-full')}>
      {([false, true] as const).map((d) => (
        <button
          key={String(d)}
          type="button"
          role="radio"
          aria-checked={dark === d}
          onClick={() => onChange(d)}
          className={clsx(
            'inline-flex items-center justify-center gap-1.5 rounded-full px-3.5 text-[13px] font-semibold transition-colors',
            full && 'flex-1',
            dark === d ? 'bg-surface-3 text-ink' : 'text-muted hover:text-ink',
          )}
        >
          {d ? <Moon size={14} /> : <Sun size={14} />} {d ? 'Escuro' : 'Claro'}
        </button>
      ))}
    </div>
  );
}

function Avatar({ user }: { user: User }) {
  return (
    <span className="grid size-11 shrink-0 place-items-center rounded-full bg-accent text-[13px] font-bold text-on-accent" aria-label={`${user.name} (${user.email})`}>
      {user.name.split(' ').map((p) => p[0]).slice(0, 2).join('').toUpperCase()}
    </span>
  );
}

export function Header({ shell, children }: { shell: Shell; children?: ReactNode }) {
  const [dark, setDark] = useTheme();
  const [open, setOpen] = useState(false);
  const isAdmin = shell.user.role === 'admin';

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [open]);

  const go = (v: View) => {
    shell.onView(v);
    setOpen(false);
  };

  return (
    <>
      <header className="flex items-center justify-between gap-4">
        <OriginLogo className="h-8 w-auto shrink-0 text-ink" />

        {isAdmin && (
          <nav className="hidden h-12 items-center rounded-full bg-surface p-1 text-[14px] lg:flex" aria-label="Telas">
            {NAV.map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => go(v)}
                aria-current={shell.view === v ? 'page' : undefined}
                className={clsx('h-10 whitespace-nowrap rounded-full px-5 font-semibold transition-colors', shell.view === v ? 'bg-surface-3 text-ink' : 'text-ink-2 hover:text-ink')}
              >
                {TAB[v]}
              </button>
            ))}
          </nav>
        )}

        <div className="hidden items-center gap-2.5 lg:flex">
          <ThemeSwitch dark={dark} onChange={setDark} />
          {shell.onLogout && (
            <Hint label="Sair">
              <button type="button" onClick={shell.onLogout} className="icon-btn !size-11" aria-label="Sair">
                <LogOut size={17} />
              </button>
            </Hint>
          )}
          <Avatar user={shell.user} />
        </div>

        <button type="button" className="icon-btn !size-11 lg:hidden" onClick={() => setOpen(true)} aria-label="Abrir menu" aria-expanded={open}>
          <Menu size={19} />
        </button>
      </header>

      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3 pt-1">
        <div className="min-w-0 flex-1">
          <h1 className="font-display text-[32px] font-light leading-tight text-ink sm:text-[40px]">{TITLE[shell.view]}</h1>
          <p className="mt-0.5 text-[13px] text-muted">{SUBTITLE[shell.view]}</p>
        </div>
        {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
      </div>

      {/* menu lateral (mobile e tablet) */}
      <div className={clsx('fixed inset-0 z-50 lg:hidden', !open && 'pointer-events-none')} aria-hidden={!open}>
        <div className={clsx('absolute inset-0 bg-black/60 backdrop-blur-sm transition-opacity', open ? 'opacity-100' : 'opacity-0')} onClick={() => setOpen(false)} />
        <aside
          className={clsx(
            'absolute inset-y-0 left-0 flex w-[min(320px,86vw)] flex-col gap-6 rounded-r-[28px] border-r border-line bg-surface p-5 shadow-2xl transition-transform duration-300',
            open ? 'translate-x-0' : '-translate-x-full',
          )}
          aria-label="Menu"
        >
          <div className="flex items-center justify-between">
            <OriginLogo className="h-7 w-auto text-ink" />
            <button type="button" className="icon-btn" onClick={() => setOpen(false)} aria-label="Fechar menu" tabIndex={open ? 0 : -1}>
              <X size={18} />
            </button>
          </div>

          {isAdmin && (
            <nav className="flex flex-col gap-1" aria-label="Telas">
              {NAV.map((v) => (
                <button
                  key={v}
                  type="button"
                  tabIndex={open ? 0 : -1}
                  onClick={() => go(v)}
                  aria-current={shell.view === v ? 'page' : undefined}
                  className={clsx(
                    'flex h-12 items-center gap-3 rounded-2xl px-4 text-left text-[15px] font-semibold transition-colors',
                    shell.view === v ? 'bg-accent text-on-accent' : 'text-ink-2 hover:bg-surface-2 hover:text-ink',
                  )}
                >
                  {ICON[v]} {TAB[v]}
                </button>
              ))}
            </nav>
          )}

          <div className="mt-auto flex flex-col gap-4">
            <ThemeSwitch dark={dark} onChange={setDark} full />
            <div className="flex items-center gap-3 rounded-2xl bg-surface-2 p-3">
              <Avatar user={shell.user} />
              <div className="min-w-0 flex-1">
                <div className="truncate text-[14px] font-semibold text-ink">{shell.user.name}</div>
                <div className="truncate text-[12px] text-muted">{shell.user.email}</div>
              </div>
              {shell.onLogout && (
                <button type="button" onClick={shell.onLogout} className="icon-btn" aria-label="Sair" tabIndex={open ? 0 : -1}>
                  <LogOut size={16} />
                </button>
              )}
            </div>
          </div>
        </aside>
      </div>
    </>
  );
}

/** Indicador "ao vivo" + botão de atualizar (painel original) */
export function LiveControls({ generatedAt, loading, live, onRefresh }: { generatedAt?: string; loading: boolean; live: LiveState; onRefresh: () => void }) {
  const liveLabel = { live: 'Ao vivo', connecting: 'Reconectando…', offline: 'Offline' }[live];
  return (
    <>
      <span className="inline-flex h-10 items-center gap-2 rounded-full border border-line-strong px-3 text-[13px] text-ink-2">
        <span className={clsx('relative inline-block size-2 rounded-full', live === 'live' ? 'live-dot bg-good' : live === 'connecting' ? 'bg-warning' : 'bg-critical')} />
        <span className="hidden sm:inline">{liveLabel}</span>
      </span>
      <RefreshButton onClick={onRefresh} loading={loading} at={generatedAt} />
    </>
  );
}

export function RefreshButton({ onClick, loading, at }: { onClick: () => void; loading: boolean; at?: string }) {
  return (
    <Hint label={at ? `Atualizar · última vez às ${new Date(at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}` : 'Atualizar'} align="end">
      <button type="button" onClick={onClick} className="icon-btn" aria-label="Atualizar">
        <RefreshCw size={16} className={clsx(loading && 'animate-spin')} />
      </button>
    </Hint>
  );
}
