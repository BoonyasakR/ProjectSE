-- ผู้ใช้แล็บอ่านรายการรอนับของคนอื่นไม่ได้ แต่ต้องรู้ว่ายอดยังไม่แน่นอน จึงเปิดเผยแค่ true/false
create function public.has_pending_count(p_container uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.count_requests where container_id = p_container and resolved_by is null
  )
$$;

create view public.container_list with (security_invoker = true) as
select c.id, c.chemical_id, ch.name, ch.cas_number, ch.unit, c.location, c.expires_on,
  c.balance, c.status, c.version,
  public.has_pending_count(c.id) as uncertain,
  case
    when c.expires_on < public.bangkok_today() then 'expired'
    when c.expires_on <= public.bangkok_today() + 30 then 'soon'
    else 'ok'
  end as expiry
from public.containers c
join public.chemicals ch on ch.id = c.chemical_id;

create view public.low_stock with (security_invoker = true) as
select ch.id, ch.name, ch.unit, ch.low_threshold,
  coalesce(sum(l.balance), 0) as total,
  coalesce(bool_or(l.uncertain), false) as uncertain
from public.chemicals ch
left join public.container_list l
  on l.chemical_id = ch.id and l.status = 'active' and l.expiry <> 'expired'
group by ch.id
having coalesce(sum(l.balance), 0) < ch.low_threshold;

revoke all on public.container_list, public.low_stock from anon, authenticated;
grant select on public.container_list, public.low_stock to authenticated;
revoke execute on function public.has_pending_count(uuid) from public, anon, authenticated;
grant execute on function public.has_pending_count(uuid) to authenticated;
