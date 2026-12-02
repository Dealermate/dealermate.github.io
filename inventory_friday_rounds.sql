create extension if not exists pg_cron with schema pg_catalog;

create function public.inventory_friday_steps(p_from date,p_to date) returns integer language sql immutable security invoker set search_path='' as $$
 select greatest(0, ((p_to-((extract(isodow from p_to)::integer+2)%7))-(p_from-((extract(isodow from p_from)::integer+2)%7)))/7);
$$;
create function public.inventory_tick_auction(p_record jsonb,p_today date) returns jsonb language plpgsql immutable security invoker set search_path='' as $$
declare anchor date; rounds integer; steps integer;
begin
 if coalesce(p_record->>'type','') not in ('경매','경매(오토마트)') or p_record->>'status' is distinct from '판매중' then return p_record;end if;
 rounds:=case when coalesce(p_record->>'auctionCount','') ~ '^[0-9]{1,7}$' then (p_record->>'auctionCount')::integer else 0 end;
 begin anchor:=(p_record->>'auctionCountAsOf')::date;exception when others then anchor:=null;end;
 if anchor is null or anchor>p_today then return p_record||jsonb_build_object('auctionCount',rounds,'auctionCountAsOf',p_today::text);end if;
 steps:=public.inventory_friday_steps(anchor,p_today);
 if steps=0 then return p_record;end if;
 return p_record||jsonb_build_object('auctionCount',rounds+steps,'auctionCountAsOf',p_today::text);
end;
$$;
create function public.inventory_auction_anchor_trigger() returns trigger language plpgsql security invoker set search_path='' as $$
declare today date:=(now() at time zone 'Asia/Seoul')::date; previous jsonb; old_active boolean; manual boolean;
begin
 manual:=coalesce(new.record->>'auctionCountManualSet','false')='true';
 new.record:=new.record-'auctionCountManualSet';
 if tg_op='INSERT' then
  new.record:=public.inventory_tick_auction(new.record,today);
  return new;
 end if;
 old_active:=coalesce(old.record->>'type','') in ('경매','경매(오토마트)') and old.record->>'status'='판매중';
 if old_active then
  previous:=public.inventory_tick_auction(old.record,today);
  if not manual and coalesce(new.record->>'auctionCountAsOf','')<=coalesce(previous->>'auctionCountAsOf','') then
   new.record:=new.record||jsonb_build_object('auctionCount',coalesce(previous->'auctionCount','0'::jsonb),'auctionCountAsOf',previous->>'auctionCountAsOf');
  end if;
 end if;
 if coalesce(new.record->>'type','') in ('경매','경매(오토마트)') and new.record->>'status'='판매중' then
  if manual or not old_active then new.record:=new.record||jsonb_build_object('auctionCountAsOf',today::text);end if;
  new.record:=public.inventory_tick_auction(new.record,today);
 end if;
 return new;
end;
$$;
create trigger inventory_auction_anchor before insert or update on public.inventory_records for each row execute function public.inventory_auction_anchor_trigger();

update public.inventory_records set record=record||jsonb_build_object('auctionCountAsOf',((now() at time zone 'Asia/Seoul')::date)::text)
 where record->>'type' in ('경매','경매(오토마트)') and record->>'status'='판매중';

create function public.advance_inventory_auction_rounds() returns integer language plpgsql security invoker set search_path='' as $$
declare changed integer;today date:=(now() at time zone 'Asia/Seoul')::date;
begin
 update public.inventory_records
 set record=public.inventory_tick_auction(record,today)||jsonb_build_object('updatedAt',floor(extract(epoch from now())*1000)::bigint),updated_at=now()
 where record->>'type' in ('경매','경매(오토마트)') and record->>'status'='판매중' and public.inventory_tick_auction(record,today) is distinct from record;
 get diagnostics changed=row_count;return changed;
end;
$$;
revoke all on function public.advance_inventory_auction_rounds() from public,anon,authenticated;
revoke all on function public.inventory_auction_anchor_trigger() from public;
revoke all on function public.inventory_friday_steps(date,date),public.inventory_tick_auction(jsonb,date) from public;
grant execute on function public.inventory_friday_steps(date,date),public.inventory_tick_auction(jsonb,date) to authenticated;
select cron.schedule('inventory-friday-auction-rounds','0 15 * * 4',$job$select public.advance_inventory_auction_rounds();$job$);
