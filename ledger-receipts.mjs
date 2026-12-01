export function createReceiptManager({client,getOwner,isBusy}){
 const $=id=>document.getElementById(id),bucket='ledger-settlements';let items=[],original=[],preparing=false,generation=0;
 const status=text=>$('receiptStatus').textContent=text;
 const valid=(path,user,id)=>typeof path==='string'&&path.startsWith(user+'/'+id+'/')&&!path.includes('..')&&/^[a-zA-Z0-9_/-]+\.jpg$/.test(path);
 async function check(user){const {data,error}=await client.auth.getSession();if(error||data?.session?.user?.id!==user||getOwner()!==user)throw Error('로그인 계정이 변경되었습니다.');}
 async function remove(user,paths){if(!paths.length)return;try{await check(user);await client.storage.from(bucket).remove(paths);}catch{}}
 function render(){
  const list=$('receiptList');list.replaceChildren();
  items.forEach((item,index)=>{
   const row=document.createElement('div'),view=document.createElement('button'),del=document.createElement('button');row.className='receipt-row';view.type=del.type='button';view.textContent='정산서 '+(index+1)+' 보기';del.textContent='삭제';del.setAttribute('aria-label','정산서 '+(index+1)+' 삭제');
   view.onclick=async()=>{
    const user=getOwner(),ticket=generation;status('사진 불러오는 중…');
    try{
     let blob=item.file;
     if(!blob){if(!valid(item.path,user,item.recordId))throw Error('서류 경로를 확인해 주세요.');const {data,error}=await client.storage.from(bucket).download(item.path);if(error)throw Error('사진을 불러오지 못했습니다.');blob=data;}
     await check(user);if(ticket!==generation)return;
     const url=URL.createObjectURL(blob),dialog=document.createElement('dialog'),img=document.createElement('img'),close=document.createElement('button');dialog.className='receipt-viewer';img.src=url;img.alt='정산서 '+(index+1);close.textContent='닫기';close.type='button';close.onclick=()=>dialog.close();dialog.append(close,img);dialog.onclose=()=>{URL.revokeObjectURL(url);dialog.remove();};dialog.dataset.receiptViewer='true';document.body.append(dialog);dialog.showModal();status('');
    }catch(error){if(ticket===generation)status(error.message);}
   };
   del.onclick=()=>{if(preparing||isBusy())return;items.splice(index,1);render();};row.append(view,del);list.append(row);
  });$('receiptCount').textContent=items.length+' / 5장';
 }
 function set(manifest=[],id){generation++;items=(Array.isArray(manifest)?manifest:[]).map(x=>({path:x.path,recordId:id}));original=items.map(x=>x.path);status('');render();document.querySelectorAll('[data-receipt-viewer]').forEach(d=>d.close());}
 async function compress(file){
  if(!file.type.startsWith('image/')||file.size>30*1024*1024)throw Error('30MB 이하 사진을 선택해 주세요.');
  const url=URL.createObjectURL(file);try{
   const img=new Image();await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=()=>reject(Error('사진을 읽지 못했습니다. JPG·PNG 사진으로 다시 추가해 주세요.'));img.src=url;});
   const scale=Math.min(1,2400/Math.max(img.naturalWidth,img.naturalHeight)),c=document.createElement('canvas');c.width=Math.round(img.naturalWidth*scale);c.height=Math.round(img.naturalHeight*scale);const ctx=c.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(img,0,0,c.width,c.height);
   const blob=await new Promise(resolve=>c.toBlob(resolve,'image/jpeg',.9));if(!blob||blob.size>3000000)throw Error('사진 용량을 줄여 다시 추가해 주세요.');return blob;
  }finally{URL.revokeObjectURL(url);}
 }
 $('receiptInput').onchange=async e=>{
  const files=[...e.target.files];e.target.value='';if(preparing||isBusy())return;if(files.length+items.length>5){status('정산서는 최대 5장까지 추가할 수 있습니다.');return;}
  const ticket=generation;preparing=true;status('사진 준비 중…');
  try{const next=[];for(const file of files)next.push({file:await compress(file)});if(ticket!==generation)return;items.push(...next);render();status('장부를 저장하면 정산서 사진도 함께 저장됩니다.');}
  catch(error){if(ticket===generation)status(error.message);}finally{preparing=false;}
 };
 return {set,ready:()=>!preparing,
  async stage(user,id){
   if(preparing)throw Error('사진 준비가 끝난 뒤 저장해 주세요.');await check(user);const manifest=[];
   for(const item of items){
    if(item.file){const path=user+'/'+id+'/'+crypto.randomUUID()+'.jpg';const {error}=await client.storage.from(bucket).upload(path,item.file,{contentType:'image/jpeg',cacheControl:'0',upsert:false});if(error)throw Error('정산서 저장 실패: '+error.message);manifest.push({path});}
    else{if(!valid(item.path,user,id))throw Error('다른 장부의 정산서는 저장할 수 없습니다.');manifest.push({path:item.path});}
   }
   await check(user);return {manifest,commit(){const removed=original.filter(path=>!manifest.some(m=>m.path===path));set(manifest,id);void remove(user,removed);}};
  },remove
 };
}
