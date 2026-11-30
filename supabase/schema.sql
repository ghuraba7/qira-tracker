-- Skema Postgres (Supabase) untuk Tracker Kelas Mengaji V5, Fasa 2.
-- STATUS: BELUM DIJALANKAN terhadap Postgres/Supabase sebenar (tiada Postgres dalam persekitaran binaan).
-- Ujian yang wujud hanya menyemak KONSISTENSI nama jadual/indeks dengan skema IndexedDB (tests/db/schema-sql.node.test.js).
-- Jalankan di Supabase SQL Editor pada projek KOSONG dan semak ralat sebelum digunakan (lihat docs/KONFIGURASI.md).
-- Prinsip: RLS pada semua jadual (owner_id = auth.uid()); tiada polisi DELETE (tiada padam fizikal); kunci unik mencerminkan IndexedDB.
-- Lajur server_seq diisi pencetus untuk kursor tarik (Fasa 5). Fungsi apply_ops (segerak) belum ditulis (Fasa 5).

begin;

create sequence if not exists public.sync_seq;

create or replace function public.sync_stamp() returns trigger language plpgsql as $$
begin
  new.server_seq := nextval('public.sync_seq');
  if tg_op = 'UPDATE' and new.rev < old.rev then
    raise exception 'stale_rev: rekod pelayan lebih baharu (rev % > %)', old.rev, new.rev using errcode = 'P0001';
  end if;
  return new;
end $$;

create or replace function public.prevent_update() returns trigger language plpgsql as $$
begin
  raise exception 'ledger_immutable: % tidak boleh dikemas kini', tg_table_name using errcode = 'P0001';
end $$;

create table public.students (
  id uuid primary key,
  name text not null check (char_length(name) between 1 and 120),
  phone text check (phone ~ '^[0-9]{8,15}$'),
  archived_at timestamptz,
  archive_reason text check (char_length(archive_reason) <= 200),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  rev integer not null check (rev >= 1),
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  updated_by_device uuid not null,
  server_seq bigint not null default 0
);
alter table public.students enable row level security;
create trigger students_stamp before insert or update on public.students for each row execute function public.sync_stamp();
create policy "students_select_own" on public.students for select to authenticated using (owner_id = (select auth.uid()));
create policy "students_insert_own" on public.students for insert to authenticated with check (owner_id = (select auth.uid()));
create policy "students_update_own" on public.students for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

