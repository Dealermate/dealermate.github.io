export function buildMessage(d) {
 const clean=k=>String(d[k]||'').trim();
 const vehicle=[clean('car'),clean('number')].filter(Boolean).join(' ');
 const location=p=>[clean(p+'Address'),clean(p+'Detail')].filter(Boolean).join('\n');
 const contact=(p,label)=>[clean(p+'Name'),clean(p+'Phone')].filter(Boolean).join(' ')||'미기재';
 const lines=['★탁송의뢰★','','차량: '+(vehicle||'미기재')];
 if(clean('transmission'))lines.push('미션: '+clean('transmission'));
 const schedule=[clean('date'),clean('time')].filter(Boolean).join(' ');
 if(schedule)lines.push('탁송희망: '+schedule);
 lines.push('','출발지 주소:',location('origin')||'미기재','','차량인도연락처: '+contact('origin'),'','도착지 주소:',location('destination')||'미기재','','차량인수연락처: '+contact('destination'));
 const payment=clean('payment')==='직접입력'?clean('customPayment'):clean('payment');
 if(payment)lines.push('','결제: '+payment);
 if(clean('notes'))lines.push('','특이사항:',clean('notes'));
 return lines.join('\n');
}
