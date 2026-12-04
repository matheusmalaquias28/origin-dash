-- Origin Health: parcelas (faturamento e recebimento), despesas e configuração do painel.
-- Mesmo padrão das demais tabelas: { id, data jsonb }, com colunas geradas para relatórios.
-- Pode rodar mais de uma vez (idempotente). Rodar depois de 20261022020000_auth_rls.sql (usa member_role()).

create table if not exists dashboard_financeiro.origin_parcelas (
  id           text primary key,
  data         jsonb not null,
  cliente      text    generated always as (data ->> 'cliente') stored,
  projeto      text    generated always as (data ->> 'projeto') stored,
  status       text    generated always as (data ->> 'status') stored,
  faturamento  text    generated always as (data ->> 'faturamento') stored,
  recebimento  text    generated always as (data ->> 'recebimento') stored,
  valor        numeric generated always as ((data ->> 'valor')::numeric) stored,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists origin_parcelas_fat_idx on dashboard_financeiro.origin_parcelas (faturamento);
create index if not exists origin_parcelas_status_idx on dashboard_financeiro.origin_parcelas (status);

create table if not exists dashboard_financeiro.origin_despesas (
  id          text primary key,
  data        jsonb not null,
  categoria   text    generated always as (data ->> 'categoria') stored,
  vencimento  text    generated always as (data ->> 'vencimento') stored,
  valor       numeric generated always as ((data ->> 'valor')::numeric) stored,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists origin_despesas_venc_idx on dashboard_financeiro.origin_despesas (vencimento);

create table if not exists dashboard_financeiro.origin_config (
  id         text primary key,
  data       jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table dashboard_financeiro.origin_parcelas enable row level security;
alter table dashboard_financeiro.origin_despesas enable row level security;
alter table dashboard_financeiro.origin_config   enable row level security;

-- só administradores (CEO e financeiro) leem e gravam; o servidor usa service_role
do $$
declare t text;
begin
  foreach t in array array['origin_parcelas', 'origin_despesas', 'origin_config'] loop
    execute format('drop policy if exists %I on dashboard_financeiro.%I', t || '_admin', t);
    execute format('create policy %I on dashboard_financeiro.%I for all to authenticated using (dashboard_financeiro.member_role() = ''admin'') with check (dashboard_financeiro.member_role() = ''admin'')', t || '_admin', t);
  end loop;
end $$;
