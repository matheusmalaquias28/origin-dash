import { useCallback, useEffect, useRef, useState } from 'react';
import { api, UnauthorizedError } from '../lib/useDashboard';
import type { Despesa, OriginConfig, OriginData, Parcela } from './types';

const json = (body: unknown): RequestInit => ({ method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

/** Dados da Origin (parcelas, despesas, configuração) + gravações com atualização otimista */
export function useOrigin(onUnauthorized: () => void) {
  const [data, setData] = useState<OriginData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const unauthorized = useRef(onUnauthorized);
  unauthorized.current = onUnauthorized;

  const guard = useCallback(async <T,>(fn: () => Promise<T>): Promise<T> => {
    try {
      return await fn();
    } catch (err) {
      if (err instanceof UnauthorizedError) unauthorized.current();
      throw err;
    }
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setData(await guard(() => api<OriginData>('/api/origin')));
      setError(null);
    } catch (err) {
      if (!(err instanceof UnauthorizedError)) setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [guard]);

  useEffect(() => {
    void load();
  }, [load]);

  const saveParcela = useCallback(
    async (p: Partial<Parcela>) => {
      const saved = await guard(() => api<Parcela>('/api/origin/parcelas', json(p)));
      setData((d) => d && { ...d, parcelas: [...d.parcelas.filter((x) => x.id !== saved.id), saved] });
      return saved;
    },
    [guard],
  );

  const deleteParcela = useCallback(
    async (id: string) => {
      await guard(() => api(`/api/origin/parcelas/${encodeURIComponent(id)}`, { method: 'DELETE' }));
      setData((d) => d && { ...d, parcelas: d.parcelas.filter((x) => x.id !== id) });
    },
    [guard],
  );

  const saveDespesa = useCallback(
    async (x: Partial<Despesa>) => {
      const saved = await guard(() => api<Despesa>('/api/origin/despesas', json(x)));
      setData((d) => d && { ...d, despesas: [...d.despesas.filter((y) => y.id !== saved.id), saved] });
      return saved;
    },
    [guard],
  );

  const deleteDespesa = useCallback(
    async (id: string) => {
      await guard(() => api(`/api/origin/despesas/${encodeURIComponent(id)}`, { method: 'DELETE' }));
      setData((d) => d && { ...d, despesas: d.despesas.filter((x) => x.id !== id) });
    },
    [guard],
  );

  const saveConfig = useCallback(
    async (patch: Partial<OriginConfig>) => {
      const cfg = await guard(() => api<OriginConfig>('/api/origin/config', json(patch)));
      setData((d) => d && { ...d, config: cfg });
    },
    [guard],
  );

  const importParcelas = useCallback(
    async (rows: Array<Partial<Parcela> & { __linha?: number }>, mode: 'merge' | 'replace') => {
      const res = await guard(() =>
        api<{ importadas: number; erros: Array<{ linha: number; erro: string }> }>('/api/origin/parcelas/import', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ rows, mode }),
        }),
      );
      await load();
      return res;
    },
    [guard, load],
  );

  return { data, error, loading, reload: load, saveParcela, deleteParcela, saveDespesa, deleteDespesa, saveConfig, importParcelas };
}

export type OriginApi = ReturnType<typeof useOrigin>;
