export function validatePurchaseInventory(values){
 const carNo=String(values.carNo||'').replace(/\s/g,'');
 if(carNo.length<2||carNo.length>30)throw Error('차량번호를 입력해 주세요.');
 const raw=String(values.purchasePrice||'').trim();
 if(!/^[0-9,원\s]+$/.test(raw))throw Error('매입금액을 확인해 주세요.');
 const price=Number(raw.replace(/[^0-9]/g,''));
 if(!Number.isSafeInteger(price)||price<=0)throw Error('0원보다 큰 매입금액을 입력해 주세요.');
 const day=String(values.purchaseDate||''),match=/^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
 if(!match)throw Error('매입일을 확인해 주세요.');
 const date=new Date(Date.UTC(+match[1],+match[2]-1,+match[3]));
 if(date.getUTCFullYear()!==+match[1]||date.getUTCMonth()!==+match[2]-1||date.getUTCDate()!==+match[3])throw Error('매입일을 확인해 주세요.');
 return{carNo,price,date:day};
}
export function cacheInventoryRecord(storage,record){
 let rows=[];try{const value=JSON.parse(storage.getItem('dealerInventory_v1')||'[]');if(Array.isArray(value))rows=value;}catch{}
 const next=rows.filter(row=>row&&String(row.id)!==String(record.id));next.push(record);
 storage.setItem('dealerInventory_v1',JSON.stringify(next));
}
export function createPurchaseInventoryRegistration({getClient,getUser,getValues,getCurrentId,setCurrentId,saveDraft,setStatus,saveDocuments}){
 const $=id=>document.getElementById(id),open=$('purchaseInventoryOpen'),dialog=$('purchaseInventoryDialog'),submit=$('purchaseInventorySubmit'),cancel=$('purchaseInventoryCancel'),message=$('purchaseInventoryStatus');
 let busy=false,snapshot=null,sourceId=null,owner=null;
 const fingerprint=value=>JSON.stringify(value);
 function controls(value){busy=value;submit.disabled=value;open.disabled=value;cancel.disabled=value;}
 function errorText(error){return error?.message||'등록하지 못했습니다. 잠시 후 다시 시도해 주세요.';}
 open.onclick=async()=>{
  if(busy||window.purchaseCloudBusy||window.purchaseExportBusy||window.purchaseDocuments&&!window.purchaseDocuments.ready())return;message.textContent='';controls(true);
  try{
   const values=getValues(),summary=validatePurchaseInventory(values),user=await getUser();
   if(!user)throw Error('홈에서 로그인한 뒤 등록해 주세요.');
   if(fingerprint(values)!==fingerprint(getValues()))throw Error('내용이 변경되었습니다. 다시 등록해 주세요.');
   owner=user.id;snapshot={...values};sourceId=getCurrentId()||crypto.randomUUID();
   $('purchaseInventoryType').value=values.saleType==='소매'||values.saleType==='경매'?values.saleType:'';
   $('purchaseInventoryOrigin').value='';
   $('purchaseInventorySummary').textContent=[summary.carNo+' · '+(values.carName||'차명 미입력'),'연식 '+(values.year||'미입력'),'매입일 '+summary.date,'매입금액 '+summary.price.toLocaleString('ko-KR')+'원'].join('\n');
   dialog.showModal();
  }catch(error){setStatus(errorText(error));alert(errorText(error));}
  finally{controls(false);}
 };
 cancel.onclick=()=>{if(!busy)dialog.close();};
 dialog.addEventListener('cancel',event=>{if(busy)event.preventDefault();});
 submit.onclick=async()=>{
  if(busy||!snapshot||window.purchaseCloudBusy||window.purchaseDocuments&&!window.purchaseDocuments.ready())return;
  window.setPurchaseCloudBusy?.(true);
  controls(true);message.textContent='등록 중…';
  try{
   if(fingerprint(snapshot)!==fingerprint(getValues()))throw Error('품의서 내용이 변경되었습니다. 취소 후 다시 등록해 주세요.');
   const type=$('purchaseInventoryType').value,origin=$('purchaseInventoryOrigin').value;
   if(!['소매','경매'].includes(type))throw Error('소매/경매를 선택해 주세요.');
   if(!['국산','수입'].includes(origin))throw Error('국산/수입을 선택해 주세요.');
   const user=await getUser();if(!user||user.id!==owner)throw Error('로그인 계정이 변경되었습니다. 다시 등록해 주세요.');
   const c=getClient(),args={p_purchase_id:sourceId,p_workspace:{...snapshot,saleType:type},p_origin:origin,p_type:type};
   let {data,error}=await c.rpc('register_purchase_inventory',args);
   if(error)throw error;
   if(data?.needs_confirmation){
    const oldPrice=Number(data.buyPrice||0).toLocaleString('ko-KR'),newPrice=Number(data.newBuyPrice||0).toLocaleString('ko-KR');
    if(!confirm('이미 등록된 차량번호입니다.\n차량번호: '+(data.carNo||'번호 확인')+'\n\n매입금액 '+oldPrice+'원 → '+newPrice+'원\n품의서의 차량정보·매입일·금액과 선택한 구분으로 갱신할까요?\n수리비·판매금액 등 별도 입력은 유지됩니다.')){message.textContent='갱신을 취소했습니다.';return;}
    if(fingerprint(snapshot)!==fingerprint(getValues()))throw Error('품의서 내용이 변경되었습니다. 다시 등록해 주세요.');
    const current=await getUser();if(current?.id!==owner)throw Error('로그인 계정이 변경되었습니다.');
    ({data,error}=await c.rpc('register_purchase_inventory',{...args,p_confirm_update:true,p_expected_id:data.id,p_expected_updated_at:data.updated_at}));
    if(error)throw error;
   }
   if(!data?.record||!data?.purchase_id)throw Error('등록 결과를 확인하지 못했습니다. 같은 버튼으로 다시 확인해 주세요.');
   const userAfter=await getUser();if(userAfter?.id!==owner)throw Error('계정이 변경되었습니다. 원래 계정으로 등록 결과를 확인해 주세요.');
   let documentWarning='';
   if(saveDocuments){try{await saveDocuments(c,userAfter,data.purchase_id);}catch(error){documentWarning=' 서류 사진은 저장하지 못했습니다. 품의서의 저장 버튼으로 다시 저장해 주세요.';}}
   const finalUser=await getUser();if(finalUser?.id!==owner)throw Error('계정이 변경되었습니다. 원래 계정으로 저장목록을 확인해 주세요.');
   let cached=true;
   if(fingerprint(snapshot)===fingerprint(getValues())){
    setCurrentId(data.purchase_id);
    const field=document.querySelector('[data-k="saleType"]');if(field)field.value=type;
    try{saveDraft();}catch{cached=false;}
   }
   try{cacheInventoryRecord(localStorage,data.record);}catch{cached=false;}
   const result=data.updated?'매입관리 차량을 갱신했습니다.':'매입관리에 판매중 차량으로 등록했습니다.';
   message.replaceChildren(document.createTextNode(result+documentWarning+(cached?'':' 기기 저장공간이 부족하지만 계정에는 저장되었습니다.')));
   const link=document.createElement('a');link.href='inventory.html';link.className='smallbtn';link.textContent='매입관리 열기';link.style.cssText='display:block;text-align:center;margin-top:12px';message.append(link);
   setStatus(result+documentWarning+' · '+data.record.carNo);snapshot={...getValues()};
   submit.hidden=true;
  }catch(error){message.textContent=errorText(error);setStatus('매입관리 등록 실패 · '+errorText(error));}
  finally{controls(false);window.setPurchaseCloudBusy?.(false);}
 };
 dialog.addEventListener('close',()=>{submit.hidden=false;snapshot=null;});
 return{open:()=>open.click()};
}
