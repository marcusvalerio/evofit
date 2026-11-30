-- Lembrete de água em horários fixos (9h, 11h, 14h, 16h, 19h). from_min/to_min/every_h ficam sem uso.
alter table water_settings add column if not exists hours smallint[] not null default '{9,11,14,16}'
  check (hours <@ '{9,11,14,16,19}'::smallint[]);
