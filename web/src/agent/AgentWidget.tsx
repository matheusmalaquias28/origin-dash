import clsx from 'clsx';
import { ArrowUp, Eraser, Square, X } from 'lucide-react';
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import type { User, View } from '../types';
import { friendlyError } from '../lib/useDashboard';
import { Markdown } from './Markdown';

interface Msg {
  role: 'user' | 'assistant';
  text: string;
  error?: boolean;
}

/** O que a tela aberta mostra agora – vai junto com cada pergunta */
export interface AgentContext {
  page: View;
  data: unknown;
}

const SUGGESTIONS: Record<View, string[]> = {
  executivo: [
    'Resuma o ano: quanto faturamos, quanto falta para a meta e o que chama atenção?',
    'Quais unidades estão abaixo da meta e quanto falta para cada uma?',
    'Como fica o caixa nos próximos 3 meses?',
    'Qual a concentração de faturamento nos maiores clientes?',
    'O que está travando o faturamento das próximas parcelas?',
    'Quanto deve entrar de dinheiro nas próximas semanas?',
    'Vamos bater a meta do trimestre?',
  ],
  lancamentos: [
    'O que precisa ser faturado esta semana?',
    'Quais recebimentos estão atrasados e de quais clientes?',
    'Quais parcelas estão paradas aguardando PO ou contrato?',
  ],
  integracoes: [
    'Qual integração traria mais ganho primeiro?',
    'O que precisamos pedir ao banco para integrar o extrato?',
  ],
  financeiro: [
    'Resuma o mês: quanto entrou, quanto falta receber e o que chama atenção?',
    'Quais clientes estão com cobranças vencidas e quanto isso representa?',
    'Como está a tendência de recebimentos nos últimos meses?',
  ],
  emails: [
    'Quais cobranças vencem nos próximos dias e quanto somam?',
    'Explique por que estes e-mails foram marcados como suspeitos.',
    'Há cobranças repetidas ou de fornecedores que não reconheço?',
  ],
  colaboradores: [
    'Resuma a folha desta competência: fixo, variável e quem mais recebe.',
    'Como a folha evoluiu nos últimos meses?',
  ],
  checkout: [
    'Como estão minhas vendas no checkout este mês?',
    'Quais links ainda estão aguardando pagamento?',
  ],
};

const OFF_MESSAGE = 'O Jimmy ainda não está ligado: falta configurar a chave da OpenAI (`OPENAI_API_KEY`) no servidor do painel.';

const storageKey = (u: User) => `agente:${u.role}:${u.name}`;

function loadHistory(u: User): Msg[] {
  try {
    return JSON.parse(sessionStorage.getItem(storageKey(u)) ?? '[]') as Msg[];
  } catch {
    return [];
  }
}

/**
 * Jimmy, o agente financeiro. Na visão executiva fica como uma barra fixa no rodapé da página
 * (a conversa abre logo acima dela); nas outras telas, como um botão flutuante.
 */
