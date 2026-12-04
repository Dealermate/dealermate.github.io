import {createTransportVehiclePicker} from './transport-vehicles.mjs?v=1';
import {extractTransportAddress} from './transport-address.mjs?v=1';
import {buildMessage} from './transport-message.mjs?v=2';
const $=id=>document.getElementById(id),form=$('requestForm');
const DRAFT='dealermateTransportDraftV1',PLACES='dealermateTransportPlacesV1';
let places=[],placeSide=null,searchId=0,loader,timer;
let activeRecordId=null, savedSnapshot='', contactSide=null,vehiclePicker;
function status(text){$('status').textContent=text;clearTimeout(timer);timer=setTimeout(()=>$('status').textContent='',6000);}
function read(key,fallback){try{return JSON.parse(localStorage.getItem(key)||'null')??fallback;}catch{return fallback;}}
function write(key,value){try{localStorage.setItem(key,JSON.stringify(value));return true;}catch{status('자동 저장을 하지 못했습니다. 문구를 복사해 보관해 주세요.');return false;}}
function values(){return Object.fromEntries(new FormData(form));}
function refresh(save=true){vehiclePicker?.sync();const d=values();$('customPaymentField').hidden=d.payment!=='직접입력';$('preview').textContent=buildMessage(d);if(save)write(DRAFT,d);}
function renderPlaces(){
 for(const side of ['origin','destination']){
  const select=$(side+'Preset'),selected=select.value;
  select.replaceChildren(new Option('저장한 '+(side==='origin'?'출발지':'도착지')+' 선택',''));
  places.forEach(p=>select.add(new Option(p.label,p.id)));
  if(places.some(p=>p.id===selected))select.value=selected;
 }
}
const draft=read(DRAFT,{});
for(const input of form.elements){if(input.name&&typeof draft[input.name]==='string')input.value=draft[input.name];}
const stored=read(PLACES,[]);
places=Array.isArray(stored)?stored.filter(p=>p&&typeof p.id==='string'&&typeof p.label==='string'&&p.data&&typeof p.data==='object'):[];
renderPlaces();refresh(false);savedSnapshot=JSON.stringify(values());
form.addEventListener('submit',e=>e.preventDefault());
form.addEventListener('input',()=>refresh());
form.addEventListener('change',()=>refresh());
$('reset').onclick=()=>{if(!confirm('작성 중인 탁송 신청서를 비울까요? 저장한 장소와 탁송목록은 유지됩니다.'))return;activeRecordId=null;form.reset();$('originPreset').value='';$('destinationPreset').value='';for(const side of ['origin','destination','vendor'])$(side+'Contact').value='';refresh();savedSnapshot=JSON.stringify(values());renderRecords();};
for(const side of ['origin','destination']){
 $(side+'Preset').onchange=e=>{
  const p=places.find(p=>p.id===e.target.value);if(!p)return;
  for(const key of ['Address','Detail','Phone'])form.elements[side+key].value=String(p.data[key]||'');
  refresh();
 };
}
document.querySelectorAll('[data-save]').forEach(button=>button.onclick=()=>{
 placeSide=button.dataset.save;const d=values();
 if(!d[placeSide+'Address'].trim()){status('먼저 저장할 주소를 입력해 주세요.');return;}
 $('placeName').value='';$('placeDialog').showModal();$('placeName').focus();
});
$('cancelPlace').onclick=()=>$('placeDialog').close();
$('placeForm').onsubmit=e=>{
 e.preventDefault();const label=$('placeName').value.trim();if(!label)return;
 const existing=places.find(p=>p.label===label);
 if(existing&&!confirm('같은 이름의 장소가 있습니다. 현재 주소와 연락처로 바꿀까요?'))return;
 const d=values(),data=Object.fromEntries(['Address','Detail','Phone'].map(k=>[k,d[placeSide+k]]));
 const p={id:existing?.id||crypto.randomUUID(),label,data};
 const next=existing?places.map(old=>old.id===p.id?p:old):[...places,p];
 if(!write(PLACES,next))return;places=next;renderPlaces();$(placeSide+'Preset').value=p.id;$('placeDialog').close();status('장소를 저장했습니다.');
};
document.querySelectorAll('[data-remove]').forEach(button=>button.onclick=()=>{
 const select=$(button.dataset.remove+'Preset'),p=places.find(p=>p.id===select.value);
 if(!p){status('삭제할 저장 장소를 먼저 선택해 주세요.');return;}
 if(!confirm('저장한 장소 ‘'+p.label+'’를 삭제할까요?'))return;
 const next=places.filter(x=>x.id!==p.id);if(!write(PLACES,next))return;places=next;renderPlaces();status('저장한 장소를 삭제했습니다.');
});
function manualCopy(text){$('manualCopy').value=text;$('copyDialog').showModal();$('manualCopy').focus();$('manualCopy').select();}
async function copy(){
 const text=buildMessage(values());
 try{await navigator.clipboard.writeText(text);status('문구를 복사했습니다. 탁송업체 대화창에 붙여넣어 주세요.');}
 catch{manualCopy(text);}
}
$('copy').onclick=copy;
function postcode(){
 if(window.kakao?.Postcode)return Promise.resolve(window.kakao.Postcode);
 if(!loader)loader=new Promise((resolve,reject)=>{
  const script=document.createElement('script');script.src='https://t1.kakaocdn.net/mapjsapi/bundle/postcode/prod/postcode.v2.js';
  const timeout=setTimeout(()=>{script.remove();reject(Error('timeout'));},15000);
  script.onload=()=>{clearTimeout(timeout);window.kakao?.Postcode?resolve(window.kakao.Postcode):reject(Error('unavailable'));};
  script.onerror=()=>{clearTimeout(timeout);script.remove();reject(Error('unavailable'));};
  document.head.append(script);
 }).catch(error=>{loader=null;throw error;});
 return loader;
}
document.querySelectorAll('[data-search]').forEach(button=>button.onclick=async()=>{
 const side=button.dataset.search,dialog=$('addressDialog'),results=$('addressResults'),id=++searchId;
 results.textContent='주소 검색을 불러오는 중…';dialog.showModal();
 try{
  const Postcode=await postcode();if(!dialog.open||id!==searchId)return;results.replaceChildren();
  new Postcode({width:'100%',height:'100%',oncomplete(data){
   if(!dialog.open||id!==searchId)return;
   const address=(data.userSelectedType==='J'?data.jibunAddress:data.roadAddress)||data.address;
   dialog.close();if(!address)return;
   form.elements[side+'Address'].value=address;refresh();form.elements[side+'Detail'].focus();
  }}).embed(results);
 }catch{if(dialog.open&&id===searchId)results.textContent='주소 검색을 불러오지 못했습니다. 닫고 다시 시도하거나 주소를 직접 입력해 주세요.';}
});
$('addressDialog').onclose=()=>{if(!$('addressDialog').open)$('addressResults').replaceChildren();};
window.addEventListener('storage',e=>{if(e.key==='calculatorTheme')document.documentElement.dataset.theme=e.newValue==='dark'?'dark':'light';});

