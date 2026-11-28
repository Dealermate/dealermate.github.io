create or replace function public.register_purchase_inventory(
 p_purchase_id uuid,
 p_workspace jsonb,
 p_origin text,
 p_type text,
 p_confirm_update boolean default false,
 p_expected_id text default null,
 p_expected_updated_at timestamptz default null
) returns jsonb language plpgsql security invoker set search_path='' as $$
declare
 uid uuid:=auth.uid();
 w jsonb:=p_workspace;
 plate text;
 price bigint;
 bought date;
 candidate_ids text[];
 existing public.inventory_records%rowtype;
 old_record jsonb;
 new_record jsonb;
 info jsonb;
 record_id text;
 stamp timestamptz:=clock_timestamp();
 millis bigint;
 retail boolean;
begin
 if uid is null then raise exception '로그인이 필요합니다.'; end if;
 if p_purchase_id is null or jsonb_typeof(w) is distinct from 'object'
    or octet_length(w::text)>60000 then raise exception '품의서 내용을 확인해 주세요.'; end if;
 if p_origin is null or p_origin not in ('국산','수입') then raise exception '국산/수입을 선택해 주세요.'; end if;
 if p_type is null or p_type not in ('소매','경매') then raise exception '소매/경매를 선택해 주세요.'; end if;
 plate:=regexp_replace(coalesce(w->>'carNo',''),'[[:space:]]','','g');
 if length(plate) not between 2 and 30 then raise exception '차량번호를 입력해 주세요.'; end if;
 if coalesce(w->>'purchasePrice','') !~ '^[0-9,원[:space:]]+$' then raise exception '매입금액을 확인해 주세요.'; end if;
 price:=regexp_replace(w->>'purchasePrice','[^0-9]','','g')::bigint;
 if price<=0 or price>9007199254740991 then raise exception '매입금액을 확인해 주세요.'; end if;
 if coalesce(w->>'purchaseDate','') !~ '^\d{4}-\d{2}-\d{2}$' then raise exception '매입일을 확인해 주세요.'; end if;
 bought:=(w->>'purchaseDate')::date;
 perform pg_advisory_xact_lock(hashtextextended(uid::text,0));
 select array_agg(i.id) into candidate_ids from public.inventory_records i
 where i.user_id=uid and (i.record->>'sourcePurchaseId'=p_purchase_id::text
   or regexp_replace(coalesce(i.record->>'carNo',''),'[[:space:]]','','g')=plate);
 if coalesce(cardinality(candidate_ids),0)>1 then
  raise exception '차량번호가 중복 등록되어 있습니다. 매입관리에서 중복 차량을 먼저 확인해 주세요.';
 end if;
 if coalesce(cardinality(candidate_ids),0)=1 then
  select * into existing from public.inventory_records i where i.user_id=uid and i.id=candidate_ids[1] for update;
  if existing.record->>'status' is distinct from '판매중' then
   raise exception '완료된 차량은 자동 갱신하지 않습니다. 매입관리에서 확인해 주세요.';
  end if;
  if not coalesce(p_confirm_update,false) then
   return jsonb_build_object('needs_confirmation',true,'id',existing.id,'updated_at',existing.updated_at,
    'carNo',existing.record->>'carNo','carName',existing.record->>'carName','type',existing.record->>'type',
    'buyPrice',existing.record->'buyPrice','newBuyPrice',price);
  end if;
  if p_expected_id is distinct from existing.id or p_expected_updated_at is distinct from existing.updated_at then
   raise exception '확인 중 매입관리 내용이 변경되었습니다. 다시 등록해 주세요.';
  end if;
  record_id:=existing.id;old_record:=existing.record;
 else
  if p_expected_id is not null or coalesce(p_confirm_update,false) then raise exception '차량목록이 변경되었습니다. 다시 등록해 주세요.';end if;
  record_id:='purchase-'||p_purchase_id::text;retail:=p_type='소매';
  old_record:=jsonb_build_object(
   'id',record_id,'status','판매중','sellPrice',0,'sellDate','','note','',
   'inspectionMode',case when retail then 'auto' else 'none' end,'inspection',case when retail then 35000 else 0 end,
   'polishMode',case when retail then 'auto' else 'none' end,'polish',case when retail then 143000 else 0 end,
   'encarMode',case when retail then 'auto' else 'none' end,'encar',case when retail then 241950 else 0 end,
   'paintMode','auto','paintPanels',0,'paint',0,'wheel',0,'insurance',0,'prepExtra',0,
   'heyd',0,'intro',0,'acqTax',0,'transport',0,'purchaseFeeMode','include',
   'auctionCount',case when retail then 0 else 1 end,'automartStatus','미출품',
   'repairs','[]'::jsonb,'introItems','[]'::jsonb,'transportItems','[]'::jsonb);
 end if;
 millis:=floor(extract(epoch from stamp)*1000)::bigint;
 info:=jsonb_build_object('grade',coalesce(w->>'grade',''),'mileage',coalesce(w->>'mileage',''),
  'color',coalesce(w->>'color',''),'transmission',coalesce(w->>'transmission',''),
  'vin',coalesce(w->>'vin',''),'options',coalesce(w->>'options',''),
  'location',coalesce(w->>'location',''),'history',coalesce(w->>'history',''),
  'repairExterior',coalesce(w->>'repairExterior',''),'repairFunction',coalesce(w->>'repairFunction',''),
  'special',coalesce(w->>'special',''));
 new_record:=old_record||jsonb_build_object('id',record_id,'carNo',plate,
  'carName',coalesce(nullif(btrim(w->>'carName'),''),old_record->>'carName',''),
  'carYear',coalesce(nullif(btrim(w->>'year'),''),old_record->>'carYear',''),
  'type',p_type,'origin',p_origin,'buyDate',bought::text,'buyPrice',price,
  'sourcePurchaseId',p_purchase_id,'purchaseInfo',info,'updatedAt',millis);
 insert into public.purchase_records(id,user_id,car_no,car_name,purchase_date,purchase_price,workspace,updated_at)
 values(p_purchase_id,uid,plate,coalesce(w->>'carName',''),bought,coalesce(w->>'purchasePrice',''),w,stamp)
 on conflict(id) do update set car_no=excluded.car_no,car_name=excluded.car_name,
  purchase_date=excluded.purchase_date,purchase_price=excluded.purchase_price,workspace=excluded.workspace,updated_at=excluded.updated_at
 where purchase_records.user_id=uid;
 if not found then raise exception '품의서 저장 권한을 확인해 주세요.'; end if;
 insert into public.inventory_records(user_id,id,record,updated_at) values(uid,record_id,new_record,stamp)
 on conflict(user_id,id) do update set record=excluded.record,updated_at=excluded.updated_at;
 return jsonb_build_object('needs_confirmation',false,'id',record_id,'purchase_id',p_purchase_id,
  'updated',existing.id is not null,'record',new_record);
end;
$$;
revoke all on function public.register_purchase_inventory(uuid,jsonb,text,text,boolean,text,timestamptz) from public,anon;
grant execute on function public.register_purchase_inventory(uuid,jsonb,text,text,boolean,text,timestamptz) to authenticated;
