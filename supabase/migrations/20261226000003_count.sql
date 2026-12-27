-- เก็บเลขที่นับได้ไว้ด้วย เพราะ delta อย่างเดียวบอกไม่ได้ว่าการส่งซ้ำเป็นผลนับเดิมหรือไม่
alter table public.movements add column counted numeric(12, 3);

create function public.count_container(
  p_id uuid, p_container uuid, p_counted numeric, p_reason text, p_version integer
) returns numeric language plpgsql security definer set search_path = '' as $$
declare
  c public.containers;
  m public.movements;
begin
  perform public.require_staff();
  if not public.valid_amount(p_counted) then raise exception 'INVALID_AMOUNT'; end if;
  if btrim(coalesce(p_reason, '')) = '' then raise exception 'REASON_REQUIRED'; end if;

  select * into c from public.containers where id = p_container for update;
  if not found then raise exception 'CONTAINER_NOT_FOUND'; end if;

  -- ส่งซ้ำ: คืนยอดปัจจุบัน แต่ถ้ารหัสเดิมมากับผลนับใหม่ต้องไม่เงียบ
  select * into m from public.movements where id = p_id;
  if found then
    if m.container_id <> p_container or m.actor_id <> auth.uid()
       or m.counted is distinct from p_counted or m.reason is distinct from btrim(p_reason) then
      raise exception 'ID_REUSED';
    end if;
    return c.balance;
  end if;

  if c.version is distinct from p_version then raise exception 'CHANGED_WHILE_COUNTING'; end if;

  -- ยอดที่นับได้รวมการหยิบที่แจ้งไว้แล้ว จึงบันทึกแค่ส่วนต่าง ไม่ตัด claimed_amount ซ้ำ
  insert into public.movements (id, container_id, actor_id, kind, delta, reason, counted)
  values (p_id, p_container, auth.uid(), 'adjust', p_counted - c.balance, btrim(p_reason), p_counted);
  update public.count_requests set resolved_by = p_id
  where container_id = p_container and resolved_by is null;
  update public.containers
  set balance = p_counted,
      version = version + 1,
      status = case when p_counted > 0 then 'active' else status end
  where id = p_container;
  return p_counted;
end $$;

create function public.dispose_container(p_id uuid, p_container uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  c public.containers;
  m public.movements;
begin
  perform public.require_staff();
  select * into c from public.containers where id = p_container for update;
  if not found then raise exception 'CONTAINER_NOT_FOUND'; end if;
  -- ดูรหัสก่อนสถานะ เพราะขวดอาจกลับมาใช้งานแล้วก่อนที่คำสั่งเดิมจะส่งซ้ำมาถึง
  select * into m from public.movements where id = p_id;
  if found then
    if m.container_id <> p_container or m.actor_id <> auth.uid() or m.kind <> 'dispose' then
      raise exception 'ID_REUSED';
    end if;
    return;
  end if;
  if c.status = 'disposed' then return; end if;
  insert into public.movements (id, container_id, actor_id, kind, delta)
  values (p_id, p_container, auth.uid(), 'dispose', -c.balance);
  update public.containers set balance = 0, status = 'disposed', version = version + 1
  where id = p_container;
end $$;

revoke execute on function public.count_container(uuid, uuid, numeric, text, integer),
  public.dispose_container(uuid, uuid) from public, anon, authenticated;
grant execute on function public.count_container(uuid, uuid, numeric, text, integer),
  public.dispose_container(uuid, uuid) to authenticated;