const CONTACTS='dealermateTransportContactsV1',RECORDS='dealermateTransportRecordsV1';
const rawContacts=read(CONTACTS,[]),rawRecords=read(RECORDS,[]);
let contacts=Array.isArray(rawContacts)?rawContacts.filter(x=>x&&typeof x.id==='string'&&typeof x.label==='string'&&typeof x.phone==='string'):[];
let records=Array.isArray(rawRecords)?rawRecords.filter(x=>x&&typeof x.id==='string'&&x.data&&typeof x.data==='object'):[];
const phoneValue=side=>side==='vendor'?$('vendorPhone'):form.elements[side+'Phone'];
function renderContacts(){
 for(const side of ['origin','destination','vendor']){
  const select=$(side+'Contact'),current=select.value;
  select.replaceChildren(new Option('저장한 연락처 선택',''));
  for(const c of contacts)select.add(new Option(c.label+' · '+c.phone,c.id));
  if(contacts.some(x=>x.id===current))select.value=current;
 }
}
renderContacts();
for(const side of ['origin','destination','vendor']){
 $(side+'Contact').onchange=e=>{const c=contacts.find(c=>c.id===e.target.value);if(c){phoneValue(side).value=c.phone;refresh();}};
}
document.querySelectorAll('[data-contact-save]').forEach(button=>button.onclick=()=>{
 contactSide=button.dataset.contactSave;$('contactLabel').value='';$('contactPhone').value=phoneValue(contactSide).value;
 $('contactDialog').showModal();$('contactLabel').focus();
});
$('cancelContact').onclick=()=>$('contactDialog').close();
$('contactForm').onsubmit=e=>{
 e.preventDefault();const label=$('contactLabel').value.trim(),phone=$('contactPhone').value.trim();
 if(!label||!phone||!/^[+\d()\s-]{3,40}$/.test(phone)){status('별칭과 올바른 전화번호를 입력해 주세요.');return;}
 const old=contacts.find(c=>c.label===label);
 if(old&&!confirm('같은 별칭의 연락처를 새 번호로 바꿀까요?'))return;
 const item={id:old?.id||crypto.randomUUID(),label,phone};
 const next=old?contacts.map(c=>c.id===old.id?item:c):[...contacts,item];
 if(!write(CONTACTS,next))return;
 contacts=next;renderContacts();$(contactSide+'Contact').value=item.id;phoneValue(contactSide).value=phone;refresh();$('contactDialog').close();status('연락처를 저장했습니다.');
};
document.querySelectorAll('[data-contact-remove]').forEach(button=>button.onclick=()=>{
 const selected=$(button.dataset.contactRemove+'Contact').value,item=contacts.find(x=>x.id===selected);
 if(!item){status('삭제할 연락처를 선택해 주세요.');return;}
 if(!confirm('저장한 연락처 ‘'+item.label+'’를 삭제할까요?'))return;
 const next=contacts.filter(x=>x.id!==selected);if(!write(CONTACTS,next))return;
 contacts=next;renderContacts();status('연락처를 삭제했습니다.');
});
$('vendorPhone').addEventListener('input',()=>refresh());
function applyRecord(item,asNew){
 if(JSON.stringify(values())!==savedSnapshot&&!confirm('현재 내용을 저장한 탁송 신청서로 바꿀까요? 저장하지 않은 변경 내용은 사라집니다.'))return;
 form.reset();
 for(const input of form.elements)if(input.name&&typeof item.data[input.name]==='string')input.value=item.data[input.name];
 activeRecordId=asNew?null:item.id;refresh();savedSnapshot=JSON.stringify(values());
 for(const side of ['origin','destination'])$(side+'Preset').value='';
 for(const side of ['origin','destination','vendor'])$(side+'Contact').value='';
 renderRecords();status(asNew?'새 신청서로 복사했습니다. 저장하면 목록에 새로 추가됩니다.':'탁송 신청서를 불러왔습니다.');
 window.scrollTo({top:0,behavior:'smooth'});
}
function recordButton(label,handler){const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=handler;return b;}
function renderRecords(){
 $('recordCount').textContent=records.length;
 $('editingRecord').textContent=activeRecordId?'저장된 신청서를 수정 중입니다. 저장하면 같은 목록에 반영됩니다.':'새 신청서 작성 중';
 const needle=$('recordSearch').value.trim().toLowerCase(),list=$('recordList');list.replaceChildren();
 const visible=records.filter(r=>[r.data.car,r.data.number,r.data.originAddress,r.data.destinationAddress].join(' ').toLowerCase().includes(needle));
 for(const item of visible){
  const row=document.createElement('article');row.className='record-row';
  const title=document.createElement('strong');title.textContent=[item.data.car,item.data.number].filter(Boolean).join(' ')||'차량정보 미기재';
  const route=document.createElement('p');route.textContent=(item.data.originAddress||'출발지 미기재')+' → '+(item.data.destinationAddress||'도착지 미기재');
  const date=document.createElement('p');date.textContent='희망 일정: '+([item.data.date,item.data.time].filter(Boolean).join(' ')||'미기재')+' · 저장 '+(item.updatedAt?new Date(item.updatedAt).toLocaleString('ko-KR'):'');
  const actions=document.createElement('div');actions.className='record-actions';
  actions.append(recordButton('불러오기',()=>applyRecord(item,false)),recordButton('새 건으로 복사',()=>applyRecord(item,true)),recordButton('삭제',()=>{
   if(!confirm('이 탁송 신청서를 목록에서 삭제할까요?'))return;
   const next=records.filter(r=>r.id!==item.id);if(!write(RECORDS,next))return;
   records=next;if(activeRecordId===item.id)activeRecordId=null;renderRecords();status('목록에서 삭제했습니다. 현재 입력 내용은 유지됩니다.');
  }));
  row.append(title,route,date,actions);list.append(row);
 }
 if(!visible.length){const empty=document.createElement('p');empty.className='hint';empty.textContent=records.length?'검색 결과가 없습니다.':'저장한 탁송 신청서가 없습니다.';list.append(empty);}
}
$('saveRecord').onclick=()=>{
 const data=values();
 if(!data.car.trim()&&!data.number.trim()){status('차종이나 차량번호를 입력한 뒤 저장해 주세요.');return;}
 const item={id:activeRecordId||crypto.randomUUID(),data,updatedAt:new Date().toISOString()};
 const next=[item,...records.filter(r=>r.id!==item.id)];
 if(!write(RECORDS,next))return;
 records=next;activeRecordId=item.id;savedSnapshot=JSON.stringify(data);renderRecords();status('탁송목록에 저장했습니다.');
};
$('recordSearch').addEventListener('input',renderRecords);renderRecords();
window.transportShareFailed=message=>status(message||'공유 앱을 열지 못했습니다. 문구 복사를 사용해 주세요.');
$('sms').onclick=()=>{
 const text=buildMessage(values()),phone=$('vendorPhone').value.replace(/[^+0-9]/g,'');
 if(window.AndroidTransport&&typeof AndroidTransport.share==='function'){AndroidTransport.share('sms',text,phone);return;}
 if(/Android|iPhone|iPad|iPod/i.test(navigator.userAgent)){
  const sep=/iPhone|iPad|iPod/i.test(navigator.userAgent)?'&':'?';
  window.location.href='sms:'+phone+sep+'body='+encodeURIComponent(text);
 }else{status('PC에서는 복사한 문구를 문자 앱에 붙여넣어 주세요.');manualCopy(text);}
};
$('kakao').onclick=async()=>{
 const text=buildMessage(values());
 if(window.AndroidTransport&&typeof AndroidTransport.share==='function'){AndroidTransport.share('kakao',text,'');return;}
 if(typeof navigator.share==='function'){
  try{await navigator.share({title:'탁송의뢰',text});return;}catch(error){if(error.name==='AbortError')return;}
 }
 await copy();
 status('문구를 복사해 카카오톡에 붙여넣어 주세요. 앱에서 바로 열려면 최신 APK로 업데이트해 주세요.');
};

