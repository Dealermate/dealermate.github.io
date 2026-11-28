const DAY=86400000;
export function koreanDayNumber(now=new Date()){
 const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now);
 const value=type=>Number(parts.find(p=>p.type===type).value);
 return Date.UTC(value('year'),value('month')-1,value('day'))/DAY;
}
export function purchaseAge(value,now=new Date()){
 const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value||''));
 if(!m)return null;
 const year=Number(m[1]),month=Number(m[2]),day=Number(m[3]),date=new Date(Date.UTC(year,month-1,day));
 if(date.getUTCFullYear()!==year||date.getUTCMonth()!==month-1||date.getUTCDate()!==day)return null;
 const age=koreanDayNumber(now)-date.getTime()/DAY+1;
 return age<1?null:age;
}
export function inventorySummary(rows,now=new Date()){
 const unique=new Map();
 for(const row of rows||[])if(row&&row.id!=null)unique.set(String(row.id),row);
 const active=[...unique.values()].filter(r=>r.status==='판매중').map(r=>({...r,age:purchaseAge(r.buyDate,now)})).sort((a,b)=>(b.age??-1)-(a.age??-1)||String(a.carNo||'').localeCompare(String(b.carNo||''),'ko'));
 return {active,total:active.length,retail:active.filter(r=>r.type==='소매').length,auction:active.filter(r=>String(r.type||'').startsWith('경매')).length,long:active.filter(r=>r.type==='소매'&&r.age>90).length};
}
export function inspectionSummary(rows){
 const unique=new Map();
 for(const row of rows||[])if(row&&row.id!=null)unique.set(String(row.id),row);
 const all=[...unique.values()],broker=all.filter(r=>r.kind==='broker').length;
 return{purchase:all.length-broker,broker};
}
export async function fetchDashboardRows(client,table,columns,userId,signal){
 const rows=[];
 for(let offset=0;;offset+=1000){
  const {data,error}=await client.from(table).select(columns).eq('user_id',userId).order('id').range(offset,offset+999).abortSignal(signal);
  if(error)throw error;
  rows.push(...(data||[]));
  if(!data||data.length<1000)return rows;
 }
}
export function createHomeDashboard({getClient}){
 const $=id=>document.getElementById(id),button=$('dashboardRefresh'),list=$('dashboardStockList'),scope=$('dashboardStockScope'),updated=$('dashboardUpdated');
 let userId=null,revision=0,controller=null,timer=null,lastRefresh=0,inventory=null;
 const number=(id,value)=>{$(id).textContent=value==null?'—':Number(value).toLocaleString('ko-KR');};
 function empty(text){list.replaceChildren();const p=document.createElement('p');p.className='dash-empty';p.textContent=text;list.append(p);}
 function renderStock(){
  if(!inventory)return;
  const filter=scope.value;
  const rows=inventory.active.filter(r=>filter==='all'||(filter==='경매'?String(r.type||'').startsWith('경매'):r.type===filter));
  list.replaceChildren();
  if(!rows.length){empty('표시할 판매중 차량이 없습니다.');return;}
  for(const row of rows){
   const link=document.createElement('a');link.href='inventory.html';link.className='dash-stock-row';
   const info=document.createElement('div');info.className='dash-stock-info';
   const name=document.createElement('strong');name.textContent=[row.carNo,row.carName].filter(Boolean).join(' · ')||'차량정보 미입력';
   const isAuction=String(row.type||'').startsWith('경매');
   const count=Number(row.auctionCount);
   const hasRound=Number.isInteger(count)&&count>0;
   const detail=document.createElement('span');
   detail.textContent=isAuction?(row.type||'경매'):(row.type||'구분 미입력')+' · 매입 '+(row.buyDate||'날짜 미입력');
   const age=document.createElement('span');
   if(isAuction){
    age.className='dash-days'+(hasRound?'':' unknown');
    age.textContent=hasRound?count.toLocaleString('ko-KR')+'회차':'회차 미입력';
   }else{
    age.className='dash-days'+(row.age==null?' unknown':row.age>90?' long':'');
    age.textContent=row.age==null?(row.buyDate?'매입일 확인':'매입일 미입력'):row.age.toLocaleString('ko-KR')+'일째';
   }
   info.append(name,detail);link.append(info,age);list.append(link);
  }
 }
 function clear(){
  inventory=null;scope.value='all';
  for(const id of ['dashboardStock','dashboardAging','dashboardPurchase','dashboardBroker'])number(id,null);
  $('dashboardStockSplit').textContent='판매중 차량 기준';empty(userId?'현황을 불러오는 중…':'로그인 후 현황을 확인할 수 있습니다.');
  updated.textContent=userId?'현황을 불러오는 중…':'로그인 후 표시됩니다.';
 }
 async function refresh(){
  if(!userId||document.hidden)return;
  const id=++revision,owner=userId;
  controller?.abort();controller=new AbortController();const signal=controller.signal;
  const timeout=setTimeout(()=>controller?.signal===signal&&controller.abort(),15000);
  button.disabled=true;updated.textContent='현황을 새로 확인하고 있습니다…';
  try{
   const c=getClient();if(!c)throw Error('client unavailable');
   const results=await Promise.allSettled([
    fetchDashboardRows(c,'inventory_records','id,carNo:record->>carNo,carName:record->>carName,type:record->>type,status:record->>status,buyDate:record->>buyDate,auctionCount:record->>auctionCount',owner,signal),
    fetchDashboardRows(c,'inspection_records','id,kind:workspace->>kind',owner,signal)
   ]);
   if(id!==revision||owner!==userId)return;
   const [stock,inspections]=results;
   if(stock.status==='fulfilled'){
    inventory=inventorySummary(stock.value);number('dashboardStock',inventory.total);number('dashboardAging',inventory.long);
    $('dashboardStockSplit').textContent='소매 '+inventory.retail+' · 경매 '+inventory.auction;renderStock();
   }else{
    inventory=null;number('dashboardStock',null);number('dashboardAging',null);$('dashboardStockSplit').textContent='불러오기 실패';empty('매입차량을 불러오지 못했습니다. 새로고침해 주세요.');
   }
   if(inspections.status==='fulfilled'){
    const saved=inspectionSummary(inspections.value);number('dashboardPurchase',saved.purchase);number('dashboardBroker',saved.broker);
   }else{number('dashboardPurchase',null);number('dashboardBroker',null);}
   lastRefresh=Date.now();
   const time=new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',hour:'2-digit',minute:'2-digit'}).format(new Date());
   updated.textContent=results.every(r=>r.status==='fulfilled')?'최근 확인 '+time:'일부 현황을 불러오지 못했습니다. 새로고침해 주세요.';
  }catch{
   if(id!==revision||owner!==userId)return;
   clear();updated.textContent='현황을 불러오지 못했습니다. 새로고침해 주세요.';
  }finally{clearTimeout(timeout);if(id===revision)button.disabled=false;}
 }
 function setUser(next){
  next=next||null;
  if(next===userId){if(next&&Date.now()-lastRefresh>10000)schedule();return;}
  userId=next;revision++;controller?.abort();clearTimeout(timer);button.disabled=false;clear();if(next)schedule();
 }
 function schedule(){clearTimeout(timer);timer=setTimeout(()=>{void refresh();},0);}
 button.addEventListener('click',()=>{void refresh();});scope.addEventListener('change',renderStock);
 window.addEventListener('pageshow',()=>{if(userId)schedule();});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&userId&&Date.now()-lastRefresh>10000)schedule();});
 window.addEventListener('storage',e=>{if(userId&&e.key==='dealerInventory_v1')schedule();});
 const interval=setInterval(()=>{if(userId&&!document.hidden)void refresh();},60000);
 window.addEventListener('pagehide',()=>controller?.abort());
 return{setUser,refresh,destroy(){revision++;controller?.abort();clearTimeout(timer);clearInterval(interval);}};
}