create table public.registrations (
  id uuid primary key,
  student_id uuid not null references public.students(id),
  month text not null check (month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  sessions jsonb not null check (jsonb_typeof(sessions) = 'array' and jsonb_array_length(sessions) between 1 and 14),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  rev integer not null check (rev >= 1),
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  updated_by_device uuid not null,
  server_seq bigint not null default 0
);
create unique index registrations_student_month on public.registrations (owner_id, student_id, month);
alter table public.registrations enable row level security;
create trigger registrations_stamp before insert or update on public.registrations for each row execute function public.sync_stamp();
create policy "registrations_select_own" on public.registrations for select to authenticated using (owner_id = (select auth.uid()));
create policy "registrations_insert_own" on public.registrations for insert to authenticated with check (owner_id = (select auth.uid()));
create policy "registrations_update_own" on public.registrations for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

create table public.attendance (
  id uuid primary key,
  student_id uuid not null references public.students(id),
  local_date date not null,
  session_uid uuid not null,
  status text not null check (status in ('hadir','tak_hadir')),
  ticked_at timestamptz,
  makeup_id uuid,
  check ((status = 'hadir' and ticked_at is not null) or (status = 'tak_hadir' and ticked_at is null)),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  rev integer not null check (rev >= 1),
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  updated_by_device uuid not null,
  server_seq bigint not null default 0
);
create unique index attendance_student_date_session on public.attendance (owner_id, student_id, local_date, session_uid);
create index attendance_local_date on public.attendance (owner_id, local_date);
alter table public.attendance enable row level security;
create trigger attendance_stamp before insert or update on public.attendance for each row execute function public.sync_stamp();
create policy "attendance_select_own" on public.attendance for select to authenticated using (owner_id = (select auth.uid()));
create policy "attendance_insert_own" on public.attendance for insert to authenticated with check (owner_id = (select auth.uid()));
create policy "attendance_update_own" on public.attendance for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

create table public.payments (
  id uuid primary key,
  student_id uuid not null references public.students(id),
  month text not null check (month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  seq integer not null check (seq >= 1),
  type text not null check (type in ('bayar','batal')),
  amount_sen integer not null check ((type = 'bayar' and amount_sen > 0) or (type = 'batal' and amount_sen < 0)),
  paid_at timestamptz not null,
  paid_local_date date not null,
  paid_local_time text not null check (paid_local_time ~ '^([01]\d|2[0-3]):[0-5]\d$'),
  receipt_no text not null,
  void_of uuid references public.payments(id),
  void_reason text,
  check ((type = 'batal' and void_of is not null and char_length(coalesce(void_reason,'')) >= 3) or (type = 'bayar' and void_of is null and void_reason is null)),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  rev integer not null check (rev >= 1),
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  updated_by_device uuid not null,
  server_seq bigint not null default 0
);
create unique index payments_receipt_no on public.payments (owner_id, receipt_no);
create unique index payments_student_month_seq_type on public.payments (owner_id, student_id, month, seq, type);
create unique index payments_void_of on public.payments (owner_id, void_of) where void_of is not null;
create index payments_student_month on public.payments (owner_id, student_id, month);
alter table public.payments enable row level security;
create trigger payments_stamp before insert or update on public.payments for each row execute function public.sync_stamp();
create policy "payments_select_own" on public.payments for select to authenticated using (owner_id = (select auth.uid()));
create policy "payments_insert_own" on public.payments for insert to authenticated with check (owner_id = (select auth.uid()));
create policy "payments_update_own" on public.payments for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create trigger payments_append_only before update on public.payments for each row execute function public.prevent_update();

create table public.makeups (
  id uuid primary key,
  student_id uuid not null references public.students(id),
  original_date date not null,
  original_session_uid uuid not null,
  status text not null check (status in ('pending','scheduled','done','cancelled')),
  scheduled_date date,
  start_time text,
  end_time text,
  attendance_id uuid,
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  rev integer not null check (rev >= 1),
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  updated_by_device uuid not null,
  server_seq bigint not null default 0
);
create unique index makeups_orig on public.makeups (owner_id, student_id, original_date, original_session_uid);
alter table public.makeups enable row level security;
create trigger makeups_stamp before insert or update on public.makeups for each row execute function public.sync_stamp();
create policy "makeups_select_own" on public.makeups for select to authenticated using (owner_id = (select auth.uid()));
create policy "makeups_insert_own" on public.makeups for insert to authenticated with check (owner_id = (select auth.uid()));
create policy "makeups_update_own" on public.makeups for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

create table public.holidays (
  id uuid primary key,
  local_date date not null,
  name text not null check (char_length(name) between 1 and 100),
  scope text not null check (scope = 'class'),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  rev integer not null check (rev >= 1),
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  updated_by_device uuid not null,
  server_seq bigint not null default 0
);
create unique index holidays_local_date on public.holidays (owner_id, local_date);
alter table public.holidays enable row level security;
create trigger holidays_stamp before insert or update on public.holidays for each row execute function public.sync_stamp();
create policy "holidays_select_own" on public.holidays for select to authenticated using (owner_id = (select auth.uid()));
create policy "holidays_insert_own" on public.holidays for insert to authenticated with check (owner_id = (select auth.uid()));
create policy "holidays_update_own" on public.holidays for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

create table public.reading_events (
  id uuid primary key,
  student_id uuid not null references public.students(id),
  surah integer not null check (surah between 1 and 114),
  ayah integer not null check (ayah >= 1),
  record_type text not null check (record_type in ('pra_tahsin','tahsin','sabaq','pra_sabaq','sabqi','mukhtar')),
  note text not null default '' check (char_length(note) <= 1000),
  recorded_at timestamptz not null,
  local_date date not null,
  source text not null check (source in ('app','v4_baseline')),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  rev integer not null check (rev >= 1),
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  updated_by_device uuid not null,
  server_seq bigint not null default 0
);
create index reading_events_student_recorded on public.reading_events (owner_id, student_id, recorded_at);
alter table public.reading_events enable row level security;
create trigger reading_events_stamp before insert or update on public.reading_events for each row execute function public.sync_stamp();
create policy "reading_events_select_own" on public.reading_events for select to authenticated using (owner_id = (select auth.uid()));
create policy "reading_events_insert_own" on public.reading_events for insert to authenticated with check (owner_id = (select auth.uid()));
create policy "reading_events_update_own" on public.reading_events for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create trigger reading_events_append_only before update on public.reading_events for each row execute function public.prevent_update();

create table public.daily_notes (
  id uuid primary key,
  student_id uuid not null references public.students(id),
  local_date date not null,
  text text not null check (char_length(text) between 1 and 2000),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  rev integer not null check (rev >= 1),
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  updated_by_device uuid not null,
  server_seq bigint not null default 0
);
create unique index daily_notes_student_date on public.daily_notes (owner_id, student_id, local_date);
alter table public.daily_notes enable row level security;
create trigger daily_notes_stamp before insert or update on public.daily_notes for each row execute function public.sync_stamp();
create policy "daily_notes_select_own" on public.daily_notes for select to authenticated using (owner_id = (select auth.uid()));
create policy "daily_notes_insert_own" on public.daily_notes for insert to authenticated with check (owner_id = (select auth.uid()));
create policy "daily_notes_update_own" on public.daily_notes for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

create table public.uzur_topics (
  id uuid primary key,
  title text not null check (char_length(title) between 1 and 120),
  kind text not null check (kind in ('kisah_quran','sirah','ilmu')),
  sort integer not null,
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  rev integer not null check (rev >= 1),
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  updated_by_device uuid not null,
  server_seq bigint not null default 0
);
alter table public.uzur_topics enable row level security;
create trigger uzur_topics_stamp before insert or update on public.uzur_topics for each row execute function public.sync_stamp();
create policy "uzur_topics_select_own" on public.uzur_topics for select to authenticated using (owner_id = (select auth.uid()));
create policy "uzur_topics_insert_own" on public.uzur_topics for insert to authenticated with check (owner_id = (select auth.uid()));
create policy "uzur_topics_update_own" on public.uzur_topics for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

create table public.uzur_progress (
  id uuid primary key,
  student_id uuid not null references public.students(id),
  topic_id uuid not null references public.uzur_topics(id),
  done_local_date date not null,
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  rev integer not null check (rev >= 1),
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  updated_by_device uuid not null,
  server_seq bigint not null default 0
);
create unique index uzur_progress_student_topic on public.uzur_progress (owner_id, student_id, topic_id);
alter table public.uzur_progress enable row level security;
create trigger uzur_progress_stamp before insert or update on public.uzur_progress for each row execute function public.sync_stamp();
create policy "uzur_progress_select_own" on public.uzur_progress for select to authenticated using (owner_id = (select auth.uid()));
create policy "uzur_progress_insert_own" on public.uzur_progress for insert to authenticated with check (owner_id = (select auth.uid()));
create policy "uzur_progress_update_own" on public.uzur_progress for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

create table public.settings (
  key text not null,
  value jsonb,
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  rev integer not null check (rev >= 1),
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  updated_by_device uuid not null,
  server_seq bigint not null default 0
);
create unique index settings_owner_key on public.settings (owner_id, key);
alter table public.settings enable row level security;
create trigger settings_stamp before insert or update on public.settings for each row execute function public.sync_stamp();
create policy "settings_select_own" on public.settings for select to authenticated using (owner_id = (select auth.uid()));
create policy "settings_insert_own" on public.settings for insert to authenticated with check (owner_id = (select auth.uid()));
create policy "settings_update_own" on public.settings for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

-- Tiada polisi DELETE sengaja: padam = tombstone (deleted_at). Tiada akses peranan anon pada jadual.

-- Selaraskan transaksi bayaran dalam skop seorang pemilik, seorang pelajar dan satu bulan.
create function public.guard_payment_insert() returns trigger
language plpgsql set search_path = '' as $$
declare
  prior public.payments%rowtype;
begin
  if new.deleted_at is not null then
    raise exception 'payment_deleted: gunakan pembatalan' using errcode = '23514';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
    new.owner_id::text || ':' || new.student_id::text || ':' || new.month, 0));
  if new.type = 'batal' then
    select * into prior from public.payments
      where id = new.void_of and owner_id = new.owner_id and student_id = new.student_id
        and month = new.month and seq = new.seq and type = 'bayar';
    if not found or new.amount_sen <> -prior.amount_sen then
      raise exception 'invalid_void: pembatalan mesti sepadan dengan bayaran asal' using errcode = '23514';
    end if;
  elsif new.seq > 1 and not exists (
    select 1 from public.payments
    where owner_id = new.owner_id and student_id = new.student_id and month = new.month
      and seq = new.seq - 1 and type = 'batal'
  ) then
    raise exception 'invalid_sequence: bayaran terdahulu mesti dibatalkan' using errcode = '23514';
  end if;
  return new;
end $$;

create trigger payments_guard before insert on public.payments
for each row execute function public.guard_payment_insert();

revoke all on public.students, public.registrations, public.attendance, public.payments,
  public.makeups, public.holidays, public.reading_events, public.daily_notes, public.uzur_topics,
  public.uzur_progress, public.settings from public, anon, authenticated;

grant select, insert, update on public.students, public.registrations, public.attendance,
  public.makeups, public.holidays, public.daily_notes, public.uzur_topics,
  public.uzur_progress, public.settings to authenticated;
grant select, insert on public.payments, public.reading_events to authenticated;
revoke all on sequence public.sync_seq from public, anon, authenticated;
grant usage on sequence public.sync_seq to authenticated;

commit;
