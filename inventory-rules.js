/* Friday rollover uses calendar dates in Korea, independent of browser timezone. */
(function(root){
 const dayMs=86400000;
 function today(now=new Date()){const parts=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now),get=k=>parts.find(p=>p.type===k).value;return get('year')+'-'+get('month')+'-'+get('day');}
 function day(value){if(!/^\d{4}-\d{2}-\d{2}$/.test(String(value)))return null;const ms=Date.parse(value+'T00:00:00Z');return Number.isFinite(ms)&&new Date(ms).toISOString().slice(0,10)===value?Math.floor(ms/dayMs):null;}
 function fridaySteps(from,to){const a=day(from),b=day(to);if(a===null||b===null||b<=a)return 0;const lastFriday=d=>d-(((d+4)%7+7)%7+2)%7;return Math.max(0,Math.floor((lastFriday(b)-lastFriday(a))/7));}
 function registrationFriday(value=today()){const d=day(value);return d===null?value:new Date((d+4-((d+3)%7+7)%7)*dayMs).toISOString().slice(0,10);}
 function active(r){return String(r.type||'').startsWith('경매')&&r.status==='판매중';}
 function progress(record,date=today()){
  if(!active(record))return record;
  const count=Math.max(0,Math.floor(Number(record.auctionCount)||0)),anchor=day(record.auctionCountAsOf);
  if(anchor===null)return {...record,auctionCount:count,auctionCountAsOf:registrationFriday(date)};
  if(anchor>day(date))return record;
  const steps=fridaySteps(record.auctionCountAsOf,date);return steps?{...record,auctionCount:count+steps,auctionCountAsOf:date}:record;
 }
 function auctionFee(rounds){const count=Math.max(0,Math.floor(Number(rounds)||0));return count?33000+Math.min(3,count-1)*22000+Math.max(0,count-4)*44000:0;}
 function feeChecks(r){const keys=r.type==='소매'?[['encar','엔카광고'],['heyd','헤이딜러 수수료']]:[['heyd','헤이딜러 수수료']];return keys.map(([key,label])=>{const amount=Number(r[key])||0;return{key,label,amount,entered:amount!==0||(key==='heyd'&&r.heydEntered===true),automatic:key==='encar'&&r.encarMode==='auto'&&amount!==0};});}
 root.InventoryRules={today,registrationFriday,fridaySteps,progress,active,auctionFee,feeChecks};
})(globalThis);
