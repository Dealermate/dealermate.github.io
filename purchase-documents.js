/* Attachments deliberately stay out of purchase workspace and public reports. */
(()=>{
 let documents=[],busy=false,zipLoader,dirty=false,savedPaths=[],owner=null;
 const $=id=>document.getElementById(id),status=text=>$('purchaseDocumentsStatus').textContent=text;
 const dataUrl=file=>new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=()=>reject(new Error('사진을 읽지 못했습니다.'));r.readAsDataURL(file);});
 function render(){
  $('attachmentCount').textContent=documents.length;$('purchaseDocumentsList').replaceChildren();
  documents.forEach((file,i)=>{
   const card=document.createElement('div'),open=document.createElement('button'),img=document.createElement('img'),remove=document.createElement('button');
   const url=URL.createObjectURL(file);img.src=url;img.onload=()=>URL.revokeObjectURL(url);img.alt='첨부 서류 '+(i+1);img.style.cssText='width:100%;height:120px;object-fit:contain';
   open.type='button';open.className='smallbtn';open.style.width='100%';open.append(img);open.onclick=()=>{
    const dialog=document.createElement('dialog');dialog.style.cssText='width:min(900px,94vw);max-height:90dvh;padding:12px;border:0;border-radius:12px';
    const close=document.createElement('button'),full=document.createElement('img'),fullUrl=URL.createObjectURL(file);close.textContent='닫기';close.className='smallbtn';close.onclick=()=>dialog.close();full.src=fullUrl;full.alt=img.alt;full.style.cssText='display:block;width:100%;height:auto;margin-top:10px';dialog.append(close,full);dialog.onclose=()=>{URL.revokeObjectURL(fullUrl);dialog.remove();};document.body.append(dialog);dialog.showModal();
   };
   remove.type='button';remove.className='smallbtn';remove.textContent=(i+1)+'번 서류 삭제';remove.onclick=()=>{if(busy||window.purchaseExportBusy||window.purchaseCloudBusy)return;documents.splice(i,1);dirty=true;render();};card.append(open,remove);$('purchaseDocumentsList').append(card);
  });
 }
 $('addPurchaseDocuments').onclick=()=>{if(!busy&&!window.purchaseExportBusy&&!window.purchaseCloudBusy)$('purchaseDocumentsInput').click();};
 $('purchaseDocumentsInput').onchange=async event=>{
  const selected=[...event.target.files];event.target.value='';if(busy||window.purchaseExportBusy||window.purchaseCloudBusy)return;
  if(documents.length+selected.length>10){status('서류 사진은 최대 10장까지 추가할 수 있습니다.');return;}
  busy=true;status('서류 사진 준비 중…');
  try{
   const next=[];
   for(const file of selected){
    if(!file.type.startsWith('image/')||file.size>30*1024*1024)throw new Error('30MB 이하의 사진 파일을 선택해 주세요.');
    const url=await resizeImageForOcr(file,1800),blob=await (await fetch(url)).blob();
    if(blob.size>2500000)throw new Error('사진 용량이 큽니다. 크기를 줄여 다시 추가해 주세요.');
    next.push(new File([blob],'서류_'+String(documents.length+next.length+1).padStart(2,'0')+'.jpg',{type:'image/jpeg'}));
   }
   if([...documents,...next].reduce((sum,f)=>sum+f.size,0)>20*1024*1024)throw new Error('첨부 사진 합계는 20MB 이내로 추가해 주세요.');
   documents.push(...next);dirty=true;render();status('사진을 누르면 크게 볼 수 있습니다. 공유는 미리보기의 ‘다른 앱으로 공유’를 눌러 주세요.');
  }catch(error){status(error.message||'사진을 추가하지 못했습니다.');}finally{busy=false;}
 };
 async function zip(files,stamp){
  if(!window.JSZip){if(!zipLoader)zipLoader=new Promise((resolve,reject)=>{const s=document.createElement('script');s.src='https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js';s.onload=resolve;s.onerror=()=>reject(new Error('묶음 파일을 준비하지 못했습니다. 다시 시도해 주세요.'));document.head.append(s);}).catch(e=>{zipLoader=null;throw e;});await zipLoader;}
  const archive=new window.JSZip();for(let i=0;i<files.length;i++)archive.file(String(i).padStart(2,'0')+'_'+files[i].name,files[i]);
  downloadBlob(await archive.generateAsync({type:'blob'}),'매입품의서_서류_'+stamp+'.zip');
  alert('품의서와 첨부 서류를 ZIP으로 저장했습니다. 압축을 풀어 카카오톡이나 문자에 함께 첨부해 주세요.');
 }

 const BUCKET='purchase-documents';
 async function checkUser(client,user){
  const {data,error}=await client.auth.getSession();
  if(error||data?.session?.user?.id!==user.id)throw new Error('로그인 계정이 변경되었습니다. 다시 로그인해 주세요.');
 }
 function validPath(path,user,id){
  return typeof path==='string'&&path.startsWith(user.id+'/'+id+'/')&&!path.includes('..')&&/^[a-zA-Z0-9_/-]+\.jpg$/.test(path);
 }
 async function removePaths(client,user,paths){
  if(!paths.length)return;
  try{await checkUser(client,user);const {error}=await client.storage.from(BUCKET).remove(paths);if(error)console.warn('첨부 파일 정리가 지연되었습니다.');}catch{}
 }
 async function stage(client,user,id){
  if(busy)throw new Error('서류 사진 준비가 끝난 뒤 다시 저장해 주세요.');
  if(owner&&owner!==user.id)throw new Error('다른 계정의 서류입니다. 품의서를 다시 불러와 주세요.');
  busy=true;const uploaded=[],oldPaths=savedPaths.slice();
  try{
   await checkUser(client,user);
   status('서류 사진 저장 중…');
   const manifest=[];
   for(let i=0;i<documents.length;i++){
    const path=user.id+'/'+id+'/'+crypto.randomUUID()+'.jpg',file=documents[i];
    const {error}=await client.storage.from(BUCKET).upload(path,file,{contentType:'image/jpeg',cacheControl:'0',upsert:false});
    if(error)throw new Error('서류 사진 저장 실패: '+error.message);
    uploaded.push(path);manifest.push({path,name:'서류_'+String(i+1).padStart(2,'0')+'.jpg'});
   }
   await checkUser(client,user);
   return {manifest,
    commit(){savedPaths=manifest.map(f=>f.path);owner=user.id;dirty=false;busy=false;status('서류 '+documents.length+'장 저장 완료');void removePaths(client,user,oldPaths);},
    // A failed network response may follow a successful DB write. Keep staged
    // objects rather than deleting files a committed record might reference.
    abort(){busy=false;status('서류 저장을 확인하지 못했습니다. 사진은 유지됩니다. 다시 저장해 주세요.');}
   };
  }catch(error){busy=false;void removePaths(client,user,uploaded);throw error;}
 }
 async function restore(client,user,id,manifest){
  if(busy)throw new Error('서류 작업 중입니다. 잠시 후 다시 시도해 주세요.');
  busy=true;
  try{
   if(!Array.isArray(manifest)||manifest.length>10)throw new Error('저장된 서류 정보를 확인해 주세요.');
   await checkUser(client,user);
   const files=[];let total=0;
   status('저장된 서류 사진 불러오는 중…');
   for(let i=0;i<manifest.length;i++){
    const item=manifest[i];
    if(!item||!validPath(item.path,user,id))throw new Error('서류 경로를 확인하지 못했습니다.');
    const {data,error}=await client.storage.from(BUCKET).download(item.path);
    if(error||!data)throw new Error('서류 사진을 불러오지 못했습니다. 다시 시도해 주세요.');
    total+=data.size;if(data.size>2500000||total>20*1024*1024)throw new Error('서류 용량을 확인해 주세요.');
    files.push(new File([data],'서류_'+String(i+1).padStart(2,'0')+'.jpg',{type:'image/jpeg'}));
   }
   await checkUser(client,user);
   documents=files;savedPaths=manifest.map(f=>f.path);dirty=false;owner=user.id;render();status(files.length?'저장된 서류 '+files.length+'장을 불러왔습니다.':'');
  }finally{busy=false;}
 }

 window.purchaseDocuments={stage,restore,removePaths,
  authChanged(id){if(owner&&owner!==id){documents=[];savedPaths=[];dirty=false;render();status('');}owner=id;},files:()=>documents.slice(),dataUrl,ready:()=>{if(busy)status('사진 준비가 끝난 뒤 다시 눌러 주세요.');return !busy;},
  canLeave:()=>!busy&&!window.purchaseExportBusy&&!window.purchaseCloudBusy&&(!dirty||confirm('저장하지 않은 서류 변경이 있습니다. 다른 품의서를 불러올까요?')),
  clear:()=>{documents=[];savedPaths=[];owner=null;dirty=false;render();status('');},
  detach:()=>{savedPaths=[];dirty=documents.length>0;},
  share:async(files,stamp)=>{if(navigator.share&&navigator.canShare?.({files})){try{await navigator.share({title:'매입품의서 및 첨부 서류',files});return;}catch(e){if(e.name==='AbortError')return;if(e.name!=='NotAllowedError')throw e;}}await zip(files,stamp);}
 };
 window.addEventListener('beforeunload',e=>{if(dirty||busy||window.purchaseCloudBusy){e.preventDefault();e.returnValue='';}});
})();
