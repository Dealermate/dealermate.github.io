import {buildMessage} from './transport-message.mjs';
const $=id=>document.getElementById(id),form=$('requestForm');
const DRAFT='dealermateTransportDraftV1',PLACES='dealermateTransportPlacesV1';
let places=[],placeSide=null,searchId=0,loader,timer;
function status(text){$('status').textContent=text;clearTimeout(timer);timer=setTimeout(()=>$('status').textContent='',6000);}
function read(key,fallback){try{return JSON.parse(localStorage.getItem(key)||'null')??fallback;}catch{return fallback;}}
function write(key,value){try{localStorage.setItem(key,JSON.stringify(value));return true;}catch{status('자동 저장을 하지 못했습니다. 문구를 복사해 보관해 주세요.');return false;}}
function values(){return Object.fromEntries(new FormData(form));}
function refresh(save=true){const d=values();$('customPaymentField').hidden=d.payment!=='직접입력';$('preview').textContent=buildMessage(d);if(save)write(DRAFT,d);}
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
renderPlaces();refresh(false);
form.addEventListener('submit',e=>e.preventDefault());
form.addEventListener('input',()=>refresh());
form.addEventListener('change',()=>refresh());
$('reset').onclick=()=>{if(!confirm('작성 중인 탁송 신청서를 비울까요? 저장한 장소는 유지됩니다.'))return;form.reset();$('originPreset').value='';$('destinationPreset').value='';refresh();};
for(const side of ['origin','destination']){
 $(side+'Preset').onchange=e=>{
  const p=places.find(p=>p.id===e.target.value);if(!p)return;
  for(const key of ['Address','Detail','Name','Phone'])form.elements[side+key].value=String(p.data[key]||'');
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
 const d=values(),data=Object.fromEntries(['Address','Detail','Name','Phone'].map(k=>[k,d[placeSide+k]]));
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
$('share').onclick=async()=>{
 const text=buildMessage(values());
 if(typeof navigator.share==='function'){
  try{await navigator.share({title:'탁송의뢰',text});return;}
  catch(error){if(error.name==='AbortError')return;}
 }
 await copy();
};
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
