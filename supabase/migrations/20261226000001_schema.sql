create type public.app_role as enum ('lab_user', 'staff');
create type public.container_status as enum ('active', 'disposed');
create type public.movement_kind as enum ('receive', 'use', 'adjust', 'dispose');

create table public.profiles (
  id uuid primary key references auth.users (id) on delete restrict,
  full_name text not null,
  role public.app_role not null default 'lab_user'
);

create table public.chemicals (
  id uuid primary key default gen_random_uuid(),
  name text not null check (btrim(name) <> ''),
  cas_number text,
  unit text not null check (unit in ('g', 'mL')),
  low_threshold numeric(12, 3) not null default 0 check (low_threshold >= 0 and low_threshold < 1e9)
);
-- ชื่อซ้ำจะทำให้ยอดรวมแยกกันและเตือนเหลือน้อยผิด
create unique index chemicals_name_key on public.chemicals (lower(btrim(name)));

-- version เพิ่มทุกครั้งที่ขวดมีรายการใหม่ ใช้จับว่ามีคนบันทึกระหว่างที่เจ้าหน้าที่กำลังนับ
create table public.containers (
  id uuid primary key,
  chemical_id uuid not null references public.chemicals (id),
  location text not null check (btrim(location) <> ''),
  -- ช่วงปีนี้กันการกรอกเป็น พ.ศ. (2570 จะไม่ถูกเตือนไปอีกหลายร้อยปี)
  expires_on date not null check (expires_on between '2000-01-01' and '2100-12-31'),
  balance numeric(12, 3) not null check (balance >= 0),
  status public.container_status not null default 'active',
  version integer not null default 1
);

create table public.movements (
  id uuid primary key,
  container_id uuid not null references public.containers (id),
  actor_id uuid not null references public.profiles (id),
  kind public.movement_kind not null,
  delta numeric(12, 3) not null,
  reason text,
  created_at timestamptz not null default now(),
  check (kind <> 'adjust' or btrim(coalesce(reason, '')) <> '')
);
create index on public.movements (container_id, created_at desc);

create table public.count_requests (
  id uuid primary key,
  container_id uuid not null references public.containers (id),
  reporter_id uuid not null references public.profiles (id),
  claimed_amount numeric(12, 3) check (claimed_amount > 0),
  created_at timestamptz not null default now(),
  resolved_by uuid references public.movements (id)
);
create index on public.count_requests (container_id) where resolved_by is null;

-- บัญชีใหม่เป็นผู้ใช้แล็บเสมอ ห้ามอ่านบทบาทจาก metadata เพราะผู้ใช้แก้เองได้
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', new.email, 'ไม่มีชื่อ'));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create function public.is_staff() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'staff')
$$;

create function public.require_staff() returns void
language plpgsql stable set search_path = '' as $$
begin
  if not public.is_staff() then raise exception 'STAFF_ONLY'; end if;
end $$;

-- ไม่รับค่าติดลบ, NaN, Infinity, เกินขนาดคอลัมน์ หรือทศนิยมเกิน 3 ตำแหน่ง
create function public.valid_amount(x numeric) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(x >= 0 and x < 1e9 and x = round(x, 3), false)
$$;

create function public.register_container(
  p_id uuid, p_chemical uuid, p_location text, p_expires_on date, p_amount numeric
) returns uuid language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_staff();
  if p_expires_on is null then raise exception 'EXPIRY_REQUIRED'; end if;
  if p_expires_on not between '2000-01-01' and '2100-12-31' then
    raise exception 'EXPIRY_OUT_OF_RANGE';
  end if;
  if not public.valid_amount(p_amount) or p_amount = 0 then raise exception 'INVALID_AMOUNT'; end if;

  insert into public.containers (id, chemical_id, location, expires_on, balance)
  values (p_id, p_chemical, p_location, p_expires_on, p_amount)
  on conflict (id) do nothing;
  if found then
    insert into public.movements (id, container_id, actor_id, kind, delta)
    values (p_id, p_id, auth.uid(), 'receive', p_amount);
  -- ส่งซ้ำด้วยข้อมูลเดิมคืนขวดเดิม แต่ข้อมูลใหม่ต้องไม่ถูกทิ้งเงียบ ๆ
  elsif not exists (
    select 1 from public.containers c join public.movements m on m.id = c.id
    where c.id = p_id and c.chemical_id = p_chemical and c.location = p_location
      and c.expires_on = p_expires_on and m.delta = p_amount and m.actor_id = auth.uid()
  ) then
    raise exception 'ID_REUSED';
  end if;
  return p_id;
end $$;

alter table public.profiles enable row level security;
alter table public.chemicals enable row level security;
alter table public.containers enable row level security;
alter table public.movements enable row level security;
alter table public.count_requests enable row level security;

create policy read_profiles on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select public.is_staff()));
create policy read_chemicals on public.chemicals for select to authenticated using (true);
create policy add_chemicals on public.chemicals for insert to authenticated
  with check ((select public.is_staff()));
create policy read_containers on public.containers for select to authenticated using (true);
create policy read_movements on public.movements for select to authenticated
  using (actor_id = (select auth.uid()) or (select public.is_staff()));
create policy read_count_requests on public.count_requests for select to authenticated
  using (reporter_id = (select auth.uid()) or (select public.is_staff()));

-- เขียนข้อมูลได้ผ่านฟังก์ชันเท่านั้น ยกเว้นเพิ่มชนิดสารซึ่งมี policy คุม
-- secret key ก็ห้ามแก้ประวัติ จึงถอนสิทธิ์ service_role ด้วย
revoke all on all tables in schema public from anon, authenticated, service_role;
grant select on all tables in schema public to authenticated;
grant insert on public.chemicals to authenticated;
grant select, update on public.profiles to service_role; -- scripts/create-user.mjs ใช้ตั้งบทบาท
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.is_staff(),
  public.register_container(uuid, uuid, text, date, numeric) to authenticated;
