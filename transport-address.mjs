// Parse known transport-request sections without guessing at unrelated free text.
const heading=/^(출발지\s*주소|출발\s*주소|상차지\s*주소|상차지|출발지|도착지\s*주소|도착\s*주소|하차지\s*주소|하차지|도착지)(?:\s*[:：]\s*|\s*$)(.*)$/;
const stop=/^(?:차량(?:정보)?|차종|미션|탁송\s*희망|희망\s*(?:일시|날짜|시간)|차량\s*(?:인도|인수)\s*연락처|인도\s*연락처|인수\s*연락처|연락처|결제|특이\s*사항|요청\s*사항)\s*[:：]/;
const clean=line=>line.replace(/^[\s★☆■□●▶▷◆◇※*#]+/u,'').trim();
function header(line){const match=clean(line).match(heading);return match?{side:/^(?:출발|상차)/.test(match[1])?'origin':'destination',rest:match[2].trim()}:null;}
export function extractTransportAddress(text,side){
 const lines=String(text||'').replace(/\r\n?/g,'\n').replace(/\u00a0/g,' ').split('\n'),headers=lines.map(header);
 if(!headers.some(Boolean))return null;
 const start=headers.findIndex(h=>h?.side===side);
 if(start<0)return {found:false};
 const parts=[];if(headers[start].rest)parts.push(headers[start].rest);
 for(let i=start+1;i<lines.length;i++){
  if(headers[i]||stop.test(clean(lines[i])))break;
  const line=lines[i].trim();
  if(line&&!/^(?:\+82[-\s]?)?0?\d{1,3}[-\s]\d{3,4}[-\s]\d{4}$/.test(line))parts.push(line);
 }
 if(!parts.length)return {found:false};
 let address=parts.shift();
 // A wrapped building number belongs to the street address, not the detail field.
 if(parts.length&&/^(?:산\s*)?\d+(?:-\d+)?(?:번지)?$/.test(parts[0]))address+=' '+parts.shift();
 return {found:true,address,detail:parts.join('\n')};
}
