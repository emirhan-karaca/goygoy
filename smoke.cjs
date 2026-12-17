// Offline checks for the distribution without a browser. Provides only the DOM methods used by this app.
const {test}=require('node:test'), assert=require('node:assert/strict'), fs=require('node:fs'),vm=require('node:vm'),crypto=require('node:crypto');
const html=fs.readFileSync(process.argv[2]||'Goygoy.html','utf8');
const scripts=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
test('offline package has all code and graphics, script hashes are valid',()=>{
 assert.equal(scripts.length,5);
 assert.match(html,/data:font\/woff2;base64,/);
 for(const code of scripts)assert(html.includes("'sha256-"+crypto.createHash('sha256').update(code).digest('base64')+"'"));
 assert.match(html,/data:image\/webp;base64,/);assert.doesNotMatch(html,/(?:href|src)="(?:\.|https?|art\/)/);
 assert.match(html,/connect-src 'none'/);
});
class Element{
 constructor(tag='div',value=''){Object.assign(this,{children:[],tagName:tag,style:{},dataset:{},value,open:false,innerHTML:'',textContent:'',parentElement:{},classList:{add(){},remove(){},toggle(){}}})}
 setAttribute(k,v){this[k]=v}
 append(...a){this.children.push(...a);this.firstChild=this.children[0]}
 replaceChildren(...a){this.children=[];this.append(...a);this.value=a[0]?.value||''}
 showModal(){this.open=true}
 close(){this.open=false;this.onclose?.()}
 addEventListener(){}
 querySelector(){return new Element()}
 click(){this.onclick?.()}
}
const elements=Object.fromEntries([...html.matchAll(/id="(.*?)"/g)].map(m=>[m[1],new Element()]));
const document={getElementById:id=>elements[id],createElement:t=>new Element(t),
 querySelectorAll:s=>s==='dialog[open]'?Object.values(elements).filter(e=>e.open):[],
 querySelector:()=>new Element(),addEventListener(){}};
const runtime=vm.createContext({document,window:{matchMedia:()=>({matches:false})},navigator:{},Option:class extends Element{
 constructor(title,val){super('option',String(val));this.textContent=title}
},Intl,TextDecoder,Uint8Array,ArrayBuffer,DataView,Map,performance,Blob,File,DecompressionStream,
 requestAnimationFrame:()=>0,cancelAnimationFrame(){},setTimeout,clearTimeout});
test('simulated UI handles demo, real parser, duplicate TXT, 2 years, name filter, replay and deletion',async()=>{
 for(const code of scripts)vm.runInContext(code,runtime);
 const e=elements;
 assert.match(e.sample.innerHTML,/24\.836/);
 e.demo.click();assert.equal(e.story.open,true);assert.equal(e.timeline.children.length,23);
 e['pause-btn'].click();e.next.click();assert.match(e.live.innerHTML,/Ece/);
 vm.runInContext('openDuoChat({label:"Ece"})',runtime);
 assert.equal(e.timeline.children.length,11);assert.equal(e['duo-back'].hidden,false);
 assert.match(e.live.innerHTML,/Sen × Ece/);
 e['duo-back'].click();assert.equal(e.timeline.children.length,23);assert.equal(e['duo-back'].hidden,true);
 e.other.click();assert.equal(e.story.open,false);assert.equal(e.imports.open,true);
 const f=new File(['31.12.25 23:00 - Deniz: test\n01.01.26 00:00 - Deniz: selam\n01.01.26 00:01 - Ada: merhaba\n01.01.26 00:02 - Deniz: 🥹'],'WhatsApp Chat with Ada.txt');
 e.order.value='auto';runtime.files=[f,f];await vm.runInContext('addFiles(files)',runtime);
 assert.equal(e.filelist.children.length,1);assert.match(JSON.stringify(e.problems),/zaten ekli/);
 assert.equal(e.year.children.length,2);assert.equal(e.sender.children.length,3);
 assert.match(e.coverage.textContent,/3 mesaj/);
 e.sender.value='Deniz';e.sender.onchange();assert.match(e.coverage.textContent,/2 mesaj/);
 await vm.runInContext('ingestBridgeChats({replace:true,chats:[{text:"bozuk"}]})',runtime);
 assert.equal(e.filelist.children.length,1);assert.match(e.coverage.textContent,/2 mesaj/);
 e['range-toggle'].click();e['date-to'].value='';e['date-to'].onchange();
 assert.equal(e['date-from'].value,'2026-01-01');
 e['date-from'].value='';e['date-from'].onchange();assert.equal(e.analyze.disabled,true);
 e['range-toggle'].click();
 assert.equal(e['resume-card'].hidden,false);
 e.analyze.click();assert.match(e.live.innerHTML,/>2</);e.next.click();assert.match(e.live.innerHTML,/Ada/);
 e.story.close();assert.equal(e['resume-card'].hidden,false);assert.match(e['resume-meta'].textContent,/2 mesaj/);
 e['resume-card'].click();assert.equal(e.story.open,true);assert.match(e.live.innerHTML,/Ada/);
 e.mask.click();assert.doesNotMatch(e.live.innerHTML,/Ada/);
 e.story.close();e.demo.click();e.story.close();e['resume-card'].click();
 assert.doesNotMatch(e.live.innerHTML,/Ada/);
 e['details-btn'].click();assert.equal(e.report.open,true);
 assert.doesNotMatch(e['report-body'].innerHTML,/Ada|Deniz/);
 assert.match(e['report-body'].innerHTML,/Toplam kelime/);
 e.report.close();
 e.timeline.children.at(-1).click();assert.equal(e.save.hidden,false);assert.doesNotMatch(e.live.innerHTML,/Deniz|Ada/);
 e.replay.click();assert.equal(e.save.hidden,true);e.other.click();e.clear.click();assert.equal(e.setup.hidden,true);
 assert.equal(e['resume-card'].hidden,true);
 assert.equal(e['resume-meta'].textContent,'');
 assert.equal(e.sender.children.length,1);assert.equal(e.analyze.disabled,true);
});
test('bridge imports more than 60 identical transcripts from different chat IDs',async()=>{
 const result=await vm.runInContext(`ingestBridgeChats({replace:true,chats:Array.from({length:125},(_,i)=>({
   jid:i+'@s.whatsapp.net',label:'Kişi '+i,text:'[2026-02-22, 18:18:18] Ben: Deneme'
 }))})`,runtime);
 assert.equal(result.added,125);
 assert.equal(elements.filelist.children.length,125);
 assert.match(elements.coverage.textContent,/125 sohbet · 125 mesaj/);
 elements.clear.click();
});
test('share poster layout uses approved numeric fields only and supports themes + per-card PNG',()=>{
 const drawn=[];
 const ctx=new Proxy({fillText:(s)=>drawn.push(s)},{get:(o,k)=>o[k]||(()=>{})});
 document.createElement=()=>({getContext:()=>ctx});
 const card=vm.runInContext('paintPoster({...demo, demo:false, top:[["SecretName",10]]},"night")',runtime);
 assert.equal(card.width,1080);assert.equal(card.height,1920);
 assert.ok(drawn.includes('24.836'));assert.ok(!drawn.join('').includes('SecretName'));
 assert.ok(drawn.includes('166.600'));assert.ok(drawn.includes('5.410'));
 assert.ok(!drawn.join('').includes('Ece'));
 const slideDrawn=[];
 const sCtx=new Proxy({fillText:(s)=>slideDrawn.push(s)},{get:(o,k)=>o[k]||(()=>{})});
 document.createElement=()=>({getContext:()=>sCtx});
 const single=vm.runInContext('paintSlideCard(slides(demo,true)[7])',runtime);
 assert.equal(single.width,1080);assert.equal(single.height,1920);
 assert.ok(!slideDrawn.join('').includes('Ece'));
 assert.ok(slideDrawn.some(t=>t.includes('Sohbet #1')));
});
