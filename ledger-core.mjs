export const categories={income:['알선','매도','경매','수출'],expense:['알선','매도','경매','수출'],repayment:['손실금상환']};
export function kstToday(now=new Date()){
 const parts=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now);
 const get=k=>parts.find(p=>p.type===k).value;return `${get('year')}-${get('month')}-${get('day')}`;
}
export function validDate(value){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
 const d=new Date(value+'T00:00:00Z');return !Number.isNaN(d.getTime())&&d.toISOString().slice(0,10)===value&&+value.slice(0,4)>=1900;
}
export function monthShift(month,delta){const [y,m]=month.split('-').map(Number),d=new Date(Date.UTC(y,m-1+delta,1));return d.toISOString().slice(0,7);}
export function validateEntry(data){
 const entry_date=String(data.entry_date||''),kind=String(data.kind||''),raw=String(data.amount||'').trim();
 if(!validDate(entry_date))throw Error('날짜를 확인해 주세요.');
 if(!['income','expense','repayment'].includes(kind))throw Error('수익·손실·손실금상환 중 선택해 주세요.');
 if(!/^[0-9,]+$/.test(raw))throw Error('금액은 0원보다 큰 숫자로 입력해 주세요.');
 const amount=Number(raw.replace(/,/g,''));if(!Number.isSafeInteger(amount)||amount<=0||amount>999999999999)throw Error('금액은 1원부터 999,999,999,999원까지 입력해 주세요.');
 const out={entry_date,kind,amount};
 for(const [key,max]of [['category',60],['title',200],['car_number',30],['memo',2000]]){
  out[key]=String(data[key]||'').trim();if(out[key].length>max)throw Error('입력 내용이 너무 깁니다.');
 }
 if(!out.category)throw Error('분류를 선택하거나 직접 입력해 주세요.');
 if(!out.title)throw Error('항목을 입력해 주세요.');return out;
}
export function totals(rows){let income=0n,expense=0n,repayment=0n;for(const r of rows){if(r.kind==='income')income+=BigInt(r.amount);else if(r.kind==='expense')expense+=BigInt(r.amount);else if(r.kind==='repayment')repayment+=BigInt(r.amount);}return{income,expense,net:income-expense,repayment,count:rows.length};}


export function calendarCells(month){
 const [year,m]=month.split('-').map(Number),first=new Date(Date.UTC(year,m-1,1)).getUTCDay(),last=new Date(Date.UTC(year,m,0)).getUTCDate();
 return [...Array(first).fill(null),...Array.from({length:last},(_,i)=>month+'-'+String(i+1).padStart(2,'0'))];
}
export function calendarAmount(value){const n=Number(value);if(n>=100000000)return(n/100000000).toLocaleString('ko-KR',{maximumFractionDigits:1})+'억';if(n>=10000)return(n/10000).toLocaleString('ko-KR',{maximumFractionDigits:1})+'만';return n.toLocaleString('ko-KR');}


export function lossBalance(initial,rows){const paid=rows.filter(r=>r.kind==='repayment').reduce((s,r)=>s+BigInt(r.amount),0n);if(initial===null||initial===undefined)return{initial:null,paid,remaining:null,excess:0n};const base=BigInt(initial),difference=base-paid;return{initial:base,paid,remaining:difference>0n?difference:0n,excess:difference<0n?-difference:0n};}

export function resolveFixedCosts(records,targetMonth){
 const target=targetMonth+'-01';
 return records.reduce((latest,record)=>record.month<=target&&(!latest||record.month>latest.month)?record:latest,null);
}
export function fixedCostRows(records,targetMonth){
 const record=resolveFixedCosts(records,targetMonth);if(!record)return [];
 const applied=record.month.slice(0,7),result=[];
 for(let slot=1;slot<=4;slot++){
  const amount=Number(record['amount_'+slot]||0);
  if(amount>0)result.push({id:'fixed-'+targetMonth+'-'+slot,entry_date:targetMonth+'-01',kind:'expense',amount,category:'고정비',title:record['name_'+slot]||'고정비 '+slot,car_number:'',memo:applied===targetMonth?'고정비 · 이후 달 자동 적용':applied+'부터 이어진 고정비',fixedMonth:targetMonth});
 }
 return result;
}
