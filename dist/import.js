'use strict';
let records=[],busy=false,listVersion=0,customRangeOn=false,recordsRev=0,coverageCache=null;
let undoSnapshot=null,undoTimer=null;
const nextPaint=()=>new Promise(r=>setTimeout(r,16));
let parseWorker=null,workerFailed=false,workerReqId=0;
const workerPending=new Map();
function getParseWorker(){
 if(workerFailed)return null;
 if(parseWorker)return parseWorker;
 if(typeof Worker!=='function'||typeof Blob!=='function'||typeof URL==='undefined'||typeof URL.createObjectURL!=='function'||typeof Goygoy._factory!=='function'){
   workerFailed=true;return null;
 }
 try{
   const code=`
     'use strict';
     const Goygoy=(${Goygoy._factory.toString()})();
     self.onmessage=async e=>{
       const {id,entry,order,mode}=e.data;
       try{
         const result=mode==='rows'?await Goygoy.rowsFromEntry(entry,order):await Goygoy.parseEntry(entry,order);
         if(mode==='rows'&&e.data.tokens)result.tokens=result.rows.map(row=>Goygoy.searchTokens(row.b));
         self.postMessage({id,ok:true,...result});
       }catch(err){
         self.postMessage({id,ok:false,error:err instanceof RangeError?'Dosya biçimi geçersiz.':(err.message||'Okunamadı.')});
       }
     };`;
   const blobUrl=URL.createObjectURL(new Blob([code],{type:'text/javascript'}));
   const w=new Worker(blobUrl);
   URL.revokeObjectURL(blobUrl);
   w.onmessage=e=>{
     const job=workerPending.get(e.data.id);
     if(!job)return;
     workerPending.delete(e.data.id);
     if(e.data.ok)job.resolve(e.data);
     else job.reject(new Error(e.data.error||'Dosya okunamadı.'));
   };
   w.onerror=()=>{
     workerFailed=true;
     if(parseWorker===w)parseWorker=null;
     for(const [,job] of workerPending)job.reject(new Error('__WORKER_FALLBACK__'));
     workerPending.clear();
   };
   parseWorker=w;
   return w;
 }catch{
   workerFailed=true;return null;
 }
}
function runWorkerJob(msg){
 const w=getParseWorker();
 if(!w)return Promise.reject(new Error('__WORKER_FALLBACK__'));
 const id=++workerReqId;
 return new Promise((resolve,reject)=>{
   workerPending.set(id,{resolve,reject});
   try{w.postMessage({...msg,id});}
   catch(err){workerPending.delete(id);reject(err);}
 });
}
async function parseEntryAsync(entry,order){
 if(getParseWorker()){
   try{return await runWorkerJob({entry,order});}
   catch(e){if(e.message!=='__WORKER_FALLBACK__')throw e;}
 }
 return Goygoy.parseEntry(entry,order);
}
async function rowsEntryAsync(entry,order,withTokens=false){
 if(getParseWorker()){
   try{return await runWorkerJob({entry,order,mode:'rows',tokens:withTokens});}
   catch(e){if(e.message!=='__WORKER_FALLBACK__')throw e;}
 }
 const result=await Goygoy.rowsFromEntry(entry,order);
 if(!withTokens)return result;
 const tokens=[];
 for(let i=0;i<result.rows.length;i++){
   tokens.push(Goygoy.searchTokens(result.rows[i].b));
   if(i%2000===1999)await nextPaint();
 }
 return {...result,tokens};
}
async function isDuplicate(entry,checksum){
 // Compare the actual bytes if both length and checksum match.
 for(const record of records){
   if(!record.entry || record.checksum!==checksum || record.entry.len!==entry.len)continue;
   const a=await Goygoy.extract(record.entry),b=await Goygoy.extract(entry);
   if(a.every((v,i)=>b[i]===v))return true;
 }
 return false;
}
function localIsoToday(){
 const d=new Date();
 return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
}
function thisYearRange(){
 const y=new Date().getFullYear();
 return {from:y+'-01-01',to:localIsoToday()};
}
function warn(msg){$('alerts').textContent=msg}
function touchRecords(){recordsRev++;coverageCache=null}
function showProblems(problems=[]){
 const box=$('problems');
 const list=[...new Set((problems||[]).filter(Boolean))];
 if(!list.length){box.hidden=true;box.replaceChildren();return}
 const head=document.createElement('b');
 head.textContent=list.length===1?'Dosya eklenemedi':'Bazı dosyalar eklenemedi';
 const ul=document.createElement('ul');
 for(const item of list){const li=document.createElement('li');li.textContent=item;ul.append(li)}
 const close=document.createElement('button');
 close.type='button';close.className='problems-close';close.textContent='Kapat';close.setAttribute('aria-label','Uyarıları kapat');
 close.onclick=()=>showProblems([]);
 box.replaceChildren(head,ul,close);
 box.hidden=false;
}
function hideUndo(){
 if(undoTimer){clearTimeout(undoTimer);undoTimer=null}
 undoSnapshot=null;
 const toast=$('toast');if(!toast)return;
 toast.hidden=true;
 const action=$('toast-action');if(action){action.hidden=true;action.onclick=null}
}
function librarySnapshot(){
 return {records,customRangeOn,from:$('date-from').value,to:$('date-to').value,year:$('year').value,sender:$('sender').value,listVersion,order:$('order').value};
}
function restoreLibrary(snap){
 records=snap.records;customRangeOn=snap.customRangeOn;listVersion=snap.listVersion;touchRecords();
 renderSetup();
 $('order').value=snap.order;$('year').value=snap.year;$('date-from').value=snap.from;$('date-to').value=snap.to;
 syncRangeUi();renderSenders(snap.sender);
}
function showUndo(message,snapshot){
 hideUndo();
 undoSnapshot=snapshot;
 $('toast-text').textContent=message;
 const action=$('toast-action');
 action.hidden=false;action.textContent='Geri al';
 action.onclick=()=>{const snap=undoSnapshot;hideUndo();if(snap)restoreLibrary(snap)};
 $('toast').hidden=false;
 undoTimer=setTimeout(hideUndo,8000);
 undoTimer?.unref?.();
}
function setImportTab(mode){
 const isWa=mode==='wa';
 $('tab-files').setAttribute('aria-pressed',String(!isWa));
 $('tab-wa').setAttribute('aria-pressed',String(isWa));
 $('panel-files').hidden=isWa;
 $('panel-wa').hidden=!isWa;
 $('analyze').hidden=isWa&&!records.length;
 $('file-limits').hidden=isWa||Boolean(records.length&&!records.some(c=>c.entry));
}
$('tab-files').onclick=()=>setImportTab('files');
$('tab-wa').onclick=()=>setImportTab('wa');
$('start').onclick=()=>{setImportTab('files');openDialog('imports');};
document.querySelector('[data-open="imports"]').onclick=$('start').onclick;
function lockControls(state){
 busy=state;
 for(const id of ['files','drop','clear','order','sender','year','date-from','date-to','range-toggle','range-this-year'])$(id).disabled=state;
 $('filelist').inert=state;
 $('analyze').disabled=state||records.length===0;
}
function activeTarget(){
 if(customRangeOn){
   const from=$('date-from').value||null, to=$('date-to').value||null;
   return {from,to};
 }
 return +$('year').value;
}
function syncRangeUi(){
 $('range-box').hidden=!customRangeOn;
 $('range-toggle').textContent=customRangeOn?'Yıl seçimine dön':'Özel tarih aralığı seç';
 $('year').disabled=busy||customRangeOn;
}
async function addFiles(files) {
 if(busy||files.length===0)return;
 hideUndo();showProblems([]);
 const problems=[];
 lockControls(true);
 try{
   let i=0;
   for(const file of files){
     warn('Cihazında okunuyor… '+(++i)+' / '+files.length);
     await nextPaint();
     try{
       for await(const entry of Goygoy.fileEntries(file)){
         try{
           const {stats,checksum}=await parseEntryAsync(entry,$('order').value);
           if(await isDuplicate(entry,checksum)){problems.push(entry.label+' · Aynı dosya zaten ekli.');continue}
           const title=entry.label==='Sohbet'?'Sohbet '+(++listVersion):entry.label;
           records.push({label:title,entry,checksum,source:'file',...stats});
           touchRecords();
           if(records.length%10===0){
             warn(fmt(records.length)+' sohbet okundu…');
             await nextPaint();
           }
         }catch(e){problems.push(entry.label+' · '+e.message);}
       }
     }catch(e){problems.push(file.name+' · '+(e instanceof RangeError?'Dosya biçimi geçersiz.':e.message))}
   }
 }finally{
   lockControls(false);renderSetup();warn('');showProblems(problems);
 }
}
async function ingestBridgeChats(payload){
 if(busy||!payload||!Array.isArray(payload.chats)||!payload.chats.length)return {added:0,problems:['Aktarılacak sohbet bulunamadı.']};
 hideUndo();showProblems([]);
 const problems=[];
 let added=0;
 lockControls(true);
 try{
   // Only replace a user's existing files once at least one new chat has parsed.
   const pending=payload.replace?[]:records.slice();
   const knownIds=new Set(pending.map(rec=>rec.jid).filter(Boolean));
   for(const item of payload.chats){
     if(item.jid&&knownIds.has(item.jid))continue;
     try{
       const stats=item.stats||Goygoy.parse(String(item.text||''),'auto');
       const title=String(item.label||'Sohbet').slice(0,100)||('Sohbet '+(++listVersion));
       const rec={label:title,jid:item.jid,source:'wa',_meName:payload.preferredSender||null,...stats};
       if(item.jid)knownIds.add(item.jid);
       if(typeof item.isGroup==='boolean')rec.isGroup=item.isGroup;
       if(typeof item.avatar==='string'&&item.avatar.startsWith('data:image/'))rec.avatar=item.avatar;
       if(Array.isArray(item.topGifs))rec.topGifs=item.topGifs;
       if(Array.isArray(item.topStickers))rec.topStickers=item.topStickers;
       pending.push(rec);
       added++;
     }catch(e){problems.push((item.label||'Sohbet')+' · '+e.message)}
   }
   if(added){records=pending;touchRecords();}
   if(added&&payload.from&&payload.to){
     customRangeOn=true;
     $('date-from').value=payload.from;
     $('date-to').value=payload.to;
   }
 }finally{
   lockControls(false);
   renderSetup(added?payload.preferredSender||null:null);
   if(added){setImportTab('files');$('analyze').hidden=false;}
   warn('');showProblems(problems);
 }
 return {added,problems};
}
$('files').onchange=e=>{const arr=Array.from(e.target.files);e.target.value='';addFiles(arr)};
$('drop').onclick=()=>$('files').click();
$('drop').ondragover=e=>{e.preventDefault();$('drop').classList.add('hot')};
$('drop').ondragleave=()=>$('drop').classList.remove('hot');
$('drop').ondrop=e=>{e.preventDefault();$('drop').classList.remove('hot');addFiles(Array.from(e.dataTransfer.files))};
$('clear').onclick=()=>{
 if(busy||!records.length)return;
 hideUndo();showProblems([]);
 const snapshot=librarySnapshot(),count=records.length;
 records=[];touchRecords();warn('');renderSetup();
 showUndo(count+' sohbet kaldırıldı.',snapshot);
};
$('order').onchange=async()=>{
 if(busy||!records.length)return;
 hideUndo();
 lockControls(true);warn('Tarihler okunuyor…');await nextPaint();
 try{
   const changed=[];
   for(const c of records)changed.push(c.entry?{...c,...(await parseEntryAsync(c.entry,$('order').value)).stats}:c);
   records=changed;touchRecords();warn('');
 }catch{
   warn('Bu biçimle bazı dosyalar okunamadı. Tarih biçimi otomatik olarak ayarlandı.');
   $('order').value='auto';
   const recovered=[];
   for(const c of records){
     try{recovered.push(c.entry?{...c,...(await parseEntryAsync(c.entry,'auto')).stats}:c);}
     catch{recovered.push(c);}
   }
   records=recovered;touchRecords();
 }
 lockControls(false);renderSetup();
};
$('range-toggle').onclick=()=>{
 if(busy)return;
 customRangeOn=!customRangeOn;
 if(customRangeOn&&!$('date-from').value&&!$('date-to').value){
   const cur=thisYearRange();
   const yr=+$('year').value;
   if(yr&&yr!==new Date().getFullYear()){
     $('date-from').value=yr+'-01-01';$('date-to').value=yr+'-12-31';
   }else{
     $('date-from').value=cur.from;$('date-to').value=cur.to;
   }
 }
 syncRangeUi();renderSenders();
};
$('range-this-year').onclick=()=>{
 if(busy)return;
 const cur=thisYearRange();
 customRangeOn=true;$('date-from').value=cur.from;$('date-to').value=cur.to;
 syncRangeUi();renderSenders();
};
$('date-from').onchange=()=>{
 if($('date-to').value&&$('date-from').value>$('date-to').value)$('date-to').value=$('date-from').value;
 renderSenders();
};
$('date-to').onchange=()=>{
 if($('date-from').value&&$('date-to').value&&$('date-to').value<$('date-from').value)$('date-from').value=$('date-to').value;
 renderSenders();
};
function renderSetup(preferredSender=null){
 if(!records.length){
   window.GoygoyBridge?.clearReactionCache?.();
   customRangeOn=false;listVersion=0;
   $('date-from').value='';$('date-to').value='';
   if(parseWorker&&!workerPending.size){parseWorker.terminate();parseWorker=null;}
 }
 const old=$('year').value;
 $('setup').hidden=!records.length;
 $('drop').classList.toggle('compact',!!records.length);
 $('drop').querySelector('b').textContent=records.length?'Başka sohbet ekle':window.GoygoyAndroid?'Telefondan dosya seç':'Dosya seç veya buraya bırak';
 $('selected').textContent=records.length+' sohbet';
 $('analyze').disabled=!records.length||busy;
 $('setup-search').hidden=!(archiveHasFiles()||archiveLiveReady());
 setImportTab($('panel-files').hidden?'wa':'files');
 $('filelist').replaceChildren();
 const years=new Set();
 for(const rec of records){
   for(const yr of rec.years.keys())years.add(yr);
   const div=document.createElement('div');div.className='item';
   const text=document.createElement('span');text.textContent=rec.label;text.title=rec.label;
   const count=document.createElement('small');count.textContent=(rec.source==='wa'?'WA · ':'')+fmt(rec.total)+' mesaj';
   const btn=document.createElement('button');btn.type='button';btn.className='round';btn.setAttribute('aria-label',rec.label+' dosyasını çıkar');btn.innerHTML=icon('close');
   btn.onclick=()=>{
     if(busy)return;
     hideUndo();showProblems([]);
     const snapshot=librarySnapshot();
     records=records.filter(c=>c!==rec);touchRecords();warn('');renderSetup();
     showUndo(rec.label+' kaldırıldı.',snapshot);
   };
   div.append(text,count,btn);$('filelist').append(div);
 }
 $('year').replaceChildren(...[...years].sort((a,b)=>b-a).map(y=>new Option(y,y)));
 if(years.has(+old))$('year').value=old;
 syncRangeUi();
 renderSenders(preferredSender);
}
function renderSenders(preferredSender=null){
 const old=preferredSender!==null?preferredSender:$('sender').value;
 const byName=records.length?Goygoy.sendersIn(records,activeTarget()):new Map();
 const senders=[...byName].sort((a,b)=>b[1]-a[1]);
 $('sender').replaceChildren(new Option('Herkes',''),...senders.map(([name,count])=>new Option(name+' · '+fmt(count),name)));
 if(byName.has(old))$('sender').value=old;
 displayCoverage();
}
function current(){
 const target=activeTarget(),sender=$('sender').value||'';
 const key=recordsRev+'|'+sender+'|'+(typeof target==='object'?JSON.stringify(target):String(target));
 if(coverageCache&&coverageCache.key===key)return coverageCache.a;
 const a=Goygoy.summarize(records,target,sender||null);
 coverageCache={key,a};
 return a;
}
function displayCoverage(){
 if(!records.length){$('coverage').textContent='';syncResumeShortcut(null);return}
 if(customRangeOn&&!$('date-from').value&&!$('date-to').value){
   $('coverage').textContent='Başlangıç veya bitiş tarihi seç.';
   $('analyze').disabled=true;syncResumeShortcut(null);return;
 }
 const a=current();
 $('analyze').disabled=busy||!a.total;
 if(!a.total){
   $('coverage').textContent='Seçili tarih aralığında mesaj bulunamadı. Tarih aralığını veya yılı genişlet.';
   syncResumeShortcut(null);
   return;
 }
 syncResumeShortcut(a);
 let text=a.chatCount+' sohbet · '+fmt(a.total)+' mesaj · '+fmt(a.days)+' aktif gün.';
 if(!a.personal)text+=' Kendi mesajlarını görmek için ismini seç.';
 if(records.some(c=>c.ambiguous))text+=' Belirsiz tarihler gün/ay/yıl kabul edildi.';
 const skipped=records.reduce((s,c)=>s+c.bad,0);
 if(skipped)text+=' Geçersiz tarihli '+fmt(skipped)+' satır atlandı.';
 $('coverage').textContent=text;
}
$('year').onchange=()=>renderSenders();
$('sender').onchange=displayCoverage;
$('analyze').onclick=()=>{if(!busy&&records.length){const a=current();if(a.total)play(a)}};
function summarizeChatByRef(ref){
 if(!ref||!records.length)return null;
 const chat=Number.isInteger(ref.recordIndex) ? records[ref.recordIndex]
   : records.find(c=>ref.jid?c.jid===ref.jid:c.label===ref.label);
 return chat?Goygoy.summarizeChat(chat,activeTarget(),$('sender').value||null):null;
}
function rememberAvatar(jid,url){const chat=records.find(c=>c.jid===jid);if(chat)chat.avatar=url;}