export function AgentWidget({ user, context, view }: { user: User; context: AgentContext | null; view: View }) {
  const docked = view === 'executivo';
  const [open, setOpen] = useState(false);
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [messages, setMessages] = useState<Msg[]>(() => loadHistory(user));
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement & HTMLInputElement>(null);

  useEffect(() => {
    fetch('/api/agent/status')
      .then((r) => (r.ok ? r.json() : { enabled: false }))
      .then((s: { enabled: boolean }) => setEnabled(s.enabled))
      .catch(() => setEnabled(false));
  }, []);

  useEffect(() => {
    try {
      sessionStorage.setItem(storageKey(user), JSON.stringify(messages.slice(-40)));
    } catch {
      // sem storage: a conversa só não sobrevive ao recarregar
    }
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [messages, user, open]);

  useEffect(() => {
    if (!open) return;
    if (!docked) setTimeout(() => inputRef.current?.focus(), 50);
    const esc = (e: globalThis.KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [open, docked]);

  const suggestions = SUGGESTIONS[context?.page ?? view] ?? SUGGESTIONS.executivo;

  // fora da visão executiva o botão só aparece com o agente configurado
  if (!docked && !enabled) return null;

  const send = async (text: string) => {
    const question = text.trim();
    if (!question || busy) return;
    setOpen(true);
    setDraft('');
    const history: Msg[] = [...messages.filter((m) => !m.error), { role: 'user', text: question }];
    if (!enabled) {
      setMessages([...history, { role: 'assistant', text: OFF_MESSAGE, error: true }]);
      return;
    }
    setMessages([...history, { role: 'assistant', text: '' }]);
    setBusy(true);
    const ctrl = new AbortController();
    abortRef.current = ctrl;

    const append = (chunk: string) =>
      setMessages((all) => {
        const copy = [...all];
        const last = copy[copy.length - 1];
        copy[copy.length - 1] = { ...last, text: last.text + chunk };
        return copy;
      });
    const fail = (msg: string) =>
      setMessages((all) => {
        const copy = [...all];
        const last = copy[copy.length - 1];
        copy[copy.length - 1] = { role: 'assistant', text: last.text ? `${last.text}\n\n_${msg}_` : msg, error: !last.text };
        return copy;
      });

    try {
      const res = await fetch('/api/agent/chat', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ messages: history, page: context?.page, context: context?.data }),
        signal: ctrl.signal,
      });
      if (!res.ok || !res.body) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? `Erro ${res.status}`);
      }
      // lê o streaming (eventos "delta", "error" e "done")
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let idx: number;
        while ((idx = buffer.indexOf('\n\n')) >= 0) {
          const raw = buffer.slice(0, idx);
          buffer = buffer.slice(idx + 2);
          const event = /^event: (.*)$/m.exec(raw)?.[1];
          const data = /^data: (.*)$/m.exec(raw)?.[1];
          if (!event || data == null) continue;
          const parsed = JSON.parse(data);
          if (event === 'delta') append(parsed as string);
          else if (event === 'error') fail(String(parsed));
        }
      }
    } catch (err) {
      if ((err as Error).name !== 'AbortError') fail(friendlyError(err));
    } finally {
      setBusy(false);
      abortRef.current = null;
    }
  };

  const conversation = (
    <Conversation
      listRef={listRef}
      messages={messages}
      user={user}
      suggestions={suggestions.slice(0, 4)}
      busy={busy}
      onPick={(s) => void send(s)}
      onClear={() => !busy && setMessages([])}
      onClose={() => setOpen(false)}
    />
  );

  if (docked) {
    return (
      <>
        {open && (
          <>
            <div className="fixed inset-0 z-40 bg-black/40 backdrop-blur-[2px] sm:bg-black/25" onClick={() => setOpen(false)} />
            <section
              role="dialog"
              aria-label="Conversa com o Jimmy"
              className="pop-in fixed inset-x-3 bottom-[92px] top-3 z-40 mx-auto flex max-w-[760px] flex-col overflow-hidden rounded-[28px] border border-line-strong bg-surface shadow-2xl shadow-black/50 sm:top-auto sm:h-[min(560px,calc(100dvh-140px))]"
            >
              {conversation}
            </section>
          </>
        )}
        <JimmyBar
          inputRef={inputRef}
          draft={draft}
          onDraft={setDraft}
          busy={busy}
          open={open}
          suggestions={suggestions}
          onToggle={() => setOpen((o) => !o)}
          onSend={() => void send(draft)}
          onStop={() => abortRef.current?.abort()}
        />
      </>
    );
  }

  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void send(draft);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={clsx('fixed bottom-5 right-5 z-40 rounded-full shadow-lg transition-transform hover:scale-105', open && 'max-sm:hidden')}
        aria-label={open ? 'Fechar o Jimmy' : 'Falar com o Jimmy'}
        aria-expanded={open}
      >
        <JimmyAvatar size={56} busy={busy} />
      </button>

      {open && (
        <section
          role="dialog"
          aria-label="Conversa com o Jimmy"
          className="pop-in fixed inset-0 z-50 flex flex-col bg-surface sm:inset-auto sm:bottom-24 sm:right-5 sm:h-[min(640px,calc(100dvh-8rem))] sm:w-[420px] sm:overflow-hidden sm:rounded-[28px] sm:border sm:border-line-strong sm:shadow-2xl"
        >
          {conversation}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void send(draft);
            }}
            className="border-t border-line p-3"
          >
            <div className="flex items-end gap-2 rounded-[22px] border border-line-strong bg-surface-2 py-1.5 pl-4 pr-1.5 focus-within:border-[var(--accent-text)]">
              <textarea
                ref={inputRef}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={onKey}
                rows={1}
                maxLength={4000}
                placeholder="Pergunte ao Jimmy…"
                className="max-h-32 min-h-6 flex-1 resize-none self-center bg-transparent text-[14px] text-ink outline-none placeholder:text-muted [field-sizing:content]"
                aria-label="Mensagem"
              />
              <SendButton busy={busy} disabled={!draft.trim()} onStop={() => abortRef.current?.abort()} />
            </div>
          </form>
        </section>
      )}
    </>
  );
}

// ---------------------------------------------------------------- peças

