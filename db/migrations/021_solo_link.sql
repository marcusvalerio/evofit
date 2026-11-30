-- EVOFIT — conta de quem treina sem personal ("solo") e vínculo com personal.
--
-- * A conta solo é um workspace próprio (trainers.kind = 'solo') com um único aluno: a própria pessoa,
--   que entra como aluno (users.role = 'student', users.solo = true).
-- * Pedido de vínculo: o personal digita o e-mail (ou o código de 6 dígitos que o aluno gerou); o aluno
--   aceita ou recusa no app. Ao aceitar, o histórico é movido para o tenant do personal numa transação.
-- * As três tabelas novas são de autenticação: só o dono do banco acessa (sem grants para evofit_app).

alter table trainers add column if not exists kind text not null default 'personal' check (kind in ('personal', 'solo'));
alter table users add column if not exists solo boolean not null default false;
alter table users add constraint users_solo_student check (not solo or role = 'student');

create table if not exists link_requests (
  id uuid primary key default gen_random_uuid(),
  trainer_id uuid not null references trainers (id) on delete cascade,
  -- conta solo que recebe o pedido; nulo enquanto o e-mail ainda não tem conta (vira pedido no cadastro)
  user_id uuid references users (id) on delete cascade,
  email text check (email is null or length(email) <= 254),
  via text not null check (via in ('email', 'code')),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'canceled')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  decided_at timestamptz,
  check (user_id is not null or email is not null)
);
create index if not exists link_requests_user on link_requests (user_id, status);
create index if not exists link_requests_email on link_requests (lower(email)) where user_id is null;
create index if not exists link_requests_trainer_day on link_requests (trainer_id, created_at);
create unique index if not exists link_requests_one_pending on link_requests (trainer_id, user_id) where status = 'pending' and user_id is not null;

create table if not exists link_codes (
  user_id uuid primary key references users (id) on delete cascade,
  code_hash text not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index if not exists link_codes_hash on link_codes (code_hash);

-- Auditoria de consentimento: quem, quando e o que liberou. Sem FK para sobreviver à exclusão da conta.
create table if not exists link_consents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  trainer_id uuid not null,
  request_id uuid,
  action text not null check (action in ('accepted', 'declined', 'unlinked')),
  scopes text[] not null default '{}',
  created_at timestamptz not null default now()
);
create index if not exists link_consents_user on link_consents (user_id, created_at);

alter table link_requests enable row level security;
alter table link_codes enable row level security;
alter table link_consents enable row level security;
