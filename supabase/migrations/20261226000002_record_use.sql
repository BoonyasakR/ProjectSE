create function public.bangkok_today() returns date
language sql stable set search_path = '' as $$
  select (now() at time zone 'Asia/Bangkok')::date
$$;

create function public.record_use(
  p_id uuid, p_container uuid, p_amount numeric, p_confirm_expired boolean default false
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  c public.containers;
  m public.movements;
  r public.count_requests;
begin
  if auth.uid() is null then raise exception 'NOT_SIGNED_IN'; end if;
  if not public.valid_amount(p_amount) or p_amount = 0 then raise exception 'INVALID_AMOUNT'; end if;

  -- ล็อกขวดก่อนอ่านยอด รายการของขวดเดียวกันจึงทำทีละรายการ
  select * into c from public.containers where id = p_container for update;
  if not found then raise exception 'CONTAINER_NOT_FOUND'; end if;

  -- ส่งซ้ำ: คืนผลเดิม แต่ถ้ารหัสเดิมมากับข้อมูลใหม่ต้องไม่เงียบ
  select * into m from public.movements where id = p_id;
  if found then
    if m.container_id <> p_container or m.actor_id <> auth.uid() or m.delta <> -p_amount then
      raise exception 'ID_REUSED';
    end if;
    return jsonb_build_object('outcome', 'recorded', 'balance', c.balance);
  end if;
  select * into r from public.count_requests where id = p_id;
  if found then
    if r.container_id <> p_container or r.reporter_id <> auth.uid()
       or r.claimed_amount is distinct from p_amount then
      raise exception 'ID_REUSED';
    end if;
    return jsonb_build_object('outcome', 'pending', 'balance', c.balance);
  end if;

  if c.expires_on < public.bangkok_today() and not coalesce(p_confirm_expired, false) then
    raise exception 'EXPIRED_NEEDS_CONFIRM';
  end if;

  if c.status = 'disposed' or p_amount > c.balance then
    insert into public.count_requests (id, container_id, reporter_id, claimed_amount)
    values (p_id, p_container, auth.uid(), p_amount);
    update public.containers set version = version + 1 where id = p_container;
    return jsonb_build_object('outcome', 'pending', 'balance', c.balance);
  end if;

  insert into public.movements (id, container_id, actor_id, kind, delta)
  values (p_id, p_container, auth.uid(), 'use', -p_amount);
  update public.containers set balance = balance - p_amount, version = version + 1
  where id = p_container;
  return jsonb_build_object('outcome', 'recorded', 'balance', c.balance - p_amount);
end $$;

create function public.report_mismatch(p_id uuid, p_container uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'NOT_SIGNED_IN'; end if;
  perform 1 from public.containers where id = p_container for update;
  if not found then raise exception 'CONTAINER_NOT_FOUND'; end if;
  insert into public.count_requests (id, container_id, reporter_id)
  values (p_id, p_container, auth.uid()) on conflict (id) do nothing;
  if found then
    update public.containers set version = version + 1 where id = p_container;
  -- ส่งซ้ำระหว่างรอนับไม่เป็นไร แต่ถ้านับไปแล้วหรือเป็นขวดอื่น ต้องไม่ตอบว่าเก็บแล้ว
  elsif not exists (
    select 1 from public.count_requests
    where id = p_id and container_id = p_container and reporter_id = auth.uid()
      and claimed_amount is null and resolved_by is null
  ) then
    raise exception 'ID_REUSED';
  end if;
end $$;

revoke execute on function public.bangkok_today(),
  public.record_use(uuid, uuid, numeric, boolean),
  public.report_mismatch(uuid, uuid) from public, anon, authenticated;
grant execute on function public.bangkok_today(),
  public.record_use(uuid, uuid, numeric, boolean),
  public.report_mismatch(uuid, uuid) to authenticated;
