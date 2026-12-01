import {createReceiptManager} from './ledger-receipts.mjs?v=1';
import {categories,kstToday,monthShift,validateEntry,totals,calendarCells,calendarAmount,lossBalance} from './ledger-core.mjs?v=3';
const $=id=>document.getElementById(id),form=$('entryForm'),dialog=$('editor');
const TABLE='ledger_entries',URL='https://crmeeegayzezeqhgkagx.supabase.co',KEY='sb_publishable_6wpAz2ELkD2Eh2ircwzVGw_78QKns9C';
const client=window.supabase?.createClient(URL,KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
let owner=null,rows=[],loaded=false,version=0,busy=false,editing=null,recordId=null,selectedDay=null,fixedRecords=[],fixedEditing=null,fixedMonth=null,lossSettings=null;
const won=value=>BigInt(value).toLocaleString('ko-KR')+'원',status=text=>$('status').textContent=text;
const el=(tag,text,className)=>{const node=document.createElement(tag);if(text!==undefined)node.textContent=text;if(className)node.className=className;return node;};
const photos=createReceiptManager({client,getOwner:()=>owner,isBusy:()=>busy});
$('month').value=kstToday().slice(0,7);
function month(){const m=$('month').value;return /^(19|[2-9]\d)\d{2}-(0[1-9]|1[0-2])$/.test(m)?m:kstToday().slice(0,7);}
function lock(value){busy=value;$('lossSettingsForm').inert=value;$('lossSettingsOpen').disabled=value||!owner||!loaded;$('fixedCostsForm').inert=value;$('fixedCostsOpen').disabled=value||!owner||!loaded;form.inert=value;$('add').disabled=value||!owner||!loaded;$('refresh').disabled=value;$('month').disabled=value;}
function clear(){lossSettings=null;$('lossRemaining').textContent='—';$('lossBalanceDetail').textContent='전체 기간 상환 기록 기준 · 월 손익과 별도 관리';$('lossSettingsOpen').disabled=true;fixedRecords=[];fixedEditing=null;fixedMonth=null;$('fixedCostsOpen').disabled=true;selectedDay=null;$('calendar').replaceChildren();photos.set();rows=[];loaded=false;$('entries').replaceChildren(el('p',owner?'현황을 불러오는 중…':'홈에서 로그인하면 손익장부를 사용할 수 있습니다.','empty'));for(const id of ['incomeTotal','expenseTotal','netTotal'])$(id).textContent='—';$('monthHistory').replaceChildren();$('entryCount').textContent='0건';$('add').disabled=true;}
function paint(){
 if(!loaded)return;
 paintLossBalance();
 if(selectedDay&&!selectedDay.startsWith(month()))selectedDay=null;
 renderCalendar();
 $('listTitle').textContent=selectedDay?selectedDay.slice(5).replace('-','월 ')+'일 내역':'월 전체 내역';
 const selected=rows.filter(r=>r.entry_date.startsWith(month())),sum=totals(selected);
 $('incomeTotal').textContent=won(sum.income);$('incomeTotal').className='income';$('expenseTotal').textContent=won(sum.expense);$('expenseTotal').className='expense';
 $('netTotal').textContent=(sum.net>0?'+':'')+won(sum.net);$('netTotal').style.color=sum.net<0?'#ffb5b5':'';$('entryCount').textContent=sum.count+'건';
 const scope=$('scope').value,q=$('search').value.trim().toLowerCase();
 const visible=selected.filter(r=>(!selectedDay||r.entry_date===selectedDay)&&(scope==='all'||r.kind===scope)&&[r.title,r.category,r.car_number,r.memo].join(' ').toLowerCase().includes(q));
 $('entryCount').textContent=visible.length+'건';
 const list=$('entries');list.replaceChildren();
 for(const row of visible){
  const article=el('article',undefined,'entry'),copy=el('div',undefined,'entrycopy'),right=el('div',undefined,'entryright');
  copy.append(el('strong',row.car_number||row.title),el('p',[row.entry_date.slice(5).replace('-','.'),row.category,row.car_number].filter(Boolean).join(' · ')));
  if(row.car_number&&row.title)copy.append(el('p',row.title));
  if(row.memo)copy.append(el('p',row.memo));
  const sign=row.kind==='repayment'?'상환 ':row.kind==='income'?'+':'−';right.append(el('b',sign+won(row.amount),row.kind));
  const edit=el('button',(row.receipts?.length?'정산서 '+row.receipts.length+'장 · ':'')+'수정');edit.type='button';edit.onclick=()=>openEditor(row);right.append(edit);article.append(copy,right);list.append(article);
 }
 if(!visible.length)list.append(el('p',selected.length?'조건에 맞는 내역이 없습니다.':'아직 기록이 없습니다. 수익 또는 손실을 추가해 보세요.','empty'));
 const body=$('monthHistory');body.replaceChildren();
 for(let i=0;i<12;i++){
  const m=monthShift(month(),-i),s=totals(rows.filter(r=>r.entry_date.startsWith(m))),tr=el('tr');
  tr.append(el('td',m),el('td',won(s.income)),el('td',won(s.expense)),el('td',(s.net>0?'+':'')+won(s.net),s.net<0?'expense':'income'));body.append(tr);
 }
}
function renderCalendar(){
 const grid=$('calendar');grid.replaceChildren();
 for(const date of calendarCells(month())){
  if(!date){const blank=el('div',undefined,'calendar-blank');blank.setAttribute('aria-hidden','true');grid.append(blank);continue;}
  const daily=rows.filter(r=>r.entry_date===date),sum=totals(daily),button=el('button',undefined,'calendar-day');button.type='button';button.setAttribute('aria-pressed',String(selectedDay===date));
  if(date===kstToday())button.classList.add('today');button.append(el('span',String(+date.slice(-2)),'day-number'));
  if(daily.length){button.append(el('small',daily.length+'건','day-count'));if(sum.income)button.append(el('span','+'+calendarAmount(sum.income),'income'));if(sum.expense)button.append(el('span','−'+calendarAmount(sum.expense),'expense'));if(sum.repayment)button.append(el('span','상환 '+calendarAmount(sum.repayment),'repayment'));}
  button.setAttribute('aria-label',date+', '+daily.length+'건, 수익 '+won(sum.income)+', 손실 '+won(sum.expense)+', 손실금상환 '+won(sum.repayment));
  button.onclick=()=>{if(busy)return;selectedDay=selectedDay===date?null:date;paint();};grid.append(button);
 }
}
$('allDays').onclick=()=>{if(!busy){selectedDay=null;paint();}};
async function reload(){
 if(!client||!owner)return;const user=owner,request=++version;loaded=false;$('add').disabled=true;$('fixedCostsOpen').disabled=true;$('lossSettingsOpen').disabled=true;status('장부를 불러오는 중…');
 try{
  const next=[];
  for(let offset=0;;offset+=500){
   const {data,error}=await client.from(TABLE).select('id,entry_date,kind,amount,category,title,car_number,memo,receipts,updated_at').eq('user_id',user).order('entry_date',{ascending:false}).order('id',{ascending:false}).range(offset,offset+499);
   if(request!==version||user!==owner)return;if(error)throw error;next.push(...data);if(data.length<500)break;
  }
  const costs=[];
  for(let offset=0;;offset+=500){
   const {data,error}=await client.from('ledger_fixed_costs').select('*').eq('user_id',user).order('month',{ascending:false}).range(offset,offset+499);
   if(request!==version||user!==owner)return;if(error)throw error;costs.push(...data);if(data.length<500)break;
  }
  const settings=await client.from('ledger_loss_settings').select('initial_loss,updated_at').eq('user_id',user).maybeSingle();
  if(request!==version||user!==owner)return;if(settings.error)throw settings.error;lossSettings=settings.data;
  fixedRecords=costs;
  for(const record of costs)for(let slot=1;slot<=4;slot++){const amount=Number(record['amount_'+slot]||0);if(amount>0)next.push({id:'fixed-'+record.month+'-'+slot,entry_date:record.month,kind:'expense',amount,category:'고정비',title:record['name_'+slot]||'고정비 '+slot,car_number:'',memo:'이달 고정비',fixedMonth:record.month.slice(0,7)});}
  rows=next;loaded=true;paint();$('add').disabled=busy;$('fixedCostsOpen').disabled=busy;$('lossSettingsOpen').disabled=busy;status('저장된 기록을 불러왔습니다.');
 }catch(error){if(request!==version||user!==owner)return;clear();status('장부를 불러오지 못했습니다. 새로고침을 눌러 주세요.');}
}
function setUser(id){
 if(id===owner){if(!id){$('loginNote').hidden=false;status('홈에서 로그인해 주세요.');}return;}owner=id;++version;clear();$('loginNote').hidden=!!id;
 if(dialog.open)dialog.close();if($('fixedCostsDialog').open)$('fixedCostsDialog').close();if($('lossSettingsDialog').open)$('lossSettingsDialog').close();editing=null;recordId=null;photos.set();
 if(id)setTimeout(reload,0);else status('홈에서 로그인해 주세요.');
}
function categoryOptions(value=''){
 const kind=form.elements.kind.value,select=$('categorySelect');$('dealTypeField').hidden=kind==='repayment';$('repaymentHint').hidden=kind!=='repayment';if(kind==='repayment')value='손실금상환';else if(value==='손실금상환')value='';select.replaceChildren();
 for(const name of categories[kind]){const option=el('option',name);option.value=name;select.append(option);}
 const custom=el('option','직접 입력');custom.value='__custom__';select.append(custom);
 const known=categories[kind].includes(value);select.value=value?(known?value:'__custom__'):categories[kind][0];$('customCategory').value=known?'':value;
 $('customCategoryField').hidden=select.value!=='__custom__';
}
function openEditor(row=null){
 if(row?.fixedMonth){openFixedCosts(row.fixedMonth);return;}
 if(busy||!photos.ready()||!owner||!loaded)return;editing=row;photos.set(row?.receipts||[],row?.id);recordId=row?.id||crypto.randomUUID();form.reset();
 form.elements.kind.value=row?.kind||'income';
 const today=kstToday();form.elements.entry_date.value=row?.entry_date||selectedDay||(month()===today.slice(0,7)?today:month()+'-01');
 for(const key of ['amount','title','car_number','memo'])form.elements[key].value=key==='amount'?(row?Number(row.amount).toLocaleString('ko-KR'):''):(row?.[key]||'');
 categoryOptions(row?.category||'');$('editorTitle').textContent=row?'기록 수정':'기록 추가';$('deleteEntry').hidden=!row;$('editorStatus').textContent='';dialog.showModal();
}
form.addEventListener('change',e=>{if(e.target.name==='kind'){const value=$('categorySelect').value==='__custom__'?$('customCategory').value:$('categorySelect').value;categoryOptions(value);}});
form.elements.amount.addEventListener('input',e=>{const v=e.target.value.replace(/\D/g,'').slice(0,12);e.target.value=v?Number(v).toLocaleString('ko-KR'):'';});
$('categorySelect').onchange=()=>{$('customCategoryField').hidden=$('categorySelect').value!=='__custom__';};
dialog.addEventListener('cancel',e=>{if(busy||!photos.ready())e.preventDefault();});$('closeEditor').onclick=()=>{if(!busy&&photos.ready())dialog.close();};
async function confirmUser(expected){const {data,error}=await client.auth.getSession();if(error||data?.session?.user?.id!==expected||owner!==expected)throw Error('로그인 계정이 변경되었습니다. 홈에서 다시 로그인해 주세요.');}
form.onsubmit=async event=>{
 event.preventDefault();if(busy||!owner||!recordId||!photos.ready())return;const expected=owner,id=recordId;let saved=false;
 try{
  const fields=Object.fromEntries(new FormData(form));fields.category=$('categorySelect').value==='__custom__'?$('customCategory').value:$('categorySelect').value;
  fields.title=fields.title?.trim()||[fields.category,fields.car_number,fields.kind==='repayment'?'손실금상환':fields.kind==='income'?'수익':'손실'].filter(Boolean).join(' ');
  const data=validateEntry(fields);if(data.kind==='repayment'&&!lossSettings)throw Error('상단에서 최초 손실금을 먼저 입력해 주세요.');lock(true);$('editorStatus').textContent='저장 중…';await confirmUser(expected);
  const attachments=await photos.stage(expected,id);
  const payload={...data,receipts:attachments.manifest,updated_at:new Date().toISOString()};
  const request=editing?client.from(TABLE).update(payload).eq('id',id).eq('user_id',expected).eq('updated_at',editing.updated_at):client.from(TABLE).upsert({...payload,id,user_id:expected},{onConflict:'id'});
  const result=await request.select('id').single();if(result.error||!result.data)throw Error(result.error?.code==='PGRST116'?'다른 화면에서 수정된 내역입니다. 새로고침한 뒤 다시 수정해 주세요.':result.error?.message||'저장하지 못했습니다.');
  saved=true;await confirmUser(expected);attachments.commit();$('month').value=data.entry_date.slice(0,7);dialog.close();await reload();if(owner===expected&&loaded)status('기록을 저장했습니다.');
 }catch(error){if(owner===expected){$('editorStatus').textContent=(saved?'저장은 완료됐습니다. 새로고침해 확인해 주세요.':error.message||'저장하지 못했습니다. 다시 시도해 주세요.');}}
 finally{lock(false);}
};
$('deleteEntry').onclick=async()=>{
 if(busy||!photos.ready()||!editing||!owner||!confirm('이 장부 기록을 삭제할까요?'))return;const expected=owner,row=editing;
 lock(true);$('editorStatus').textContent='삭제 중…';
 try{await confirmUser(expected);const {data,error}=await client.from(TABLE).delete().eq('id',row.id).eq('user_id',expected).eq('updated_at',row.updated_at).select('id');if(error)throw error;if(!data?.length)throw Error('다른 화면에서 변경된 내역입니다. 새로고침 후 확인해 주세요.');await confirmUser(expected);void photos.remove(expected,(row.receipts||[]).map(x=>x.path).filter(path=>typeof path==='string'&&path.startsWith(expected+'/'+row.id+'/')));photos.set();dialog.close();await reload();if(owner===expected&&loaded)status('기록을 삭제했습니다.');}
 catch(error){if(owner===expected)$('editorStatus').textContent=error.message||'삭제하지 못했습니다.';}finally{lock(false);}
};
$('add').onclick=()=>openEditor();$('refresh').onclick=()=>{if(!busy)reload();};
$('month').onchange=()=>{if(!$('month').value)$('month').value=kstToday().slice(0,7);paint();};
$('scope').onchange=paint;$('search').oninput=paint;
for(const [id,delta]of [['prevMonth',-1],['nextMonth',1]])$(id).onclick=()=>{if(busy)return;const m=monthShift(month(),delta);if(m<'1900-01'||m>'9998-12')return;$('month').value=m;paint();};
$('thisMonth').onclick=()=>{if(!busy){$('month').value=kstToday().slice(0,7);paint();}};
window.addEventListener('storage',e=>{if(e.key==='calculatorTheme'||e.key===null){try{document.documentElement.dataset.theme=localStorage.getItem('calculatorTheme')==='dark'?'dark':'light';}catch{}}});
if(!client){clear();status('저장 서비스를 불러오지 못했습니다. 인터넷 연결을 확인해 주세요.');}
else{
 let authEvents=0;client.auth.onAuthStateChange((_event,session)=>{authEvents++;setUser(session?.user?.id||null);});
 const initial=authEvents;client.auth.getSession().then(({data,error})=>{if(initial!==authEvents)return;if(error){clear();status('로그인 확인에 실패했습니다. 홈에서 다시 로그인해 주세요.');return;}setUser(data?.session?.user?.id||null);if(!data?.session)setUser(null);}).catch(()=>{if(initial!==authEvents)return;clear();status('로그인 상태를 확인하지 못했습니다.');});
}



function fixedValues(){
 const fields=$('fixedCostsForm').elements,values={};
 for(let slot=1;slot<=4;slot++){
  const raw=fields['amount_'+slot].value.trim();if(raw&&!/^[0-9,]+$/.test(raw))throw Error('고정비 금액은 0원 이상의 숫자로 입력해 주세요.');
  const amount=raw?Number(raw.replace(/,/g,'')):0;if(!Number.isSafeInteger(amount)||amount<0||amount>999999999999)throw Error('고정비 금액을 확인해 주세요.');
  const name=fields['name_'+slot].value.trim();if(name.length>100)throw Error('항목명은 100자 이내로 입력해 주세요.');if(amount&&!name)throw Error(slot+'번 항목명을 입력해 주세요.');
  values['name_'+slot]=name;values['amount_'+slot]=amount;
 }return values;
}
function fixedTotal(){try{const values=fixedValues();$('fixedCostsTotal').textContent=won([1,2,3,4].reduce((s,i)=>s+BigInt(values['amount_'+i]),0n));}catch{$('fixedCostsTotal').textContent='금액 확인';}}
function openFixedCosts(target=month()){
 if(busy||!owner||!loaded||!photos.ready())return;fixedMonth=target;fixedEditing=fixedRecords.find(row=>row.month===target+'-01')||null;
 const fields=$('fixedCostsForm').elements,defaults=['사무실 비용','광고비','통신비','기타 고정비'];
 for(let slot=1;slot<=4;slot++){fields['name_'+slot].value=fixedEditing?fixedEditing['name_'+slot]:defaults[slot-1];fields['amount_'+slot].value=fixedEditing?.['amount_'+slot]?Number(fixedEditing['amount_'+slot]).toLocaleString('ko-KR'):'';}
 $('fixedCostsTitle').textContent=target.replace('-','년 ')+'월 고정비';$('fixedCostsStatus').textContent='';fixedTotal();$('fixedCostsDialog').showModal();
}
$('fixedCostsOpen').onclick=()=>openFixedCosts();
$('fixedCostsClose').onclick=()=>{if(!busy)$('fixedCostsDialog').close();};
$('fixedCostsDialog').addEventListener('cancel',e=>{if(busy)e.preventDefault();});
$('fixedCostsForm').addEventListener('input',e=>{if(e.target.name.startsWith('amount_')){const digits=e.target.value.replace(/\D/g,'').slice(0,12);e.target.value=digits?Number(digits).toLocaleString('ko-KR'):'';}fixedTotal();});
$('fixedCostsForm').onsubmit=async e=>{
 e.preventDefault();if(busy||!owner||!fixedMonth)return;const expected=owner,target=fixedMonth,previous=fixedEditing;let saved=false;
 try{
  const values=fixedValues();lock(true);$('fixedCostsStatus').textContent='고정비 저장 중…';await confirmUser(expected);
  const payload={...values,updated_at:new Date().toISOString()};
  const request=previous?client.from('ledger_fixed_costs').update(payload).eq('user_id',expected).eq('month',target+'-01').eq('updated_at',previous.updated_at):client.from('ledger_fixed_costs').insert({...payload,user_id:expected,month:target+'-01'});
  const {data,error}=await request.select('month').single();if(error||!data)throw Error(error?.code==='23505'||error?.code==='PGRST116'?'다른 화면에서 고정비가 변경되었습니다. 새로고침 후 다시 열어 주세요.':error?.message||'고정비를 저장하지 못했습니다.');
  saved=true;await confirmUser(expected);$('fixedCostsDialog').close();$('month').value=target;await reload();if(loaded&&owner===expected)status('고정비를 저장하고 월 순손익에 반영했습니다.');
 }catch(error){if(owner===expected)$('fixedCostsStatus').textContent=saved?'저장은 완료됐습니다. 새로고침하여 확인해 주세요.':error.message||'저장하지 못했습니다.';}
 finally{lock(false);}
};


function paintLossBalance(){
 const balance=lossBalance(lossSettings?.initial_loss,rows);
 $('lossRemaining').textContent=balance.remaining===null?'설정 필요':won(balance.remaining);
 $('lossSettingsOpen').textContent=lossSettings?'최초 손실금 수정':'최초 손실금 입력';
 $('lossBalanceDetail').textContent=balance.initial===null?'최초 손실금을 입력하면 상환 후 잔액이 표시됩니다.':('최초 '+won(balance.initial)+' · 누적 상환 '+won(balance.paid)+' · 전체 기간 기준'+(balance.excess>0n?' · 초과 상환 '+won(balance.excess):''));
}
let lossSettingsSnapshot=null;
$('lossSettingsOpen').onclick=()=>{
 if(busy||!loaded||!owner)return;lossSettingsSnapshot=lossSettings?{...lossSettings}:null;
 $('lossSettingsForm').elements.initial_loss.value=lossSettings?Number(lossSettings.initial_loss).toLocaleString('ko-KR'):'';
 $('lossSettingsStatus').textContent='';$('lossSettingsDialog').showModal();
};
$('lossSettingsClose').onclick=()=>{if(!busy)$('lossSettingsDialog').close();};
$('lossSettingsDialog').addEventListener('cancel',e=>{if(busy)e.preventDefault();});
$('lossSettingsForm').elements.initial_loss.oninput=e=>{const digits=e.target.value.replace(/\D/g,'').slice(0,12);e.target.value=digits?Number(digits).toLocaleString('ko-KR'):'';};
$('lossSettingsForm').onsubmit=async e=>{
 e.preventDefault();if(busy||!owner)return;const expected=owner,previous=lossSettingsSnapshot;let saved=false;
 try{
  const raw=$('lossSettingsForm').elements.initial_loss.value.trim();if(!/^[0-9,]+$/.test(raw))throw Error('최초 손실금을 0원 이상으로 입력해 주세요.');
  const initial_loss=Number(raw.replace(/,/g,''));if(!Number.isSafeInteger(initial_loss)||initial_loss<0||initial_loss>999999999999)throw Error('최초 손실금을 확인해 주세요.');
  lock(true);$('lossSettingsStatus').textContent='저장 중…';await confirmUser(expected);
  const payload={initial_loss,updated_at:new Date().toISOString()};
  const query=previous?client.from('ledger_loss_settings').update(payload).eq('user_id',expected).eq('updated_at',previous.updated_at):client.from('ledger_loss_settings').insert({...payload,user_id:expected});
  const {data,error}=await query.select('initial_loss').single();if(error||!data)throw Error(error?.code==='23505'||error?.code==='PGRST116'?'다른 화면에서 최초 손실금이 변경되었습니다. 새로고침 후 다시 설정해 주세요.':error?.message||'저장하지 못했습니다.');
  saved=true;await confirmUser(expected);$('lossSettingsDialog').close();await reload();if(loaded&&owner===expected)status('최초 손실금을 저장했습니다.');
 }catch(error){if(owner===expected)$('lossSettingsStatus').textContent=saved?'저장은 완료됐습니다. 새로고침으로 확인해 주세요.':error.message;}
 finally{lock(false);}
};
