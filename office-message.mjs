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
 const v=k=>String(data[k]||'').trim();
 const request=[officeRequestTitle(data),v('carNumber')?'('+v('carNumber')+')':''].filter(Boolean).join(' ');
 const amount=formatAmount(v('amount'));
 const bank=v('bank')==='직접입력'?v('customBank'):v('bank');
 const account=[bank,v('account'),v('holder')?'(예금주: '+v('holder')+')':''].filter(Boolean).join(' ');
 const lines=['■기타업무요청■','','요청내용: '+(request||'미기재'),'','입금 금액',amount?'총 '+amount+'원':'미기재','입금 계좌',account||'미기재'];
 if(v('memo'))lines.push('','추가 전달사항:',v('memo'));
 return lines.join('\n');
}
