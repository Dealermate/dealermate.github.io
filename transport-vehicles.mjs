import {getClient,cloudInventory,inventoryChoices} from './office-vehicles.mjs?v=2';
const clean=v=>String(v||'').trim();
const plate=v=>clean(v).replace(/\s/g,'');
export function createTransportVehiclePicker({form,onChange}){
 const select=document.getElementById('transportVehicleSelect'),button=document.getElementById('transportVehicleReload'),hint=document.getElementById('transportVehicleStatus');
 let options=[],generation=0;
 const local=()=>{try{const r=JSON.parse(localStorage.getItem('dealerInventory_v1')||'[]');return Array.isArray(r)?r:[];}catch{return [];}};
 function sync(){
  const number=plate(form.elements.number.value),name=clean(form.elements.car.value);
  const known=options.find(r=>r.carNo===number&&clean(r.carName)===name);
  select.value=known?known.carNo:(number||name?'__direct__':'');
 }
 function render(records){
  options=inventoryChoices(records,'헤이딜러수수료');
  select.replaceChildren(new Option('매입관리 차량 선택',''));
  for(const type of ['소매','경매']){
   const group=document.createElement('optgroup');group.label=type;
   for(const row of options.filter(r=>type==='소매'?r.type==='소매':r.type!=='소매'))group.append(new Option([row.carNo,row.carName].filter(Boolean).join(' · '),row.carNo));
   if(group.children.length)select.append(group);
  }
  select.add(new Option('직접입력','__direct__'));sync();
 }
 function apply(){
  const value=select.value;
  if(value==='__direct__'){form.elements.car.focus();return;}
  const row=options.find(r=>r.carNo===value);
  form.elements.number.value=row?.carNo||'';
  form.elements.car.value=row?.carName||'';
  onChange();sync();
 }
 // Apply before the form's bubbling input/change listeners save the draft.
 select.addEventListener('input',apply);select.addEventListener('change',apply);
 async function reload(){
  const id=++generation,records=local();render(records);
  button.disabled=true;hint.textContent='소매·경매 판매중 차량 '+options.length+'대 · 계정 차량 확인 중…';
  try{
   const c=await getClient(),{data,error}=await c.auth.getSession();
   if(id!==generation)return;
   if(error)throw error;
   if(!data.session?.user){hint.textContent='기기에 저장된 차량 '+options.length+'대 · 계정 차량은 로그인 후 새로고침해 주세요.';return;}
   const owner=data.session.user.id,cloud=await cloudInventory(c,owner);
   const current=await c.auth.getSession();if(id!==generation)return;
   if(current.error||current.data.session?.user.id!==owner)throw Error('session changed');
   const merged=new Map(records.filter(r=>r&&r.id!=null).map(r=>[String(r.id),r]));
   for(const r of cloud){const old=merged.get(String(r.id));if(!old||Number(r.updatedAt||0)>=Number(old.updatedAt||0))merged.set(String(r.id),r);}
   render([...records.filter(r=>r&&r.id==null),...merged.values()]);
   hint.textContent='소매·경매 판매중 차량 '+options.length+'대 · 선택하면 차종과 차량번호가 함께 입력됩니다.';
  }catch{if(id===generation)hint.textContent='계정 차량을 불러오지 못했습니다. 기기 목록에서 선택하거나 직접 입력해 주세요.';}
  finally{if(id===generation)button.disabled=false;}
 }
 button.addEventListener('click',reload);
 window.addEventListener('storage',e=>{if(e.key==='dealerInventory_v1')reload();});
 render(local());hint.textContent='소매·경매 판매중 차량 '+options.length+'대 · 직접 입력도 가능합니다.';
 return {sync,reload};
}
