import {createPurchaseInventoryRegistration} from './purchase-inventory.mjs?v=3';
export const normalizeCarNumber=value=>String(value||'').replace(/\s/g,'').toUpperCase();
export function purchaseIsRegistered(doc,ids,plates){const number=normalizeCarNumber(doc.car_no);return ids.has(String(doc.id))||!!number&&plates.has(number);}
export function createInventoryPurchasePicker({getClient,onInventoryChanged}){
 const $=id=>document.getElementById(id),dialog=$('inventoryPurchaseListDialog');
 // Native modal dialogs must not live inside the hidden vehicle editor.
 document.body.append(dialog,$('purchaseInventoryDialog'));
 const importStatus=$('inventoryPurchaseImportStatus');
 if(importStatus.closest('#overlay'))document.querySelector('main.app').append(importStatus);
 let documents=[],registeredIds=new Set(),registeredPlates=new Set(),chosen=null,owner=null,requestVersion=0,selecting=false,loading=false;
 async function user(){const client=getClient();if(!client)throw Error('저장 서비스를 불러오지 못했습니다.');const {data,error}=await client.auth.getSession();if(error)throw error;return data?.session?.user||null;}
 const registration=createPurchaseInventoryRegistration({getClient,getUser:user,
  getValues:()=>chosen?.workspace||{},getCurrentId:()=>chosen?.id||null,
  setCurrentId:id=>{if(chosen){chosen.id=id;registeredIds.add(String(id));const number=normalizeCarNumber(chosen.car_no);if(number)registeredPlates.add(number);}},
  saveDraft:()=>{},setStatus:message=>{$('inventoryPurchaseImportStatus').textContent=message;onInventoryChanged();}
 });
 function text(tag,value){const node=document.createElement(tag);node.textContent=value;return node;}
 function render(){
  const list=$('inventoryPurchaseListRows'),q=$('inventoryPurchaseListSearch').value.trim().toLowerCase();list.replaceChildren();
  const visible=documents.filter(doc=>(!$('inventoryPurchaseOnlyMissing').checked||!purchaseIsRegistered(doc,registeredIds,registeredPlates))&&[doc.car_no,doc.car_name].join(' ').toLowerCase().includes(q));
  for(const doc of visible){
   const registered=purchaseIsRegistered(doc,registeredIds,registeredPlates),row=document.createElement('article'),copy=document.createElement('div'),button=text('button',registered?'등록됨':'매입관리 등록');row.className='picker-row';button.type='button';button.className='btn '+(registered?'ghost':'primary');button.disabled=registered||selecting||loading;
   copy.append(text('strong',[doc.car_no||'차량번호 없음',doc.car_name||'차명 없음'].join(' · ')),text('p','매입일 '+(doc.purchase_date||'미입력')+' · 매입금액 '+(doc.purchase_price||'미입력')));
   button.onclick=()=>selectDocument(doc);row.append(copy,button);list.append(row);
  }
  if(!visible.length)list.append(text('p',loading?'불러오는 중…':documents.length?'조건에 맞는 미등록 품의서가 없습니다.':'저장된 품의서가 없습니다.'));
 }
 async function fetchRows(table,columns,userId,version){
  const all=[];
  for(let offset=0;;offset+=500){
   const result=await getClient().from(table).select(columns).eq('user_id',userId).order('updated_at',{ascending:false}).order('id',{ascending:false}).range(offset,offset+499);
   if(version!==requestVersion)return null;if(result.error)throw result.error;all.push(...result.data);if(result.data.length<500)return all;
  }
 }
 async function reload(){
  const version=++requestVersion;loading=true;documents=[];registeredIds=new Set();registeredPlates=new Set();$('inventoryPurchaseListReload').disabled=true;$('inventoryPurchaseListStatus').textContent='저장목록과 등록 여부를 확인하고 있습니다.';render();
  try{
   const current=await user();if(!current)throw Error('홈에서 같은 계정으로 로그인해 주세요.');if(version!==requestVersion)return;owner=current.id;
   const [docs,inventory]=await Promise.all([
    fetchRows('purchase_records','id,car_no,car_name,purchase_date,purchase_price,updated_at',owner,version),
    fetchRows('inventory_records','id,sourcePurchaseId:record->>sourcePurchaseId,carNo:record->>carNo,updated_at',owner,version)
   ]);
   const latest=await user();if(version!==requestVersion)return;if(latest?.id!==owner)throw Error('로그인 계정이 변경되었습니다.');
   if(!docs||!inventory)return;documents=docs;
   for(const row of inventory){if(row.sourcePurchaseId)registeredIds.add(String(row.sourcePurchaseId));const number=normalizeCarNumber(row.carNo);if(number)registeredPlates.add(number);}
   $('inventoryPurchaseListStatus').textContent='품의서 '+docs.length+'건 · 차량번호 또는 연동정보가 같은 차량은 등록됨으로 표시합니다.';
  }catch(error){if(version===requestVersion){documents=[];$('inventoryPurchaseListStatus').textContent=error.message||'목록을 불러오지 못했습니다. 다시 시도해 주세요.';}}
  finally{if(version===requestVersion){loading=false;$('inventoryPurchaseListReload').disabled=false;render();}}
 }
 async function selectDocument(doc){
  if(selecting||loading)return;selecting=true;render();const version=requestVersion,expected=owner;
  try{
   const current=await user();if(current?.id!==expected)throw Error('로그인 계정이 변경되었습니다. 목록을 다시 열어 주세요.');
   const {data,error}=await getClient().from('purchase_records').select('id,user_id,car_no,workspace').eq('user_id',expected).eq('id',doc.id).single();if(error)throw error;
   const after=await user();if(version!==requestVersion||!dialog.open)return;if(after?.id!==expected||data.user_id!==expected)throw Error('로그인 계정이 변경되었습니다.');
   chosen=data;dialog.close();registration.open();
  }catch(error){if(version===requestVersion)$('inventoryPurchaseListStatus').textContent=error.message||'품의서를 불러오지 못했습니다.';}
  finally{selecting=false;render();}
 }
 $('inventoryPurchaseListOpen').onclick=()=>{if(dialog.open)return;$('inventoryPurchaseImportStatus').textContent='';$('inventoryPurchaseListSearch').value='';dialog.showModal();reload();};
 $('inventoryPurchaseListClose').onclick=()=>dialog.close();
 dialog.addEventListener('close',()=>{++requestVersion;loading=false;selecting=false;$('inventoryPurchaseListReload').disabled=false;});
 $('inventoryPurchaseListReload').onclick=()=>{if(!selecting)reload();};$('inventoryPurchaseListSearch').oninput=render;$('inventoryPurchaseOnlyMissing').onchange=render;
 const client=getClient();if(client)client.auth.onAuthStateChange((_event,session)=>{if(owner&&session?.user?.id!==owner){++requestVersion;documents=[];chosen=null;owner=null;registeredIds.clear();registeredPlates.clear();if(dialog.open)dialog.close();if($('purchaseInventoryDialog').open)$('purchaseInventoryDialog').close();render();$('inventoryPurchaseImportStatus').textContent='홈에서 같은 계정으로 로그인해 주세요.';}});
 return{open:()=>$('inventoryPurchaseListOpen').click()};
}
