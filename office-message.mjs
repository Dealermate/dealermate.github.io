export function officeRequestTitle(data) {
 const type=String(data.requestType||'').trim(),detail=String(data.request||'').trim();
 if(!type)return detail;
 if(!detail || type.replace(/\s/g,'')===detail.replace(/\s/g,''))return type;
 return type+': '+detail;
}
export function formatAmount(value) {
 const digits=String(value||'').replace(/[^0-9]/g,'').slice(0,15);
 return digits?BigInt(digits).toLocaleString('ko-KR'):'';
}
export function buildOfficeMessage(data) {
 if(data.requestType==='매도차량정보')return buildSaleMessage(data);
 const v=k=>String(data[k]||'').trim();
 const request=[data.requestType==='기타요청'?v('request'):officeRequestTitle(data),v('carNumber')?'('+v('carNumber')+')':''].filter(Boolean).join(' ');
 const amount=formatAmount(v('amount'));
 const bank=v('bank')==='직접입력'?v('customBank'):v('bank');
 const account=[bank,v('account'),v('holder')?'(예금주: '+v('holder')+')':''].filter(Boolean).join(' ');
 const lines=['〈 업무요청 〉','','요청내용',request||'미기재'];
 if(data.requestType!=='기타요청')lines.push('','입금 금액',amount?'총 '+amount+'원':'미기재','입금 계좌',account||'미기재');
 if(v('memo'))lines.push('','추가 전달사항',v('memo'));
 return lines.join('\n');
}

export function buildSaleMessage(data) {
 const v=k=>String(data[k]||'').trim();
 const money=k=>{const n=formatAmount(v(k));return n?n+'원':'';};
 const vehicle=withVehicleNumber(v('saleVehicle'),v('carNumber'));
 const receipt=[v('saleReceipt')==='직접입력'?'':v('saleReceipt'),v('saleReceipt')==='미발행'?'':v('saleReceiptDetail')].filter(Boolean).join(' / ');
 const items=[
 ['0 · 차량정보',vehicle],
 ['1 · 매수인 (이름/주민번호)',v('saleBuyer')],
 ['2 · 등록지주소',v('saleRegistrationAddress')],
 ['3 · 등록증 수취 등기주소',v('saleMailAddress')],
 ['4 · 현금영수증/세금계산서 발행여부',receipt],
 ['5 · 판매가',money('salePrice')],
 ['6 · 이전비',money('saleTransferCost')],
 ['7 · 이전비잔액계좌',v('saleRefundAccount')],
 ['8 · 특이사항',v('saleNotes')]
 ];
 return ['〈 매도정보 〉',...items.map(([label,value])=>label+'\n'+value)].join('\n\n');
}

export function withVehicleNumber(text,number,previous='') {
 let detail=String(text||'').trim();
 const current=String(number||'').replace(/\s/g,'');
 for(const candidate of new Set([previous,current])){
  const raw=String(candidate||'').replace(/\s/g,'');
  if(!raw)continue;
  const pattern=[...raw].map(c=>c.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('\\s*');
  detail=detail.replace(new RegExp('(^|[\\s()/·,])'+pattern+'(?=$|[\\s()/·,])','g'),'$1').trim();
 }
 return [current,detail].filter(Boolean).join('\n');
}
