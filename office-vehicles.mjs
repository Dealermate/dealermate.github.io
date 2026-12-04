const INVENTORY='dealerInventory_v1';
const URL='https://crmeeegayzezeqhgkagx.supabase.co';
const KEY='sb_publishable_6wpAz2ELkD2Eh2ircwzVGw_78QKns9C';
const plate=value=>String(value||'').replace(/\s/g,'').trim();
export function inventoryChoices(records,requestType=''){
 const map=new Map();
 for(const record of records){
  if(!record||typeof record!=='object')continue;
  const number=plate(record.carNo);
  if(!number)continue;
  const old=map.get(number);
  if(!old||Number(record.updatedAt||0)>=Number(old.updatedAt||0))map.set(number,{...record,carNo:number});
 }
 return [...map.values()].filter(r=>r.status==='판매중'&&(r.type==='소매'||(requestType==='헤이딜러수수료'&&['경매','경매(오토마트)'].includes(r.type)))).sort((a,b)=>a.carNo.localeCompare(b.carNo,'ko'));
}
function localInventory(){
 try{const value=JSON.parse(localStorage.getItem(INVENTORY)||'[]');return Array.isArray(value)?value:[];}catch{return [];}
}
let sdkPromise,client;
export function getClient(){
 if(client)return Promise.resolve(client);
 if(!sdkPromise)sdkPromise=new Promise((resolve,reject)=>{
  if(window.supabase?.createClient){resolve(window.supabase);return;}
  const script=document.createElement('script');
  script.src='https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.8/dist/umd/supabase.js';
  const timer=setTimeout(()=>{script.remove();reject(Error('timeout'));},12000);
  script.onload=()=>{clearTimeout(timer);window.supabase?.createClient?resolve(window.supabase):reject(Error('sdk'));};
  script.onerror=()=>{clearTimeout(timer);script.remove();reject(Error('sdk'));};
  document.head.append(script);
 }).then(sdk=>{client=sdk.createClient(URL,KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}});return client;}).catch(e=>{sdkPromise=null;throw e;});
 return sdkPromise;
}
export async function cloudInventory(c,userId){
 const records=[];
 for(let offset=0;;offset+=1000){
  const {data,error}=await c.from('inventory_records')
   .select('id,carNo:record->>carNo,carName:record->>carName,type:record->>type,status:record->>status,updatedAt:record->>updatedAt,updated_at')
   .eq('user_id',userId).order('id').range(offset,offset+999);
  if(error)throw error;
  for(const row of data||[])records.push({...row,updatedAt:Number(row.updatedAt)||Date.parse(row.updated_at)||0});
  if(!data||data.length<1000)break;
 }
 return records;
}
export function createVehiclePicker({form,onChange}){
 const select=document.getElementById('carNumberSelect'),directField=document.getElementById('carNumberDirectField'),input=form.elements.carNumber;
 const hint=document.getElementById('vehicleLoadStatus'),button=document.getElementById('reloadVehicles');
 let options=[],direct=false,generation=0,allRecords=[],renderedCategory=null;
 const scopeLabel=()=>form.elements.requestType.value==='헤이딜러수수료'?'소매·경매 판매중 차량':'소매 판매중 차량';
 function sync(force=false){
  if(renderedCategory!==form.elements.requestType.value)render(allRecords);
  const value=plate(input.value);
  if(force)direct=!!value&&!options.some(x=>x.carNo===value);
  if(direct){select.value='__direct__';directField.hidden=false;syncSaleDirect(true);return;}
  const known=options.some(x=>x.carNo===value);
  select.value=known?value:value?'__direct__':'';
  directField.hidden=!value||known;
  syncSaleDirect(!!value&&!known);
 }
 function syncSaleDirect(isDirect){
  const field=document.getElementById('saleVehicleDirectField');
  if(field)field.hidden=form.elements.requestType.value!=='매도차량정보'||!isDirect;
 }
 function render(records){
  allRecords=records;
  renderedCategory=form.elements.requestType.value;
  options=inventoryChoices(records,renderedCategory);
  select.replaceChildren(new Option('차량번호 선택',''));
  for(const row of options){
   const label=[row.carNo,row.carName,row.status].filter(Boolean).join(' · ');
   select.add(new Option(label,row.carNo));
  }
  select.add(new Option('직접입력','__direct__'));sync();
  hint.textContent=scopeLabel()+' '+options.length+'대 · 목록에 없으면 직접입력을 선택해 주세요.';
 }
 function applySelection(){
  const selected=select.value;
  direct=selected==='__direct__';
  if(direct){input.value='';form.elements.saleVehicle.value='';sync();input.focus();}
  else{
   input.value=selected;
   const row=options.find(row=>row.carNo===selected);
   form.elements.saleVehicle.value=row?[row.carName,row.carNo].filter(Boolean).join(' '):'';
   sync();
  }
  onChange();
 }
 // Native selects emit input before change. Apply the new value at the target
 // before the form's input listener refreshes the picker from the hidden field.
 select.addEventListener('input',applySelection);
 select.addEventListener('change',applySelection);
 async function reload(){
  const id=++generation,local=localInventory();render(local);
  button.disabled=true;hint.textContent='기기 차량 '+options.length+'대 · 매입관리 계정 확인 중…';
  try{
   const c=await getClient(),{data,error}=await c.auth.getSession();
   if(error)throw error;
   if(id!==generation)return;
   if(!data.session?.user){hint.textContent=options.length?'기기에 저장된 차량 '+options.length+'대 · 계정 차량은 로그인 후 불러올 수 있습니다.':'매입관리 차량이 없습니다. 직접입력하거나 홈에서 로그인 후 목록을 새로고침해 주세요.';return;}
   const userId=data.session.user.id,cloud=await cloudInventory(c,userId);
   const {data:current,error:sessionError}=await c.auth.getSession();
   if(id!==generation)return;
   if(sessionError||current.session?.user.id!==userId)throw Error('session changed');
   const merged=new Map(local.filter(r=>r&&r.id!=null).map(r=>[String(r.id),r]));
   for(const record of cloud){
    const old=merged.get(String(record.id));
    if(!old||Number(record.updatedAt||0)>=Number(old.updatedAt||0))merged.set(String(record.id),record);
   }
   render([...local.filter(r=>r&&r.id==null),...merged.values()]);
   hint.textContent=options.length?scopeLabel()+' '+options.length+'대 · 목록에 없으면 직접입력을 선택해 주세요.':scopeLabel()+'이 없습니다. 직접입력을 선택해 주세요.';
  }catch{
   if(id===generation)hint.textContent='계정 차량을 불러오지 못했습니다. 기기 목록에서 선택하거나 직접입력해 주세요.';
  }finally{if(id===generation)button.disabled=false;}
 }
 button.onclick=reload;render(localInventory());sync(true);
 return {sync,reload};
}