for(const side of ['origin','destination']){
 const address=form.elements[side+'Address'],detail=form.elements[side+'Detail'];
 address.addEventListener('paste',event=>{
  const text=event.clipboardData?.getData('text/plain');
  if(!text)return;
  const parsed=extractTransportAddress(text,side);if(!parsed)return;
  event.preventDefault();
  if(!parsed.found){status((side==='origin'?'출발지':'도착지')+' 주소를 찾지 못했습니다. 해당 주소를 복사해 붙여넣어 주세요.');return;}
  if(parsed.address.length>address.maxLength||parsed.detail.length>detail.maxLength){status('주소 또는 상세 위치가 너무 깁니다. 필요한 주소 부분만 복사해 주세요.');return;}
  const oldDetail=detail.value.trim();
  const changeDetail=!!parsed.detail||(address.value.trim()!==parsed.address&&!!oldDetail);
  if(changeDetail&&oldDetail&&oldDetail!==parsed.detail&&!confirm('기존 상세 위치를 붙여넣은 내용으로 바꿀까요?\n\n기존: '+oldDetail+'\n새 내용: '+(parsed.detail||'미기재'))){status('주소 붙여넣기를 취소했습니다.');return;}
  address.value=parsed.address;
  if(changeDetail)detail.value=parsed.detail;
  address.setSelectionRange(address.value.length,address.value.length);
  refresh();
  status('주소를 정리했습니다.'+(parsed.detail?' 건물명·주차 위치는 상세 위치에 넣었습니다.':''));
 });
}

vehiclePicker=createTransportVehiclePicker({form,onChange:()=>refresh()});
vehiclePicker.reload();
