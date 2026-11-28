import {buildOfficeMessage,formatAmount,officeRequestTitle} from './office-message.mjs?v=7';
import {createVehiclePicker} from './office-vehicles.mjs?v=5';
const $=id=>document.getElementById(id),form=$('officeForm');
const DRAFT='dealermateOfficeRequestDraftV1',RECORDS='dealermateOfficeRequestsV1';
let activeId=null,timer,vehiclePicker;
function status(s){$('status').textContent=s;clearTimeout(timer);timer=setTimeout(()=>$('status').textContent='',6000);}
function read(k,fallback){try{return JSON.parse(localStorage.getItem(k)||'null')??fallback;}catch{return fallback;}}
function write(k,v){try{localStorage.setItem(k,JSON.stringify(v));return true;}catch{status('저장하지 못했습니다. 문구를 복사해 보관해 주세요.');return false;}}
function values(){return Object.fromEntries(new FormData(form));}
function refresh(save=true){
 const sale=form.elements.requestType.value==='매도차량정보';

 const slot=$(sale?'saleVehicleSlot':'generalVehicleSlot');
 const block=$('vehiclePickerBlock');
 if(block.parentElement!==slot)slot.append(block);
 $('vehiclePickerLabel').textContent=sale?'0. 차량정보':'차량번호 · 선택';
 $('saleVehicleDirectField').hidden=!sale;

 $('saleSection').hidden=!sale;
 $('paymentSection').hidden=sale||form.elements.requestType.value==='기타요청';
 $('memoSection').hidden=sale;
 $('requestDetailField').hidden=sale;
 $('customBankField').hidden=form.elements.bank.value!=='직접입력';
 $('saleReceiptDetailField').hidden=!sale || !['현금영수증','세금계산서','직접입력'].includes(form.elements.saleReceipt.value);
 $('preview').textContent=buildOfficeMessage(values());
 if(vehiclePicker)vehiclePicker.sync();
 if(save)write(DRAFT,values());
}
function apply(data){if(data.requestType==='매도차량정보'&&typeof data.saleVehicle!=='string')data={...data,saleVehicle:String(data.request||'')};form.reset();for(const e of form.elements)if(e.name&&typeof data[e.name]==='string')e.value=data[e.name];for(const key of ['amount','salePrice','saleTransferCost'])form.elements[key].value=formatAmount(form.elements[key].value);if(vehiclePicker)vehiclePicker.sync(true);refresh(false);}
apply(read(DRAFT,{}));let snapshot=JSON.stringify(values());
const raw=read(RECORDS,[]);let records=Array.isArray(raw)?raw.filter(x=>x&&typeof x.id==='string'&&x.data&&typeof x.data==='object'):[];
form.onsubmit=e=>e.preventDefault();
form.addEventListener('input',e=>{if(['amount','salePrice','saleTransferCost'].includes(e.target.name))e.target.value=formatAmount(e.target.value);refresh();});
form.addEventListener('change',()=>refresh());
$('reset').onclick=()=>{if(!confirm('작성 중인 요청을 비울까요? 저장한 업무요청은 유지됩니다.'))return;activeId=null;form.reset();if(vehiclePicker)vehiclePicker.sync(true);refresh();snapshot=JSON.stringify(values());render();};
$('save').onclick=()=>{
 const data=values();if(!data.requestType&&!data.request.trim()){status('업무를 선택하거나 요청내용을 입력해 주세요.');form.elements.requestType.focus();return;}
 if(data.requestType==='기타요청'&&!data.request.trim()){status('기타 요청내용을 입력해 주세요.');form.elements.request.focus();return;}
 const item={id:activeId||crypto.randomUUID(),data,updatedAt:new Date().toISOString()};
 const next=[item,...records.filter(x=>x.id!==item.id)];if(!write(RECORDS,next))return;
 records=next;activeId=item.id;snapshot=JSON.stringify(values());render();status('업무요청을 저장했습니다.');
};
function render(){
 $('recordCount').textContent=records.length;$('editing').textContent=activeId?'저장한 요청을 수정 중입니다. 저장하면 같은 요청에 반영됩니다.':'새 업무요청 작성 중';
 const list=$('records'),q=$('search').value.trim().toLowerCase();list.replaceChildren();
 const visible=records.filter(x=>[x.data.requestType,x.data.request,x.data.carNumber,x.data.saleVehicle].join(' ').toLowerCase().includes(q));
 for(const item of visible){
  const row=document.createElement('article');row.className='record-row';
  const title=document.createElement('strong');title.textContent=[item.data.requestType==='매도차량정보'?['매도차량정보',item.data.saleVehicle].filter(Boolean).join(' · '):officeRequestTitle(item.data),item.data.carNumber?'('+item.data.carNumber+')':''].filter(Boolean).join(' ');
  const summary=document.createElement('p');summary.textContent=item.data.requestType==='기타요청'?(item.updatedAt?new Date(item.updatedAt).toLocaleString('ko-KR'):''):(item.data.requestType==='매도차량정보'?'판매가 ':'총 ')+(formatAmount(item.data.requestType==='매도차량정보'?item.data.salePrice:item.data.amount)||'미기재')+(formatAmount(item.data.requestType==='매도차량정보'?item.data.salePrice:item.data.amount)?'원':'')+' · '+(item.updatedAt?new Date(item.updatedAt).toLocaleString('ko-KR'):'');
  const actions=document.createElement('div');actions.className='record-actions';
  for(const [label,handler]of [['불러오기',()=>load(item,false)],['새 건으로 복사',()=>load(item,true)],['삭제',()=>{
   if(!confirm('이 업무요청을 목록에서 삭제할까요?'))return;const next=records.filter(x=>x.id!==item.id);if(!write(RECORDS,next))return;
   records=next;if(activeId===item.id)activeId=null;render();status('목록에서 삭제했습니다. 현재 입력 내용은 유지됩니다.');
  }]]){const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=handler;actions.append(b);}
  row.append(title,summary,actions);list.append(row);
 }
 if(!visible.length){const p=document.createElement('p');p.className='hint';p.textContent=records.length?'검색 결과가 없습니다.':'저장한 업무요청이 없습니다.';list.append(p);}
}
function load(item,asNew){
 if(JSON.stringify(values())!==snapshot&&!confirm('현재 입력 내용을 저장한 업무요청으로 바꿀까요? 저장하지 않은 변경은 사라집니다.'))return;
 apply(item.data);activeId=asNew?null:item.id;refresh();snapshot=JSON.stringify(values());render();window.scrollTo({top:0,behavior:'smooth'});
}
$('search').oninput=render;render();
function manual(text){$('manualCopy').value=text;$('copyDialog').showModal();$('manualCopy').focus();$('manualCopy').select();}
async function copy(){const text=buildOfficeMessage(values());try{await navigator.clipboard.writeText(text);status('복사했습니다. 사무실 대화창에 붙여넣어 주세요.');}catch{manual(text);}}
$('copy').onclick=copy;
window.transportShareFailed=message=>status(message||'공유 앱을 열지 못했습니다. 문구 복사를 사용해 주세요.');
function nativeOfficeShare(target,text){
 const bridge=window.AndroidTransport;
 if(bridge&&typeof bridge.supportsOfficeRequests==='function'&&bridge.supportsOfficeRequests()){
  bridge.share(target,text,'');return true;
 }
 return false;
}
$('sms').onclick=async()=>{
 const text=buildOfficeMessage(values());
 if(nativeOfficeShare('sms',text))return;
 if(!window.AndroidTransport&&/Android|iPhone|iPad|iPod/i.test(navigator.userAgent)){
  const sep=/iPhone|iPad|iPod/i.test(navigator.userAgent)?'&':'?';
  window.location.href='sms:'+sep+'body='+encodeURIComponent(text);return;
 }
 await copy();
 status(window.AndroidTransport?'앱에서 문자를 바로 열려면 APK 1.1.14로 업데이트해 주세요. 지금은 문구를 복사해서 보낼 수 있습니다.':'PC에서는 문구를 복사해 문자 앱에 붙여넣어 주세요.');
};
$('kakao').onclick=async()=>{
 const text=buildOfficeMessage(values());
 if(nativeOfficeShare('kakao',text))return;
 if(typeof navigator.share==='function'){
  try{await navigator.share({title:values().requestType==='매도차량정보'?'매도정보':'업무요청',text});return;}
  catch(e){if(e.name==='AbortError')return;}
 }
 await copy();
 status(window.AndroidTransport?'카카오톡을 바로 열려면 APK 1.1.14로 업데이트해 주세요. 지금은 문구를 복사해서 보낼 수 있습니다.':'문구를 복사해 카카오톡에 붙여넣어 주세요.');
};
window.addEventListener('storage',e=>{if(e.key==='calculatorTheme'||e.key===null){try{document.documentElement.dataset.theme=localStorage.getItem('calculatorTheme')==='dark'?'dark':'light';}catch{}}});

vehiclePicker=createVehiclePicker({form,onChange:()=>refresh()});
vehiclePicker.reload();
window.addEventListener('storage',event=>{if(event.key==='dealerInventory_v1'||event.key===null)vehiclePicker.reload();});

