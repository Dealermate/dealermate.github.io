-- Skip the Friday of the registration/reset week (weeks start on Monday).
create or replace function public.inventory_registration_friday(p_date date) returns date
language sql immutable security invoker set search_path='' as $$
 select p_date + (5-extract(isodow from p_date)::integer);
$$;
revoke all on function public.inventory_registration_friday(date) from public;
grant execute on function public.inventory_registration_friday(date) to authenticated;

create or replace function public.inventory_tick_auction(p_record jsonb,p_today date) returns jsonb language plpgsql immutable security invoker set search_path='' as $$
declare anchor date; rounds integer; steps integer;
begin
 if coalesce(p_record->>'type','') not in ('경매','경매(오토마트)') or p_record->>'status' is distinct from '판매중' then return p_record;end if;
 rounds:=case when coalesce(p_record->>'auctionCount','') ~ '^[0-9]{1,7}$' then (p_record->>'auctionCount')::integer else 0 end;
 begin anchor:=(p_record->>'auctionCountAsOf')::date;exception when others then anchor:=null;end;
 if anchor is null then return p_record||jsonb_build_object('auctionCount',rounds,'auctionCountAsOf',public.inventory_registration_friday(p_today)::text);end if;
 if anchor>p_today then return p_record;end if;
 steps:=public.inventory_friday_steps(anchor,p_today);
 if steps=0 then return p_record;end if;
 return p_record||jsonb_build_object('auctionCount',rounds+steps,'auctionCountAsOf',p_today::text);
end;
$$;
create or replace function public.inventory_auction_anchor_trigger() returns trigger language plpgsql security invoker set search_path='' as $$
declare today date:=(now() at time zone 'Asia/Seoul')::date; previous jsonb; old_active boolean; manual boolean;
begin
 manual:=coalesce(new.record->>'auctionCountManualSet','false')='true';
 new.record:=new.record-'auctionCountManualSet';
 if tg_op='INSERT' then
  if coalesce(new.record->>'type','') in ('경매','경매(오토마트)') and new.record->>'status'='판매중' then
   new.record:=new.record||jsonb_build_object('auctionCountAsOf',public.inventory_registration_friday(today)::text);
  end if;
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
  if manual or not old_active then new.record:=new.record||jsonb_build_object('auctionCountAsOf',public.inventory_registration_friday(today)::text);end if;
  new.record:=public.inventory_tick_auction(new.record,today);
 end if;
 return new;
end;
$$;
