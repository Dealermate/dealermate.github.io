CREATE OR REPLACE FUNCTION public.inventory_auction_anchor_trigger()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare today date:=(now() at time zone 'Asia/Seoul')::date; previous jsonb; old_active boolean; manual boolean;
begin
 -- ON CONFLICT runs INSERT triggers before UPDATE triggers. Preserve the
 -- incoming manual marker and anchor until the UPDATE path consumes them.
 if tg_op='INSERT' then
  if exists(select 1 from public.inventory_records r where r.user_id=new.user_id and r.id=new.id) then
   return new;
  end if;
 end if;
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
$function$