function Conversation({ listRef, messages, user, suggestions, busy, onPick, onClear, onClose }: {
  listRef: React.RefObject<HTMLDivElement | null>;
  messages: Msg[];
  user: User;
  suggestions: string[];
  busy: boolean;
  onPick: (s: string) => void;
  onClear: () => void;
  onClose: () => void;
}) {
  return (
    <>
      <header className="flex items-center justify-between gap-2 border-b border-line px-5 py-3.5">
        <div className="flex items-center gap-3">
          <JimmyAvatar size={38} busy={busy} />
          <div>
            <h2 className="text-[15px] font-semibold text-ink">Jimmy</h2>
            <p className="text-[12px] text-muted">{busy ? 'Analisando os números…' : 'Agente financeiro da Origin · responde com base na tela'}</p>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          {messages.length > 0 && (
            <button type="button" onClick={onClear} className="icon-btn !size-9" aria-label="Nova conversa">
              <Eraser size={15} />
            </button>
          )}
          <button type="button" onClick={onClose} className="icon-btn !size-9" aria-label="Fechar">
            <X size={16} />
          </button>
        </div>
      </header>

      <div ref={listRef} className="flex-1 overflow-y-auto px-5 py-5" aria-live="polite">
        {messages.length === 0 ? (
          <div className="flex flex-col gap-4">
            <div className="max-w-[88%] rounded-[20px] rounded-tl-md bg-surface-2 px-4 py-3 text-[13.5px] leading-relaxed text-ink-2">
              Oi, {user.name.split(' ')[0]}! Eu sou o <strong className="font-semibold text-ink">Jimmy</strong>, o agente financeiro da Origin Health. Analiso os números que estão na sua tela agora. Experimente:
            </div>
            <div className="flex flex-wrap gap-2">
              {suggestions.map((s) => (
                <button key={s} type="button" onClick={() => onPick(s)} className="rounded-full border border-line-strong px-3.5 py-2 text-left text-[12.5px] text-ink-2 transition-colors hover:border-[var(--accent-text)] hover:text-ink">
                  {s}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <ul className="flex flex-col gap-3">
            {messages.map((m, i) => (
              <li key={i} className={clsx('flex gap-2.5', m.role === 'user' ? 'justify-end' : 'justify-start')}>
                {m.role === 'assistant' && <JimmyAvatar size={28} static />}
                <div
                  className={clsx(
                    'max-w-[85%] rounded-[20px] px-4 py-2.5 text-[13.5px] leading-relaxed',
                    m.role === 'user' ? 'whitespace-pre-wrap rounded-tr-md bg-accent text-on-accent' : 'rounded-tl-md bg-surface-2 text-ink-2',
                    m.error && 'text-critical-ink',
                  )}
                >
                  {m.role === 'assistant' ? m.text ? <Markdown text={m.text} /> : <TypingDots /> : m.text}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
      <p className="px-5 pb-2 text-center text-[11px] text-muted">Respostas geradas por IA a partir dos dados da tela. Confira antes de decidir.</p>
    </>
  );
}

/** Barra fixa no rodapé: avatar animado, campo com sugestões digitadas no placeholder e enviar */
function JimmyBar({ inputRef, draft, onDraft, busy, open, suggestions, onToggle, onSend, onStop }: {
  inputRef: React.RefObject<HTMLInputElement | null>;
  draft: string;
  onDraft: (v: string) => void;
  busy: boolean;
  open: boolean;
  suggestions: string[];
  onToggle: () => void;
  onSend: () => void;
  onStop: () => void;
}) {
  const [focused, setFocused] = useState(false);
  const typing = useTypewriter(suggestions, !draft);
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 px-3 pb-3 sm:pb-4">
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[var(--page)] via-[color-mix(in_oklab,var(--page)_75%,transparent)] to-transparent" />
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSend();
        }}
        className={clsx(
          'pointer-events-auto relative mx-auto flex max-w-[760px] items-center gap-2 rounded-full border bg-[color-mix(in_oklab,var(--surface)_88%,transparent)] p-1.5 shadow-2xl shadow-black/40 backdrop-blur-xl transition-colors sm:gap-3',
          focused || open ? 'border-[var(--accent-text)]' : 'border-line-strong',
        )}
      >
        <button type="button" onClick={onToggle} className="shrink-0 rounded-full" aria-label={open ? 'Fechar conversa com o Jimmy' : 'Abrir conversa com o Jimmy'} aria-expanded={open}>
          <JimmyAvatar size={44} busy={busy} />
        </button>
        <div className="relative min-w-0 flex-1">
          <input
            ref={inputRef}
            value={draft}
            onChange={(e) => onDraft(e.target.value)}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            onKeyDown={(e) => {
              // Tab com o campo vazio aceita a sugestão que está sendo mostrada
              if (e.key === 'Tab' && !draft && typing.full) {
                e.preventDefault();
                onDraft(typing.full);
              }
            }}
            maxLength={4000}
            aria-label="Pergunte ao Jimmy"
            className="h-11 w-full bg-transparent text-[14.5px] text-ink outline-none"
          />
          {!draft && (
            <span aria-hidden className="pointer-events-none absolute inset-0 flex items-center overflow-hidden text-[14.5px] text-muted">
              <span className="shrink-0 font-semibold text-ink-2">Pergunte ao Jimmy:&nbsp;</span>
              <span className="truncate">{typing.text}</span>
              <span className="jimmy-caret ml-px h-4 w-[2px] shrink-0 rounded-full bg-accent-text" />
            </span>
          )}
        </div>
        {!draft && typing.full && (
          <span className="hidden shrink-0 items-center gap-1 rounded-full border border-line-strong px-2 py-1 text-[11px] font-semibold text-muted md:inline-flex">Tab ↹</span>
        )}
        <SendButton busy={busy} disabled={!draft.trim()} onStop={onStop} big />
      </form>
    </div>
  );
}

function SendButton({ busy, disabled, onStop, big }: { busy: boolean; disabled: boolean; onStop: () => void; big?: boolean }) {
  const size = big ? 'size-11' : 'size-9';
  return busy ? (
    <button type="button" onClick={onStop} className={clsx('grid shrink-0 place-items-center rounded-full bg-surface-3 text-ink', size)} aria-label="Parar resposta">
      <Square size={13} fill="currentColor" />
    </button>
  ) : (
    <button type="submit" disabled={disabled} className={clsx('grid shrink-0 place-items-center rounded-full bg-accent text-on-accent transition-opacity disabled:opacity-35', size)} aria-label="Enviar">
      <ArrowUp size={big ? 19 : 16} />
    </button>
  );
}

/** Rosto do Jimmy: bolinha lima que pisca, flutua e tem um anel girando (mais rápido enquanto pensa) */
export function JimmyAvatar({ size = 44, busy = false, static: still = false }: { size?: number; busy?: boolean; static?: boolean }): ReactNode {
  return (
    <span className={clsx('jimmy relative grid shrink-0 place-items-center rounded-full', !still && 'jimmy-float', busy && 'jimmy-busy')} style={{ width: size, height: size }}>
      {!still && <span aria-hidden className="jimmy-ring absolute inset-0 rounded-full" />}
      <span className="absolute inset-[3px] rounded-full bg-accent" />
      <svg viewBox="0 0 40 40" className="relative" style={{ width: size * 0.62, height: size * 0.62 }} aria-hidden>
        <g className={clsx(!still && 'jimmy-eyes')}>
          <rect x="11" y="12" width="5" height="9" rx="2.5" fill="var(--on-accent)" />
          <rect x="24" y="12" width="5" height="9" rx="2.5" fill="var(--on-accent)" />
        </g>
        <path d={busy ? 'M14 28 Q20 26 26 28' : 'M13 26 Q20 32 27 26'} stroke="var(--on-accent)" strokeWidth="2.6" fill="none" strokeLinecap="round" />
      </svg>
    </span>
  );
}

/** Escreve e apaga as sugestões, uma de cada vez, como se alguém estivesse digitando */
function useTypewriter(list: string[], active: boolean) {
  const [i, setI] = useState(0);
  const [n, setN] = useState(0);
  const [phase, setPhase] = useState<'type' | 'hold' | 'erase'>('type');
  const full = list[i % list.length] ?? '';
  const reduce = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  useEffect(() => {
    if (!active || !full) return;
    if (reduce) {
      const t = setTimeout(() => setI((x) => x + 1), 4000);
      return () => clearTimeout(t);
    }
    let t: ReturnType<typeof setTimeout>;
    if (phase === 'type') {
      if (n < full.length) t = setTimeout(() => setN(n + 1), 32 + Math.random() * 40);
      else t = setTimeout(() => setPhase('hold'), 0);
    } else if (phase === 'hold') {
      t = setTimeout(() => setPhase('erase'), 2200);
    } else if (n > 0) {
      t = setTimeout(() => setN(Math.max(0, n - 3)), 18);
    } else {
      t = setTimeout(() => {
        setI((x) => x + 1);
        setPhase('type');
      }, 350);
    }
    return () => clearTimeout(t);
  }, [active, full, n, phase, reduce]);

  return { text: reduce ? full : full.slice(0, n), full };
}

function TypingDots() {
  return (
    <span className="inline-flex gap-1 py-1" aria-label="Escrevendo">
      {[0, 1, 2].map((i) => (
        <span key={i} className="size-1.5 animate-bounce rounded-full bg-current opacity-60" style={{ animationDelay: `${i * 150}ms` }} />
      ))}
    </span>
  );
}