// ---- Archive search (offline files + live WhatsApp bridge archive) ----
const ARCHIVE_PAGE=40;
const archiveCollator=new Intl.Collator('tr');
let archiveSource='files',archiveIndex=null,archiveFileSenders=[],archiveBuilding=false,archiveGen=0;
let archiveTimer=null,archiveHits=[],archiveTotal=0,archiveHasMore=false,archiveBusy=false,archiveSeq=0,archiveActiveQuery='';
function archiveHasFiles(){return records.some(r=>r.source==='file'&&r.entry);}
function archiveLiveReady(){try{return Boolean(window.GoygoyBridge?.liveSearchReady?.());}catch{return false;}}
function setArchiveState(state){$('archive').dataset.state=state;}
function setArchiveCount(text,loading=false){
 const el=$('archive-count');
 el.innerHTML='<span class="archive-dot" aria-hidden="true"></span>'+esc(text);
}
function archiveDateLabel(iso){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(iso||''))return iso||'';
 const [y,m,d]=iso.split('-').map(Number);
 return new Date(Date.UTC(y,m-1,d)).toLocaleDateString('tr-TR',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
}
function archiveClock(t){
 const minutes=((t%1440)+1440)%1440;
 return String(Math.floor(minutes/60)).padStart(2,'0')+':'+String(minutes%60).padStart(2,'0');
}
function archiveHighlight(text,terms){
 const s=String(text||'');
 let out='',last=0;
 for(const m of s.matchAll(/[\p{L}\p{M}\p{N}]+/gu)){
   const start=m.index,token=m[0],folded=Goygoy.foldSearch(token);
   let mark=false;
   for(const term of terms){
     if(term.words.length===1){const w=term.words[0];if(term.prefix?folded.startsWith(w):folded===w){mark=true;break;}}
     else if(term.words.includes(folded)){mark=true;break;}
   }
   out+=esc(s.slice(last,start))+(mark?'<mark>'+esc(token)+'</mark>':esc(token));
   last=start+token.length;
 }
 return out+esc(s.slice(last));
}
function renderArchiveResults(){
 const box=$('archive-results');
 if(!archiveHits.length){
   const q=$('archive-query').value.trim();
   const files=archiveHasFiles(),live=archiveLiveReady();
   let title='Arşivinde ara',body='Tam kelime yaz, birden çok kelimeyi birlikte ara ya da "tırnak" içine al. kahve* önek olarak eşleşir.';
   if(q){title='Sonuç bulunamadı';body='Farklı bir kelime, tırnaklı ifade, önek* veya tarih aralığı dene.';}
   else if(!files&&!live){title='Henüz aranacak sohbet yok';body='Sohbet ekle ile TXT veya ZIP dosyası yükle ya da WhatsApp’a bağlan; ardından burada arama yapabilirsin.';}
   const empty=document.createElement('div');empty.className='archive-empty';
   const b=document.createElement('b');b.textContent=title;empty.append(b,document.createTextNode(body));
   box.replaceChildren(empty);return;
 }
 const terms=Goygoy.parseSearchQuery(archiveActiveQuery).terms;
 const frag=document.createDocumentFragment();
 for(const h of archiveHits){
   const wrap=document.createElement('div');
   wrap.innerHTML='<article class="archive-hit" role="listitem"><div class="hit-meta"><span class="hit-chat" dir="auto">'+esc(h.chat)+'</span><span class="hit-sender" dir="auto">'+esc(h.sender)+'</span><time class="hit-time">'+esc(h.dateLabel+' · '+h.time)+'</time></div><p class="hit-text" dir="auto">'+archiveHighlight(h.text,terms)+'</p></article>';
   if(wrap.firstElementChild)frag.append(wrap.firstElementChild);
 }
 box.replaceChildren(frag);
}
function syncArchiveScope(hasFiles,live){
 const both=hasFiles&&live;
 $('archive-scope').hidden=!both;
 $('archive-scope-files').setAttribute('aria-pressed',String(archiveSource==='files'));
 $('archive-scope-live').setAttribute('aria-pressed',String(archiveSource==='live'));
 $('archive-lead').textContent=archiveSource==='live'
   ? 'Tam kelime, “ifade” veya önek* ile bağlı WhatsApp arşivinde ara. Sonuçlar en yeniden eskiye sıralanır.'
   : archiveSource==='files'&&hasFiles
     ? 'Tam kelime, “ifade” veya önek* ile yüklenen sohbetlerde ara. Sonuçlar en yeniden eskiye sıralanır.'
     : 'Tam kelime, “ifade” veya önek* ile arşivini tara. Başlamak için sohbet ekle ya da WhatsApp’a bağlan.';
}
function updateArchiveClear(){
 $('archive-clear').hidden=!($('archive-from').value||$('archive-to').value||$('archive-sender').value);
}
function resetArchive(){
 archiveGen++;archiveSeq++;
 archiveBuilding=false;archiveIndex=null;archiveFileSenders=[];
 archiveHits=[];archiveTotal=0;archiveHasMore=false;archiveBusy=false;archiveActiveQuery='';
 clearTimeout(archiveTimer);archiveTimer=null;
 $('archive-query').value='';$('archive-from').value='';$('archive-to').value='';
 $('archive-sender').replaceChildren(new Option('Herkes',''));
 $('archive-results').replaceChildren();
 $('archive-more').hidden=true;
 updateArchiveClear();
}
function openArchive(){
 const hasFiles=archiveHasFiles(),live=archiveLiveReady();
 archiveSource=live&&!hasFiles?'live':'files';
 resetArchive();
 syncArchiveScope(hasFiles,live);
 openDialog('archive',true);
 setArchiveState('idle');setArchiveCount('Aramaya hazır');
 renderArchiveResults();
 const gen=archiveGen;
 if(archiveSource==='files'&&hasFiles)prepareFileIndex(gen);
 requestAnimationFrame(()=>{try{$('archive-query').focus({preventScroll:true});}catch{}});
}
function scheduleArchiveSearch(){
 clearTimeout(archiveTimer);
 archiveTimer=setTimeout(()=>{archiveTimer=null;runArchiveSearch(false);},160);
}
async function prepareFileIndex(gen){
 if(archiveBuilding||archiveIndex)return;
 archiveBuilding=true;
 try{
  const files=records.filter(r=>r.source==='file'&&r.entry);
  const order=$('order').value;
  const senderSet=new Set();
  const built=[];
  setArchiveState('loading');
  for(let k=0;k<files.length;k++){
   if(gen!==archiveGen)return;
   if(archiveSource==='files')setArchiveCount('Sohbetler hazırlanıyor… '+(k+1)+' / '+fmt(files.length));
   const rec=files[k];
   let rows=[],tokens=null;
   try{const data=await rowsEntryAsync(rec.entry,order,true);rows=data.rows||[];tokens=data.tokens||null;}catch{rows=[];}
   if(gen!==archiveGen)return;
   for(const row of rows)senderSet.add(row.s);
   built.push({label:rec.label||'Sohbet',rows,tokens});
  }
  if(gen!==archiveGen)return;
  archiveIndex=built;
  archiveFileSenders=[...senderSet].sort((a,b)=>archiveCollator.compare(a,b));
  if(!$('archive').open||archiveGen!==gen||archiveSource!=='files')return;
  updateArchiveSenders(archiveFileSenders);
  setArchiveState('idle');setArchiveCount('Aramaya hazır');
  runArchiveSearch(false);
 }finally{
  if(gen===archiveGen)archiveBuilding=false;
 }
}
function updateArchiveSenders(senders){
 const sel=$('archive-sender'),cur=sel.value;
 const list=[...(senders||[])];
 if(cur&&!list.includes(cur))list.push(cur);
 sel.replaceChildren(new Option('Herkes',''),...list.map(s=>new Option(s,s)));
 sel.value=cur;
 updateArchiveClear();
}
async function runArchiveSearch(append=false){
 if(!$('archive').open)return;
 clearTimeout(archiveTimer);archiveTimer=null;
 updateArchiveClear();
 const raw=$('archive-query').value;
 const parsed=Goygoy.parseSearchQuery(raw);
 if(!parsed.valid){
  archiveSeq++;archiveBusy=false;archiveHits=[];archiveTotal=0;archiveHasMore=false;archiveActiveQuery='';
  $('archive-more').hidden=true;
  renderArchiveResults();setArchiveState('idle');setArchiveCount('Aramak için bir kelime yaz');
  return;
 }
 if(archiveSource==='files'&&!archiveIndex){
  if(!archiveBuilding)prepareFileIndex(archiveGen);
  return;
 }
 let from=$('archive-from').value||'',to=$('archive-to').value||'';
 if(from&&to&&from>to){[from,to]=[to,from];$('archive-from').value=from;$('archive-to').value=to;}
 const sender=$('archive-sender').value||'';
 const offset=append?archiveHits.length:0;
 const seq=++archiveSeq;
 const oldCount=archiveHits.length,prevScroll=$('archive-results').scrollTop;
 archiveBusy=true;
 $('archive-more').disabled=true;
 setArchiveState('loading');
 setArchiveCount(append?'Daha fazla sonuç getiriliyor…':'Aranıyor…');
 if(!append){archiveHits=[];archiveTotal=0;archiveHasMore=false;}
 try{
  if(archiveSource==='live'){
   if(!archiveLiveReady())throw Error('Bağlı cihaz oturumu kapalı. Canlı arşivde aramak için WhatsApp’a yeniden bağlan.');
   const res=await window.GoygoyBridge.searchLive({query:raw,from,to,sender,offset,limit:ARCHIVE_PAGE});
   if(seq!==archiveSeq||!$('archive').open)return;
   const hits=(res.hits||[]).map(h=>({chat:h.chat,sender:h.sender,dateLabel:archiveDateLabel(h.date),time:h.time||'',text:h.text}));
   archiveHits=append?archiveHits.concat(hits):hits;
   archiveTotal=res.total||archiveHits.length;
   archiveHasMore=Boolean(res.hasMore);
   updateArchiveSenders(res.senders||[]);
  }else{
   const fromDay=from?Goygoy.toDayNum(from):null,toDay=to?Goygoy.toDayNum(to):null;
   const matches=[];
   let ord=0;
   for(const chat of archiveIndex){
    const rows=chat.rows,tokens=chat.tokens;
    for(let ri=0;ri<rows.length;ri++){
     const row=rows[ri],order=ord++;
     if(fromDay!==null&&row.d<fromDay)continue;
     if(toDay!==null&&row.d>toDay)continue;
     if(sender&&row.s!==sender)continue;
     if(!Goygoy.matchSearchTokens(tokens?.[ri]||Goygoy.searchTokens(row.b),parsed))continue;
     matches.push({row,chat:chat.label,ord:order});
    }
   }
   matches.sort((a,b)=>b.row.t-a.row.t||b.ord-a.ord);
   const total=matches.length;
   const page=matches.slice(offset,offset+ARCHIVE_PAGE).map(m=>({
    chat:m.chat,sender:m.row.s,dateLabel:archiveDateLabel(Goygoy.fromDayNum(m.row.d)),time:archiveClock(m.row.t),text:m.row.b
   }));
   archiveHits=append?archiveHits.concat(page):page;
   archiveTotal=total;archiveHasMore=archiveHits.length<total;
  }
  if(seq!==archiveSeq)return;
  archiveBusy=false;archiveActiveQuery=raw;
  renderArchiveResults();
  if(append){
   const firstNew=$('archive-results').children[oldCount];
   if(firstNew)$('archive-results').scrollTop=Math.max(0,firstNew.offsetTop-$('archive-results').offsetTop-4);
   else $('archive-results').scrollTop=prevScroll;
  }else $('archive-results').scrollTop=0;
  setArchiveState(archiveTotal?'ready':'empty');
  setArchiveCount(archiveTotal?fmt(archiveTotal)+' sonuç · en yeni önce':'Sonuç bulunamadı');
  $('archive-more').hidden=!archiveHasMore;
  $('archive-more').disabled=false;
 }catch(err){
  if(seq!==archiveSeq)return;
  archiveBusy=false;archiveHits=[];archiveTotal=0;archiveHasMore=false;
  $('archive-more').hidden=true;
  const empty=document.createElement('div');empty.className='archive-empty';
  const b=document.createElement('b');b.textContent='Arama yapılamadı';
  empty.append(b,document.createTextNode(err.message||'Tekrar dene.'));
  $('archive-results').replaceChildren(empty);
  setArchiveState('error');setArchiveCount('Arama yapılamadı');
 }
}
function setArchiveSource(source){
 if(archiveSource===source)return;
 archiveSource=source;archiveSeq++;
 archiveBusy=false;archiveHits=[];archiveTotal=0;archiveHasMore=false;archiveActiveQuery='';
 clearTimeout(archiveTimer);archiveTimer=null;
 $('archive-sender').replaceChildren(new Option('Herkes',''));
 $('archive-more').hidden=true;
 updateArchiveClear();
 syncArchiveScope(archiveHasFiles(),archiveLiveReady());
 renderArchiveResults();
 if(source==='files'&&archiveHasFiles()){
  setArchiveState('idle');setArchiveCount('Aramaya hazır');
  if(archiveIndex){updateArchiveSenders(archiveFileSenders);runArchiveSearch(false);}
  else prepareFileIndex(archiveGen);
 }else if($('archive-query').value.trim())runArchiveSearch(false);
 else{setArchiveState('idle');setArchiveCount('Aramaya hazır');}
}
$('archive-form').onsubmit=e=>{e.preventDefault();runArchiveSearch(false);};
$('archive-query').oninput=()=>{updateArchiveClear();scheduleArchiveSearch();};
$('archive-from').onchange=$('archive-to').onchange=()=>{updateArchiveClear();runArchiveSearch(false);};
$('archive-sender').onchange=()=>{updateArchiveClear();runArchiveSearch(false);};
$('archive-more').onclick=()=>{if(!archiveBusy)runArchiveSearch(true);};
$('archive-clear').onclick=()=>{$('archive-from').value='';$('archive-to').value='';$('archive-sender').value='';updateArchiveClear();runArchiveSearch(false);};
$('archive-scope-files').onclick=()=>{if(archiveHasFiles())setArchiveSource('files');};
$('archive-scope-live').onclick=()=>{if(archiveLiveReady())setArchiveSource('live');};
document.querySelectorAll('.archive-example').forEach(b=>b.onclick=()=>{
 $('archive-query').value=b.dataset.q||'';
 updateArchiveClear();
 try{$('archive-query').focus({preventScroll:true});}catch{}
 runArchiveSearch(false);
});
document.querySelectorAll('[data-open="archive"]').forEach(b=>b.onclick=openArchive);
$('setup-search').onclick=openArchive;
$('report-search').onclick=openArchive;
$('wa-archive-btn').onclick=openArchive;
$('archive').onclose=()=>{
 if($('archive').open)return;
 resetArchive();
};
function archiveDisconnected(){
 const files=archiveHasFiles();
 $('setup-search').hidden=!files;
 if(!$('archive').open)return;
 if(archiveSource==='live'){
   resetArchive();
   if(files)setArchiveSource('files');else $('archive').close();
 }else syncArchiveScope(files,false);
}
$('imports').addEventListener('close',()=>{hideUndo();});
window.GoygoyBridge={rememberAvatar,ingestChats:ingestBridgeChats,setImportTab,openImports:mode=>{openDialog('imports');if(mode)setImportTab(mode);},thisYearRange,format:fmt,summarizeChatByRef,archiveDisconnected,hasFileRecords:()=>records.some(r=>r.source==='file'&&r.entry)};
