-- EVOFIT — água e peso do aluno (cartões da tela inicial e lembrete de água por push).

create table if not exists water_logs (
  id uuid primary key default gen_random_uuid(),
  trainer_id uuid not null,
  student_id text not null,
  day date not null,
  ml int not null check (ml between 50 and 2000),
  created_at timestamptz not null default now(),
  foreign key (trainer_id, student_id) references students (trainer_id, id) on delete cascade
);
create index if not exists water_logs_day on water_logs (trainer_id, student_id, day);

create table if not exists water_settings (
  student_id text not null,
  trainer_id uuid not null,
  goal_ml int not null default 3000 check (goal_ml between 500 and 8000),
  remind boolean not null default false,
  from_min int not null default 480 check (from_min between 0 and 1439),
  to_min int not null default 1320 check (to_min between 0 and 1439),
  every_h int not null default 2 check (every_h between 1 and 6),
  tz text not null default 'America/Sao_Paulo' check (length(tz) between 1 and 64),
  last_push_at timestamptz,
  primary key (trainer_id, student_id),
  check (to_min > from_min),
  foreign key (trainer_id, student_id) references students (trainer_id, id) on delete cascade
);

create table if not exists weight_logs (
  id uuid primary key default gen_random_uuid(),
  trainer_id uuid not null,
  student_id text not null,
  kg numeric(5, 1) not null check (kg between 20 and 400),
  measured_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  foreign key (trainer_id, student_id) references students (trainer_id, id) on delete cascade
);
create index if not exists weight_logs_student on weight_logs (trainer_id, student_id, measured_at);

-- Peso alvo: definido pelo personal (a política students_trainer já é a única que grava em students).
alter table students add column if not exists target_weight_kg numeric(5, 1) check (target_weight_kg between 20 and 400);

alter table water_logs enable row level security;
alter table water_logs force row level security;
alter table water_settings enable row level security;
alter table water_settings force row level security;
alter table weight_logs enable row level security;
alter table weight_logs force row level security;

-- Personal: lê o próprio tenant. Aluno: lê e grava só os próprios registros.
drop policy if exists water_logs_trainer on water_logs;
create policy water_logs_trainer on water_logs for select to evofit_app
  using (trainer_id = app_trainer_id() and app_role() = 'trainer');
drop policy if exists water_logs_student on water_logs;
create policy water_logs_student on water_logs for all to evofit_app
  using (trainer_id = app_trainer_id() and app_role() = 'student' and student_id = app_student_id())
  with check (trainer_id = app_trainer_id() and app_role() = 'student' and student_id = app_student_id());

drop policy if exists water_settings_trainer on water_settings;
create policy water_settings_trainer on water_settings for select to evofit_app
  using (trainer_id = app_trainer_id() and app_role() = 'trainer');
drop policy if exists water_settings_student on water_settings;
create policy water_settings_student on water_settings for all to evofit_app
  using (trainer_id = app_trainer_id() and app_role() = 'student' and student_id = app_student_id())
  with check (trainer_id = app_trainer_id() and app_role() = 'student' and student_id = app_student_id());

drop policy if exists weight_logs_trainer on weight_logs;
create policy weight_logs_trainer on weight_logs for select to evofit_app
  using (trainer_id = app_trainer_id() and app_role() = 'trainer');
drop policy if exists weight_logs_student on weight_logs;
create policy weight_logs_student on weight_logs for all to evofit_app
  using (trainer_id = app_trainer_id() and app_role() = 'student' and student_id = app_student_id())
  with check (trainer_id = app_trainer_id() and app_role() = 'student' and student_id = app_student_id());

grant select, insert, update, delete on water_logs, water_settings, weight_logs to evofit_app;
