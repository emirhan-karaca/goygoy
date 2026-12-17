'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const zlib = require('node:zlib'),vm = require('node:vm');
const G=require('./dist/engine.js');
const android=[
'31.12.2025 23:59 - Ece: Seneye görüşürüz!',
'01.01.2026 00:00 - Mesajlar ve aramalar uçtan uca şifrelidir.',
'01.01.2026 00:00 - Ben: Yeniden! 😂',
'Bu ayrı mesaj değil. 😂',
'1.01.2026 12:21 - Ece: İyi seneler 🎇',
'02.01.2026 23:03 - Ben: <Medya dahil edilmedi>',
'03.01.26 23:35 - Ben: 🎉',
'03.01.26 23:35 - Ben: 🎉',
'31.02.26 00:00 - Ben: geçersiz'
].join('\r\n');
const ios=[
 '\u200e[1.01.26, 00:02:05] Ben: Merhaba 👍🏻',
 '[1.01.26, 00:03:07] Melis: 👨‍👨‍👧‍👧',
 '[1.01.26, 00:03:09] Ali: Günaydın 🇹🇷',
 '[4.01.26, 12:00:00] Ben: Tamam',
 '[16.08.26, 13:04:07] Melis: 🙂'
].join('\n');
const a={...G.parse(android),label:'Ece'}, b={...G.parse(ios),label:'Grup'};
test('Android multiline, system notice, invalid date, consecutive identical messages',()=>{
 assert.equal(a.total,6);assert.equal(a.bad,1);assert.equal(a.years.get(2026).get('Ben').total,4);
 assert.equal(a.years.get(2026).get('Ben').faces.get('😂'),2);
 assert.equal(a.years.get(2026).get('Ben').faces.get('🎉'),2);
});
test('iPhone group emoji boundaries',()=>{
 assert.equal(b.total,5);
 const s=G.summarize([b],2026);
 assert.deepEqual(new Map(s.faces),new Map([['👍🏻',1],['👨‍👨‍👧‍👧',1],['🇹🇷',1],['🙂',1]]));
 assert.equal(s.people,3);assert.equal(s.days,3);
});
test('year, author and chat aggregation',()=>{
 const s=G.summarize([a,b],2026,'Ben');
 assert.equal(s.total,6);assert.equal(s.streak,4);assert.equal(s.days,4);
 assert.equal(s.peakHour,23);assert.equal(s.hours[0],2);
 assert.deepEqual(s.top,[['Ece',4],['Grup',2]]);
 assert.equal(G.summarize([a,b],2026).total,10);
 assert.equal(G.summarize([a,b],2025).total,1);
 assert.equal(G.summarize([a,b],2025).streak,1);
});
test('AM/PM, date order override, ISO and leap day',()=>{
 const r=G.parse('2/29/24, 12:01\u202fAM - You: msg\n3/1/24, 12:00 PM - You: hi');
 assert.equal(r.order,'mdy');const s=G.summarize([r],2024);
 assert.equal(s.streak,2);assert.equal(s.hours[0],1);assert.equal(s.hours[12],1);
 const v='01/02/22, 22:15 - A: msg';
 assert.equal(G.summarize([G.parse(v,'mdy')],2022).peakMonth,0);
 assert.equal(G.summarize([G.parse(v,'dmy')],2022).peakMonth,1);
 assert.equal(G.summarize([G.parse('[2026-05-21, 01:02:03] K: ok')],2026).peakMonth,4);
 assert.throws(()=>G.parse('abc'));
});
function zip(text,method=8,filename='_chat.txt'){
 const name=Buffer.from(filename),content=Buffer.from(text);
 const body=method===8?zlib.deflateRawSync(content):content;
 const header=Buffer.alloc(30),directory=Buffer.alloc(46),footer=Buffer.alloc(22);
 header.writeUInt32LE(0x04034b50);header.writeUInt16LE(method,8);header.writeUInt32LE(zlib.crc32(content),14);
 header.writeUInt32LE(body.length,18);header.writeUInt32LE(content.length,22);header.writeUInt16LE(name.length,26);
 directory.writeUInt32LE(0x02014b50);header.copy(directory,6,4,30);
 footer.writeUInt32LE(0x06054b50);footer.writeUInt16LE(1,8);footer.writeUInt16LE(1,10);
 footer.writeUInt32LE(directory.length+name.length,12);footer.writeUInt32LE(header.length+name.length+body.length,16);
 const bytes=Buffer.concat([header,name,body,directory,name,footer]);
 return Uint8Array.from(bytes).buffer;
}
test('media ZIP joins Android and iOS references by content, skips missing assets and respects the date',async()=>{
 const content=[
  '04.06.26 08:00 - Ece: GIF-one.mp4 (dosya ekli)',
  '05.06.26 08:00 - Ben: <attached: GIF-two.mp4>',
  '05.06.26 08:01 - Ece: <attached: sticker.webp>',
  '05.06.26 08:02 - Ben: <attached: missing.gif>'
 ].join('\n');
 const parts=[zip(content),zip('clip',0,'GIF-one.mp4'),zip('clip',8,'GIF-two.mp4'),zip('image',0,'sticker.webp')];
 const locals=[],dirs=[];
 let at=0;
 for(const part of parts){
   const bytes=Buffer.from(part);
   const offset=bytes.readUInt32LE(bytes.length-6);
   const dir=bytes.subarray(offset,-22);
   dir.writeUInt32LE(at,42);dirs.push(dir);
   locals.push(bytes.subarray(0,offset));at+=offset;
 }
 const footer=Buffer.from(parts[0]).subarray(-22);
 footer.writeUInt16LE(parts.length,8);footer.writeUInt16LE(parts.length,10);
 footer.writeUInt32LE(Buffer.concat(dirs).length,12);footer.writeUInt32LE(at,16);
 const file=new File([...locals,...dirs,footer],'WhatsApp Chat with Ece.zip');
 const {value}=await G.fileEntries(file).next();
 const {stats}=await G.parseEntry(value);
 const {style}=G.summarize([stats],2026);
 assert.equal(style.mediaCount,4);
 assert.equal(style.topGifs.length,1);
 assert.equal(style.topGifs[0].count,2);
 assert.equal(style.topStickers[0].count,1);
 assert.equal(G.decode(await G.extract(style.topGifs[0].asset)),'clip');
 const filtered=G.summarize([stats],{from:'2026-06-05',to:'2026-06-05'},'Ben').style;
 assert.equal(filtered.topGifs[0].count,1);
 assert.equal(filtered.topStickers.length,0);
 assert.equal(filtered.topWords.length,0);
});
test('ZIP stored and compressed + plain TXT, corrupted and oversized files',async()=>{
 for(const type of [0,8]){
   const file=new File([zip(ios,type)],'WhatsApp Chat with Goygoy.zip');
   const entries=await G.read(file);
   assert.equal(entries[0].label,'Goygoy');assert.equal(G.parse(G.decode(entries[0].raw)).total,5);
 }
 const txt=await G.read(new File([android],'WhatsApp Chat with Ece.txt'));
 assert.equal(G.parse(G.decode(txt[0].raw)).total,6);
 const broken=zip(ios,0);new Uint8Array(broken)[52]^=1;
 await assert.rejects(G.unzip(broken));await assert.rejects(G.unzip(zip(ios),10));
 await assert.rejects(G.unzip(new ArrayBuffer(1)));
});
test('a ZIP can span 90 MiB and 60 chats, and one oversized TXT does not block later entries',async()=>{
 const single=Buffer.from(zip(ios+'x'.repeat(1280*1024)));
 const footer=Buffer.from(single.subarray(-22));
 const offset=footer.readUInt32LE(16), local=single.subarray(0,offset), dir=single.subarray(offset,-22);
 const count=76;
 const entries=Array.from({length:count},(_,i)=>{
   const record=Buffer.from(dir);
   record.writeUInt32LE(i*local.length,42);
   if(!i)record.writeUInt32LE(G.LIMIT+1,24);
   return record;
 });
 footer.writeUInt16LE(count,8);footer.writeUInt16LE(count,10);
 footer.writeUInt32LE(dir.length*count,12);footer.writeUInt32LE(local.length*count,16);
 const file=new File([...Array(count).fill(local),...entries,footer],'multiple.zip');
 let read=0,bytes=0;
 for await(const entry of G.fileEntries(file)){
   if(!read)await assert.rejects(G.extract(entry),/40 MB/);
   else bytes+=(await G.extract(entry)).length;
   read++;
 }
 assert.equal(read,count);
 assert.ok(bytes>90*1024*1024);
});
test('story count, correct sample totals, safe rendering, empty emoji and name-free final slide',()=>{
 const source=fs.readFileSync('dist/main.js','utf8').split('const examples=')[0];
 const view=vm.runInNewContext(source+'\n;({slides, duoSlides, demo, demoDuo, podiumRowsHtml})',{Goygoy:G});
 for(const axis of ['months','hours','weekdays'])assert.equal(view.demo[axis].reduce((x,y)=>x+y),view.demo.total);
 const hmTotal=view.demo.heatmap.flat().reduce((x,y)=>x+y,0);
 assert.equal(hmTotal,view.demo.total);
 const allSlides=view.slides(view.demo);
 assert.equal(allSlides.length,23);
 assert.match(allSlides.find(c=>c.label==='En sık kullanılan kelime').html,/tamam/);
 assert.ok(!allSlides.some(c=>c.label==='Mesaj serisi'));
 assert.ok(allSlides.some(c=>c.label==='1 numaralı sohbetin'));
 assert.ok(allSlides.some(c=>c.label==='Ay ay yılın'));
 assert.ok(allSlides.some(c=>c.label==='Dijital detoks'));
 assert.ok(allSlides.some(c=>c.label==='Grup içi rolün'));
 assert.ok(allSlides.some(c=>c.label==='Medya ve GIF’ler'));
 assert.ok(allSlides.some(c=>c.label==='Sohbet kimliğin'));
 assert.ok(allSlides.some(c=>c.label==='En sık kullanılan ifadeler'));
 assert.ok(allSlides.some(c=>c.label==='Kelime bulutu'));
 assert.ok(allSlides.some(c=>c.label==='İmza kelimelerin'));
 assert.match(allSlides.find(c=>c.label==='Ödül dolabın').html,/Çift Mesaj CEO’su.*Kaos Bakanı.*Emoji Ekonomisti.*Meme Lord.*Gece Kuşu.*Sohbet Katili/s);
 const duo=view.demoDuo('Ece');
 const dSlides=view.duoSlides(duo,false);
 assert.equal(dSlides.length,11);
 assert.match(dSlides[0].html,/Sen × Ece/);
 assert.ok(dSlides.some(c=>c.label==='En sık kullanılan ifadeler'));
 assert.ok(dSlides.some(c=>c.label==='Kelime bulutu'));
 assert.ok(dSlides.some(c=>c.label==='İmza kelimeleriniz'));
 assert.match(dSlides.find(c=>c.label==='İkili ödüller').html,/Çift Mesaj CEO’su/);
 const dMasked=view.duoSlides(duo,true);
 assert.doesNotMatch(dMasked.map(c=>c.html).join(''),/Ece/);
 assert.doesNotMatch(JSON.stringify(dMasked.map(c=>c.png)),/Ece|kahve|hallederiz/);
 const groupSlides=view.duoSlides(view.demoDuo('Goygoy Ekibi'));
 assert.ok(groupSlides.some(c=>c.label==='Grup ödülleri'));
 const groupMasked=view.duoSlides(view.demoDuo('Goygoy Ekibi'),true);
 assert.doesNotMatch(groupMasked.map(c=>c.html).join(''),/Ece|Mert|Selin|Goygoy Ekibi/);
 const m=G.summarize([{...G.parse('21.04.26 09:00 - A: Hi'),label:'<img src=x onerror=bad>'}],2026);
 const cards=view.slides(m);assert.equal(cards.length,5);assert.doesNotMatch(cards[1].html,/<img src=x/);
 assert.doesNotMatch(cards.at(-1).html,/onerror|undefined|NaN/);
 assert.ok(allSlides.some(c=>c.label==='En yoğun gün'));
 assert.ok(!cards.some(c=>c.label==='En yoğun gün'));
 assert.match(cards.find(c=>c.label==='En yoğun saat').html,/21 Nis 2026/);
 const maskedHtml=view.podiumRowsHtml(view.demo.podium,'group',true);
 assert.doesNotMatch(maskedHtml,/Goygoy Ekibi|Aile Grubu|Ece/);
 assert.match(maskedHtml,/Sohbet #1/);
});
test('deep insights: heatmap, starters, median reply speed, style metrics, longest session and podium',()=>{
 const convo=[
  '03.01.2026 22:00 - Ben: Selam nasılsın?',
  '03.01.2026 22:02 - Ece: İyiyim sen nasılsın?',
  '03.01.2026 22:05 - Ben: Harika, akşam plan var mı?',
  '03.01.2026 22:14 - Ece: Evet sinema! <Medya dahil edilmedi>',
  '03.01.2026 22:15 - Ben: <Medya dahil edilmedi>',
  '04.01.2026 10:00 - Ece: Günaydın!',
  '04.01.2026 10:10 - Ben: Günaydın kahve içelim mi?'
 ].join('\n');
 const group=[
  '04.01.2026 21:00 - Ali: Akşam halı saha?',
  '04.01.2026 21:04 - Can: Geliyorum',
  '04.01.2026 21:06 - Ben: Ben de varım'
 ].join('\n');
 const c1={...G.parse(convo),label:'Ece'}, c2={...G.parse(group),label:'Halı Saha'};
 const s=G.summarize([c1,c2],2026,'Ben');
 // 03.01.2026 is Saturday (index 5), 04.01.2026 is Sunday (index 6)
 assert.equal(s.weekdays[5],3);
 assert.equal(s.weekdays[6],2);
 assert.equal(s.heatmap[5][3],3); // Saturday evening (22:xx)
 assert.equal(s.heatmap[6][1],1); // Sunday morning (10:10)
 assert.equal(s.heatmap[6][3],1); // Sunday evening (21:06)
 // Starters: c1 started 2x (Ben @03.01 22:00, Ece @04.01 10:00), c2 started 1x (Ali @04.01 21:00) -> 3 total, Ben=1 (33%)
 assert.equal(s.interactions.totalStarters,3);
 assert.equal(s.interactions.myStarters,1);
 assert.equal(s.interactions.myStarterPct,33);
 // Replies by Ben: 22:05 (3m after Ece 22:02), 22:15 (1m after Ece 22:14), 10:10 (10m after Ece 10:00), 21:06 (2m after Can 21:04) -> sorted [1,2,3,10], median (2+3)/2 = 2.5 -> 3 min
 assert.equal(s.interactions.replyCount,4);
 assert.equal(s.interactions.replyMedianMin,3);
 // Style: Ben sent 5 msgs total, 1 media (<Medya dahil edilmedi> = 20%), 4 text msgs, 3 questions (75%)
 assert.equal(s.style.mediaCount,1);
 assert.equal(s.style.mediaPct,20);
 assert.equal(s.style.questionCount,3);
 assert.equal(s.style.questionPct,75);
 assert.equal(s.style.curiousChat.label,'Ece');
 // Longest continuous session in c1: 22:00..22:15 = 15 minutes (gaps 2m, 3m, 9m, 1m all <= 10m)
 assert.equal(s.style.longestSession.minutes,15);
 assert.equal(s.style.longestSession.msgs,5);
 // Podium classification
 assert.equal(s.podium.length,2);
 assert.equal(s.podium[0].label,'Ece');assert.equal(s.podium[0].isGroup,false);
 assert.equal(s.podium[1].label,'Halı Saha');assert.equal(s.podium[1].isGroup,true);
 // Isolated Worker factory sanity check
 const isolated=G._factory();
 assert.equal(isolated.parse(convo).total,7);
});
test('custom date range filtering, sendersIn and cross-year aggregation',()=>{
 const sub=G.summarize([a,b],{from:'2026-01-01',to:'2026-01-02'},'Ben');
 assert.equal(sub.total,3);assert.equal(sub.days,2);assert.equal(sub.streak,2);assert.equal(sub.customRange,true);
 assert.equal(sub.faces.get?sub.faces.get('😂'):new Map(sub.faces).get('😂'),2);
 assert.equal(new Map(sub.faces).has('🎉'),false);
 const cross=G.summarize([a,b],{from:'2025-12-31',to:'2026-01-01'});
 assert.equal(cross.year,'2025–2026');assert.equal(cross.total,6);assert.equal(cross.streak,2);
 const senders=G.sendersIn([a,b],{from:'2026-08-01',to:'2026-08-31'});
 assert.deepEqual([...senders],[['Melis',1]]);
 const parsedSlice=G.parse(android,'auto',{from:'2026-01-01',to:'2026-01-02'});
 assert.equal(parsedSlice.total,3);assert.equal(parsedSlice.years.has(2025),false);
 const source=fs.readFileSync('dist/main.js','utf8').split('const examples=')[0];
 const view=vm.runInNewContext(source+'\n;({slides, demo})',{Goygoy:G});
 const cards=view.slides(sub);
 assert.match(cards[0].html,/Bu aralıkta tam/);
 assert.match(cards[0].html,/1 Oca – 2 Oca 2026/);
});
test('script syntax, local resources and DOM references',()=>{
 const html=fs.readFileSync('dist/index.html','utf8');
 const ids=[...html.matchAll(/id="(.*?)"/g)].map(m=>m[1]);assert.equal(new Set(ids).size,ids.length);
 const scripts=[...html.matchAll(/<script src="(.*?)"/g)].map(m=>fs.readFileSync('dist/'+m[1],'utf8')).join('\n');
 new vm.Script(scripts);
 for(const m of scripts.matchAll(/\$\('([^']+)'\)/g))assert.ok(ids.includes(m[1]),m[1]);
 assert.doesNotMatch(scripts,/\b(fetch\(|XMLHttpRequest|sendBeacon|localStorage|sessionStorage|indexedDB|WebSocket)\b/);
 const bridgeClient=fs.readFileSync('bridge/wa-bridge.js','utf8');
 new vm.Script(bridgeClient);
 for(const m of bridgeClient.matchAll(/\$\('([^']+)'\)/g))assert.ok(ids.includes(m[1]),'bridge missing DOM id: '+m[1]);
});

test('date evidence overrides ambiguous AM/PM, invalid clocks are rejected, emoji are not words',()=>{
 const data=G.parse([
  '02/03/2026, 10:00 AM - Ben: İstanbul’da buluşalım mı? 😂😂',
  '13/03/2026, 10:00 AM - Ben: 💜 🥹 🔥 🫠 🙂',
  '14/03/2026, 13:02 PM - Ben: bozuk'
 ].join('\n'));
 assert.equal(data.order,'dmy');
 assert.equal(data.bad,1);
 const result=G.summarize([data],2026);
 assert.equal(result.months[2],2);
 assert.equal(result.style.totalWords,3);
 assert.equal(result.style.avgWords,1.5);
 assert.equal(result.emojiTypes,6);
 assert.equal(result.emojiTotal,7);
 assert.equal(result.faces.length,5);
 assert.equal(G.fromDayNum(result.firstDay),'2026-03-02');
 assert.equal(G.fromDayNum(result.lastDay),'2026-03-13');
});

test('exact reply minutes and a continuous session clipped by year and range',()=>{
 const text=[
  '31.12.25 23:51 - A: Son',
  '31.12.25 23:58 - B: Yeni',
  '01.01.26 00:03 - A: Yıl',
  '01.01.26 00:07 - B: Kutlu',
  '01.01.26 00:24 - A: Olsun'
 ].join('\n');
 const chat={...G.parse(text),label:'Gündem'};
 const both=G.summarize([chat],{from:'2025-12-31',to:'2026-01-01'});
 assert.equal(both.style.longestSession.msgs,4);
 assert.equal(both.style.longestSession.minutes,16);
 assert.equal(both.interactions.replyCount,4);
 assert.equal(G.summarize([chat],2025).style.longestSession.minutes,7);
 const jan=G.summarize([chat],2026,'A');
 assert.equal(jan.interactions.replyCount,1);
 assert.equal(jan.interactions.replyMedianMin,17);
 assert.equal(jan.interactions.myStarters,1);
 assert.equal(jan.style.longestSession.minutes,4);
 assert.equal(jan.style.longestSession.msgs,2);
 const slice=G.parse(text,'auto',{from:'2026-01-01'});
 assert.deepEqual(G.summarize([slice],2026,'A').interactions,jan.interactions);
});

test('month comparison keeps different years separate, including missing months',()=>{
 const chat=G.parse([
  '01.01.25 10:00 - A: 1','01.01.25 12:00 - A: 2',
  '01.01.26 10:00 - A: 3','01.01.26 12:00 - A: 4',
  '01.02.26 10:00 - A: 5','01.02.26 12:00 - A: 6','01.02.26 14:00 - B: 7'
 ].join('\n'),'dmy');
 const result=G.summarize([chat],{from:'2025-01-01',to:'2026-02-10'});
 assert.deepEqual(result.busiestMonth,{year:2026,month:1,count:3});
 assert.equal(result.peakMonth,1);
 assert.equal(result.timeline.length,14);
 assert.equal(result.timeline[1].count,0);
 assert.equal(result.timeline.reduce((t,m)=>t+m.count,0),result.total);
 const source=fs.readFileSync('dist/main.js','utf8').split('const examples=')[0];
 const view=vm.runInNewContext(source+'\n;({slides,periodText})',{Goygoy:G});
 assert.match(view.slides(result).find(c=>c.label==='En yoğun ay').html,/Şubat 2026/);
 const before=G.summarize([chat],{from:null,to:'2025-01-02'});
 assert.match(view.periodText(before),/2 Oca 2025/);
});

test('daily best sessions remain available beyond 256 sessions and when filtering by sender',()=>{
 const rows=[];
 for(let d=0;d<300;d++){
   const date=G.fromDayNum(G.toDayNum('2025-01-01')+d);
   rows.push(date+' 09:00 - A: 1',date+' 09:10 - B: 2');
 }
 rows.push('2025-12-31 12:00 - A: 1','2025-12-31 12:02 - C: 2');
 const chat=G.parse(rows.join('\n'));
 assert.equal(G.summarize([chat],2025,'C').style.longestSession.minutes,2);
 assert.equal(G.summarize([chat],{from:'2025-12-31',to:'2025-12-31'}).style.longestSession.msgs,2);
});

test('1-hour starter gap, #1 chat dynamics, peak-day driver and masked avatars',()=>{
 const chat=[
  '05.05.2026 10:00 - Ben: Günaydın',
  '05.05.2026 10:59 - Ece: Günaydın! (59 dk yanıt)',
  '05.05.2026 11:59 - Ben: Yeni konu (tam 60 dk = yeni başlangıç)',
  '05.05.2026 12:04 - Ece: Tamam (5 dk yanıt)',
  '05.05.2026 12:06 - Ben: Süper (2 dk yanıt)'
 ].join('\n');
 const fakeAvatar='data:image/jpeg;base64,/9j/4AAQSkZJRg==';
 const parsed={...G.parse(chat),label:'Ece',avatar:fakeAvatar,isGroup:false};
 const s=G.summarize([parsed],2026,'Ben');
 assert.equal(s.interactions.starterGapMin,60);
 assert.equal(s.interactions.totalStarters,2); // 10:00 (Ben) + 11:59 (Ben after 60m gap)
 assert.equal(s.interactions.myStarters,2);
 assert.equal(s.interactions.replyCount,1); // only 12:06 (2m after 12:04)
 assert.equal(s.interactions.replyMedianMin,2);
 assert.equal(s.topChat.label,'Ece');
 assert.equal(s.topChat.avatar,fakeAvatar);
 assert.equal(s.topChat.replyMedianMin,2);
 assert.equal(s.topChat.myStarterPct,100);
 assert.equal(s.bestChat.label,'Ece');
 assert.equal(s.bestChat.count,3);
 const source=fs.readFileSync('dist/main.js','utf8').split('const examples=')[0];
 const view=vm.runInNewContext(source+'\n;({slides})',{Goygoy:G});
 const unmaskedHtml=view.slides(s,false).map(c=>c.html).join('');
 assert.ok(unmaskedHtml.includes(fakeAvatar));
 const maskedHtml=view.slides(s,true).map(c=>c.html).join('');
 assert.ok(!maskedHtml.includes(fakeAvatar));
 assert.doesNotMatch(maskedHtml,/Ece/);
});
test('story masks all names and retains a selected group filter',()=>{
 const source=fs.readFileSync('dist/main.js','utf8').split('const examples=')[0];
 const view=vm.runInNewContext(source+'\n;({slides,demo})',{Goygoy:G});
 const masked=view.slides({...view.demo,personal:false},true,'group');
 assert.doesNotMatch(masked.map(c=>c.html).join(''),/Ece|Mert|Goygoy Ekibi|Aile Grubu|Selin|Üni Tayfa|>Sen</);
 const podiumCard=masked.find(c=>c.label==='İlk 5 sohbet');
 assert.match(podiumCard.html,/data-podium-filter="group" aria-pressed="true"/);
 assert.doesNotMatch(podiumCard.html,/Sohbet #4/);
 assert.ok(masked.some(c=>c.label==='Kişiler ve gruplar'));
 for(let slot=0;slot<4;slot++){
   assert.equal(view.demo.hours.slice(6*slot,6*slot+6).reduce((a,b)=>a+b),view.demo.heatmap.reduce((sum,row)=>sum+row[slot],0));
 }
});
test('improved Turkish question detection ignores URLs with ? and catches clitics without ?',()=>{
 assert.equal(G.isQuestionText('https://www.youtube.com/watch?v=dQw4w9WgXcQ'),false);
 assert.equal(G.isQuestionText('Şuna bak https://instagram.com/reel/abc/?igsh=12345'),false);
 assert.equal(G.isQuestionText('www.spotify.com/track/1?si=xyz'),false);
 assert.equal(G.isQuestionText('Bu şarkıyı dinledin mi https://open.spotify.com/track/1?si=xyz'),true);
 assert.equal(G.isQuestionText('Akşam geliyor musun'),true);
 assert.equal(G.isQuestionText('Selam nasılsın'),true);
 assert.equal(G.isQuestionText('Saat kaçta buluşuyoruz'),true);
 assert.equal(G.isQuestionText('Olur mu'),true);
 assert.equal(G.isQuestionText('Nerdesin'),true);
 assert.equal(G.isQuestionText('Ne güzel olmuş!'),false);
 assert.equal(G.isQuestionText('Bence harika oldu'),false);
 assert.equal(G.isQuestionText('Tamam görüşürüz'),false);
});
test('media breakdown, monthly leaders, quiet week, group role and summarizeChat duo stats',()=>{
 const dm=[
  '01.01.2026 20:00 - Ben: Selam nasılsın',
  '01.01.2026 20:02 - Ece: İyiyim, şuna bak https://youtu.be/x?t=10',
  '01.01.2026 20:05 - Ben: <GIF>',
  '01.01.2026 20:06 - Ece: <Çıkartma>',
  '02.02.2026 21:00 - Ece: Yarın müsait misin',
  '02.02.2026 21:04 - Ben: <Sesli mesaj>',
  '25.02.2026 21:10 - Ben: <Fotoğraf>'
 ].join('\n');
 const grp=[
  '05.01.2026 19:00 - Ben: Gençler akşam plan var mı',
  '05.01.2026 19:02 - Ali: <Video>',
  '05.01.2026 19:03 - Can: Geliyorum',
  '05.01.2026 19:05 - Ben: Süper 😂',
  '05.01.2026 19:06 - Ben: Yer ayırtalım',
  '05.01.2026 19:07 - Ben: Saat 8 uygun',
  '05.01.2026 19:08 - Ben: Görüşürüz'
 ].join('\n');
 const c1={...G.parse(dm),label:'Ece',isGroup:false};
 const c2={...G.parse(grp),label:'Tayfa',isGroup:true};
 const s=G.summarize([c1,c2],2026,'Ben');
 assert.equal(s.style.questionCount,2); // "Selam nasılsın" + "Gençler akşam plan var mı" (URL ignored!)
 assert.equal(s.style.mediaKinds.gif,1);
 assert.equal(s.style.mediaKinds.audio,1);
 assert.equal(s.style.mediaKinds.image,1);
 assert.ok(s.monthlyLeaders.length>=2);
 assert.equal(s.monthlyLeaders[0].leader.label,'Tayfa'); // 5 msgs in Jan vs Ece 2 msgs
 assert.equal(s.monthlyLeaders[1].leader.label,'Ece'); // 2 msgs in Feb
 assert.ok(s.quietWeek);
 assert.equal(s.quietWeek.count,0);
 assert.ok(s.groupRole);
 assert.equal(s.groupRole.topGroup.label,'Tayfa');
 assert.equal(s.groupRole.starterPct,100);
 const duo=G.summarizeChat(c1,2026,'Ben');
 assert.equal(duo.isDuo,true);
 assert.equal(duo.total,7);
 assert.equal(duo.myMsgs,4);
 assert.equal(duo.otherMsgs,3);
 assert.equal(duo.myReplyMin,4); // 20:05 (3m after 20:02) and 21:04 (4m after 21:00) -> avg(3,4)=3.5->4
 assert.equal(duo.otherReplyMin,2); // 20:02 (2m after 20:00) and 20:06 (1m after 20:05) -> avg(1,2)=1.5->2
 assert.equal(duo.myStarterPct,67); // 01.01 Ben, 02.02 Ece, 25.02 Ben -> 2/3 = 67%
});

test('word ranking handles Turkish casing, multiline, punctuation, media, masks, date and author',()=>{
 const a=G.parse(['01.05.26 10:00 - A: İYİ, iyi! http://site.test/kelime 456','iyi, IŞIK ışık',
   '01.05.26 12:00 - A: <GIF>','01.05.26 13:20 - B: Farklı farklı farklı farklı',
   '02.05.26 01:00 - A: Evet evet evet evet evet'].join('\n'));
 const date={from:'2026-05-01',to:'2026-05-01'};
 const s=G.summarize([a],date,'A');
 assert.deepEqual(s.style.topWords,[['iyi',3],['ışık',2]]);
 assert.deepEqual(G.summarizeChat(a,date,'A').style.topWords[0],['farklı',4]);
 assert.deepEqual(G.summarize([a],2026,'A').style.topWords[0],['evet',5]);
 const source=fs.readFileSync('dist/main.js','utf8').split('const examples=')[0];
 const view=vm.runInNewContext(source+'\n;({slides, duoSlides})',{Goygoy:G});
 const wordCard=masked=>view.slides(s,masked).find(c=>c.color==='word-card');
 assert.match(wordCard(false).html,/iyi/);
 assert.doesNotMatch(JSON.stringify(wordCard(true)),/iyi|ışık/);
 const sparse=G.summarizeChat(G.parse('01.05.26 10:00 - A: <Medya>'),date,'A');
 const story=view.duoSlides(sparse);
 assert.doesNotMatch(story.map(c=>c.html).join(''),/undefined|NaN|>—<|Kim daha hızlı/);
 // Turkish conjunctions / stopwords like "de", "da", "ve", "bir", "bu" are filtered out of topWords without altering totalWords
 const stopChat=G.parse([
   '01.05.26 10:00 - A: de da de da ve bir bu için ama kahve',
   '01.05.26 10:01 - A: de da ve bir bu kahve kanka',
   '01.05.26 10:02 - A: de da kahve'
 ].join('\n'));
 const stopSum=G.summarize([stopChat],2026,'A');
 assert.equal(stopSum.style.totalWords,20);
 assert.deepEqual(stopSum.style.topWords,[['kahve',3],['kanka',1]]);
 // Fallback: a tiny chat containing only stopwords still renders cleanly
 const onlyStops=G.summarize([G.parse('01.05.26 10:00 - A: de da de')],2026,'A');
 assert.deepEqual(onlyStops.style.topWords,[['de',2],['da',1]]);
});

test('signatures require personal usage and a strictly higher rate, not system labels or attachment names',()=>{
 const lines=['bahçe bahçe kahve kahve','bilet 2 lira','bilet https://example.test lira',
  'Merhaba <Bu mesaj düzenlendi>','Merhaba <Bu mesaj düzenlendi>',
  'You deleted this message','You deleted this message',
  'STK-20261214-WA0099.webp (dosya eklendi)','STK-20261214-WA0088.webp (dosya eklendi)'];
 const chat=G.parse([...lines.map(body=>'15.03.26 13:00 - A: '+body),'15.03.26 13:02 - B: kahve kahve kahve kahve'].join('\n'));
 const a=G.summarize([chat],2026,'A');
 assert.deepEqual(a.signature.map(s=>s.word),['bahçe','bilet','lira','merhaba']);
 assert.deepEqual(a.style.phrases.bi.filter(([phrase])=>phrase==='bilet lira'),[]);
 assert.equal(a.style.mediaKinds.sticker,2);
 assert.equal(a.style.wordCloud.some(([word])=>['düzenlendi','message','deleted','stk','webp'].includes(word)),false);
 const equal=G.parse('15.03.26 13:00 - A: ortak ortak\n15.03.26 13:02 - B: ortak ortak ortak');
 assert.equal(G.summarize([equal],2026,'A').signature,null);
 assert.equal(G.summarize([equal],2026,'B').signature,null);
});

test('selected group member is first on signature pages even when less active',()=>{
 const lines=['çanta','sandal','palmiye','kiraz'].map((word,i)=>'15.03.26 13:00 - '+('ABCD'[i])+': '+word+' '+word);
 const chat=G.parse(lines.join('\n'));
 const group=G.summarizeChat(chat,2026,'D');
 const source=fs.readFileSync('dist/main.js','utf8').split('const examples=')[0];
 const view=vm.runInNewContext(source+'\n;({slides,duoSlides})',{Goygoy:G});
 const cards=view.duoSlides(group,false).filter(c=>c.png.signature);
 assert.equal(cards.length,2);
 assert.equal(cards[0].png.signature[0].name,'Sen');
 assert.equal(cards[0].png.signature[0].words[0][0],'kiraz');
 assert.equal(cards.flatMap(c=>c.png.signature).length,4);
 const one=view.slides(G.summarize([chat],2026,'D'),false).find(c=>c.color==='signature');
 assert.equal(one.png.hero,'kiraz');
 assert.doesNotMatch(JSON.stringify(view.duoSlides(group,true)),/çanta|sandal|palmiye|kiraz/);
});

test('awards only count the part of a midnight run inside the date range',()=>{
 const chat=G.parse([
  '01.05.26 23:58 - A: ilk','01.05.26 23:59 - A: ikinci',
  '02.05.26 00:00 - A: üçüncü','02.05.26 00:01 - A: dördüncü',
  '03.05.26 10:00 - B: sonra'
 ].join('\n'));
 for(const [from,to,expected] of [
  ['01','01',[1,0,0,0]],['02','02',[1,0,0,0]],['01','02',[3,1,4,0]],['01','03',[3,1,4,1]]
 ]){
  const range={from:'2026-05-'+from,to:'2026-05-'+to};
  const solo=G.summarize([chat],range,'A').awardMetrics;
  const member=G.summarizeChat(chat,range,'A').members.find(m=>m.name==='A');
  for(const m of [solo,member])assert.deepEqual([m.doubleTexts,m.bursts,m.chaosMsgs,m.ends],expected);
 }
});

test('rich word analysis: phrases, cloud, signature words and award metrics (filters and masks)',()=>{
 const chat=G.parse([
  '01.05.26 10:00 - A: İyi geceler kahve içelim mi',
  '01.05.26 10:00 - A: iyi geceler kahve içelim mi',
  '01.05.26 10:01 - A: iyi geceler kahve içelim mi',
  '01.05.26 10:02 - A: tamam yarın görüşürüz',
  '01.05.26 10:03 - B: tamam yarın görüşürüz',
  '01.05.26 10:04 - B: tamam',
  '01.05.26 11:30 - A: kahve içelim mi',
  '02.05.26 23:30 - A: iyi geceler'
 ].join('\n'));
 const sumA=G.summarize([{...chat,label:'Ece'}],2026,'A');
 assert.deepEqual(sumA.awardMetrics,{doubleTexts:3,bursts:1,chaosMsgs:4,ends:1,endMax:2160,nightMsgs:1});
 assert.deepEqual(G.summarize([chat],2026,'B').awardMetrics,{doubleTexts:1,bursts:0,chaosMsgs:0,ends:1,endMax:86,nightMsgs:0});
 assert.deepEqual(sumA.style.wordCloud.slice(0,4),[['geceler',4],['içelim',4],['iyi',4],['kahve',4]]);
 assert.ok(sumA.style.phrases.bi.some(([p,n])=>p==='kahve içelim'&&n===4));
 assert.ok(sumA.style.phrases.bi.some(([p,n])=>p==='iyi geceler'&&n===4));
 assert.deepEqual(sumA.style.phrases.tri[0],['kahve içelim mi',4]);
 // Date and sender filters keep phrases and cloud scoped to the chosen slice.
 const date={from:'2026-05-01',to:'2026-05-01'};
 const onlyDay=G.summarize([chat],date,'A');
 assert.equal(onlyDay.style.phrases.tri[0][1],4);
 assert.equal(onlyDay.awardMetrics.nightMsgs,0);
 const onlyNight=G.summarize([chat],{from:'2026-05-02',to:'2026-05-02'},'A');
 assert.deepEqual(onlyNight.style.wordCloud,[['geceler',1],['iyi',1]]);
 assert.deepEqual(onlyNight.style.phrases,{bi:[['iyi geceler',1]],tri:[]});
 assert.equal(onlyNight.signature,null);
 // Very long tokens are excluded from the shareable cloud while remaining searchable text words.
 const withLong=G.summarize([G.parse('01.05.26 10:00 - A: '+'a'.repeat(30)+' kahve kahve kahve kahve')],2026,'A');
 assert.ok(withLong.style.wordCloud.every(([w])=>w.length<=20));
 assert.equal(withLong.style.wordCloud[0][0],'kahve');
 const duo=G.summarizeChat({...chat,label:'Ece'},2026,'A');
 assert.equal(duo.members.length,2);
 const [ma,mb]=duo.members;
 assert.equal(ma.name,'A');assert.equal(ma.total,6);assert.equal(ma.share,75);
 assert.deepEqual([ma.doubleTexts,ma.bursts,ma.chaosMsgs,ma.ends,ma.endMax,ma.nightMsgs,ma.nightShare],[3,1,4,1,2160,1,17]);
 assert.deepEqual([mb.doubleTexts,mb.bursts,mb.ends,mb.endMax],[1,0,1,86]);
 assert.deepEqual(ma.signature.map(x=>x.word),['geceler','içelim','iyi','kahve']);
 assert.equal(ma.signature[0].count,4);assert.equal(ma.signature[0].others,0);
 assert.equal(mb.signature[0].word,'tamam');assert.equal(mb.signature[0].count,2);assert.equal(mb.signature[0].others,1);
 assert.ok(duo.style.wordCloud.length>=4);assert.ok(duo.style.phrases.bi.length>=2);
 // New cards render, and masked versions never contain real words or unique signature counts.
 const source=fs.readFileSync('dist/main.js','utf8').split('const examples=')[0];
 const view=vm.runInNewContext(source+'\n;({slides, duoSlides})',{Goygoy:G});
 const cards=view.slides(sumA,false);
 assert.doesNotMatch(cards.map(c=>c.html).join(''),/undefined|NaN/);
 const phrase=cards.find(c=>c.color==='phrases');
 const cloud=cards.find(c=>c.color==='cloud');
 const sig=cards.find(c=>c.color==='signature');
 assert.match(phrase.html,/kahve içelim mi/);
 assert.match(cloud.html,/geceler/);
 assert.match(sig.html,/geceler/);
 const masked=view.slides(sumA,true);
 const hidden=JSON.stringify(masked.filter(c=>['phrases','cloud','signature'].includes(c.color)).map(c=>[c.html,c.png]));
 assert.doesNotMatch(hidden,/kahve|geceler|içelim|iyi|tamam/);
 const duoCards=view.duoSlides(duo,false);
 assert.ok(duoCards.some(c=>c.label==='En sık kullanılan ifadeler'));
 assert.ok(duoCards.some(c=>c.label==='Kelime bulutu'));
 assert.ok(duoCards.some(c=>c.label==='İmza kelimeleriniz'));
 // Masked duo cards stay free of participant names and words.
 const duoMasked=JSON.stringify(view.duoSlides(duo,true).map(c=>[c.html,c.png]));
 assert.doesNotMatch(duoMasked,/kahve|geceler|içelim|tamam/);
 assert.doesNotMatch(duoMasked,/"name":"[AB]"/);
});

test('archive search: Turkish folding, whole words, quoted phrases, prefixes and row extraction',()=>{
 assert.equal(G.foldSearch('İSTANBUL IŞIK CAFÉ'),'istanbul isik cafe');
 assert.equal(G.foldSearch('Ğüneş çiçeği'),'gunes cicegi');
 assert.deepEqual(G.searchTokens('İyi geceler, "kahve" içelim!'),['iyi','geceler','kahve','icelim']);
 const match=(text,q)=>G.matchSearchTokens(G.searchTokens(text),G.parseSearchQuery(q));
 assert.ok(match('İyi geceler kahve içelim', '"İyi GECELER" kahve*'));
 assert.ok(!match('Geceler iyi kahve','"iyi geceler"'));
 assert.ok(match('Kahveler hazır','kahve*'));
 assert.ok(!match('Kahveler hazır','kahve'));
 assert.ok(!match('release notları','lease'));
 assert.ok(match('lease bitti','lease'));
 assert.ok(match('CAFÉ açık mı','cafe'));
 assert.ok(match('sıkıldım','SIKILDIM'));
 assert.ok(!match('tamam','   '));
 assert.equal(G.parseSearchQuery('').valid,false);
 assert.equal(G.parseSearchQuery('""').terms.length,0);
 assert.equal(G.parseSearchQuery('"boş"').terms.length,1);
 assert.equal(G.parseSearchQuery('“akıllı tırnak”').terms[0].phrase,true);
 const rows=G.extractRows('01.05.26 10:00 - A: ilk\nikinci satır\n31.02.26 10:00 - A: bozuk\n01.05.26 10:05 - B: x').rows;
 assert.equal(rows.length,2);
 assert.equal(rows[0].s,'A');assert.equal(rows[0].b,'ilk\nikinci satır');
 assert.equal(rows[1].s,'B');assert.equal(rows[1].d,rows[0].d);
 // Auto date order detection mirrors the stats parser.
 const mdy=G.extractRows('05/13/2026, 9:01 PM - A: hello');
 assert.equal(mdy.order,'mdy');
 assert.equal(G.fromDayNum(mdy.rows[0].d),'2026-05-13');
 const ambiguous=G.extractRows('05/01/2026, 09:01 - A: hello');
 assert.equal(ambiguous.order,'dmy');assert.equal(ambiguous.ambiguous,true);
 assert.equal(typeof G.rowsFromEntry,'function');
});

test('self and duo award cards work from real parser metrics, including group MVP and Hayalet',()=>{
 const pad=n=>String(n).padStart(2,'0');
 const lines=[];
 for(let i=0;i<5;i++)lines.push(`01.05.26 22:${pad(i)} - A: kahve içelim mi 😂🎉`);
 lines.push('01.05.26 23:30 - B: tamam yarın görüşürüz');
 for(let i=0;i<5;i++)lines.push(`02.05.26 23:${pad(30+i)} - A: iyi geceler kahve içelim mi 😂🎉`);
 lines.push('03.05.26 01:00 - B: iyi geceler');
 for(let k=0;k<8;k++){
  const h=8+k*2;
  lines.push(`04.05.26 ${pad(h)}:00 - A: <GIF>`);
  lines.push(`04.05.26 ${pad(h+1)}:30 - B: tamam`);
 }
 const rich=G.parse(lines.join('\n'));
 const sumA=G.summarize([{...rich,label:'Ece'}],2026,'A');
 assert.equal(sumA.total,18);
 assert.equal(sumA.awardMetrics.doubleTexts,8);
 assert.equal(sumA.awardMetrics.bursts,2);
 assert.equal(sumA.awardMetrics.chaosMsgs,10);
 assert.ok(sumA.awardMetrics.ends>=10);
 assert.equal(sumA.emojiTotal,20);assert.equal(sumA.emojiTypes,2);
 assert.equal(sumA.style.mediaKinds.gif,8);
 const source=fs.readFileSync('dist/main.js','utf8').split('const examples=')[0];
 const view=vm.runInNewContext(source+'\n;({slides, duoSlides, selfAwards, memberAwards})',{Goygoy:G});
 const awards=view.selfAwards(sumA);
 const awardTitles=['Çift Mesaj CEO’su','Kaos Bakanı','Emoji Ekonomisti','Meme Lord','Gece Kuşu','Sohbet Katili'];
 assert.deepEqual(Array.from(awards,a=>a.title),awardTitles);
 const cards=view.slides(sumA,false);
 const card=cards.find(c=>c.color==='awards');
 assert.ok(card);for(const title of awardTitles)assert.match(card.html,new RegExp(title));
 assert.doesNotMatch(cards.map(c=>c.html).join(''),/undefined|NaN/);
 const maskedCard=view.slides(sumA,true).find(c=>c.color==='awards');
 assert.ok(maskedCard);assert.doesNotMatch(maskedCard.html,/kahve|geceler|iyi|tamam/);
 assert.ok(view.slides(sumA,true).some(c=>c.color==='cloud'));
 const duo=G.summarizeChat({...rich,label:'Ece'},2026,'A');
 assert.deepEqual(duo.members.map(m=>[m.name,m.total]),[['A',18],['B',10]]);
 const duoAwards=view.memberAwards(duo);
 assert.equal(duoAwards.length,6);
 assert.ok(!duoAwards.some(a=>a.id==='mvp'||a.id==='ghost'));
 assert.ok(duoAwards.every(a=>a.winner==='A'));
 const duoCards=view.duoSlides(duo,false);
 const duoAwardCard=duoCards.find(c=>c.label==='İkili ödüller');
 assert.ok(duoAwardCard);assert.match(duoAwardCard.html,/Sen/);
 assert.doesNotMatch(duoCards.map(c=>c.html).join(''),/undefined|NaN/);
 const duoMasked=JSON.stringify(view.duoSlides(duo,true).map(c=>[c.html,c.png]));
 assert.doesNotMatch(duoMasked,/"winner":"A"|"winner":"B"|kahve|geceler/);
 const group=G.parse([...lines,'05.05.26 10:00 - C: selam','05.05.26 10:01 - C: selam','05.05.26 10:02 - C: selam','05.05.26 10:03 - C: selam'].join('\n'));
 const groupDuo=G.summarizeChat({...group,label:'Ekip',isGroup:true},2026,'A');
 const groupAwards=view.memberAwards(groupDuo);
 assert.deepEqual(Array.from(groupAwards,a=>a.id),['mvp','double-ceo','chaos','emoji','meme','night','killer','ghost']);
 assert.equal(groupAwards.find(a=>a.id==='mvp').winner,'A');
 assert.equal(groupAwards.find(a=>a.id==='ghost').winner,'C');
 const groupCards=view.duoSlides(groupDuo,false);
 const groupAwardCard=groupCards.find(c=>c.label==='Grup ödülleri');
 assert.ok(groupAwardCard);assert.match(groupAwardCard.html,/MVP/);assert.match(groupAwardCard.html,/Hayalet/);
 const groupMasked=JSON.stringify(view.duoSlides(groupDuo,true).map(c=>[c.html,c.png]));
 assert.doesNotMatch(groupMasked,/"winner":"[ABC]"|"name":"[ABC]"|kahve|geceler/);
 assert.match(groupMasked,/Katılımcı #3/);
});

test('uppercase Turkish questions and explicit text metadata stay consistent',()=>{
 const lines=['15.03.26 13:00 - A: TAMAM Mİ','15.03.26 13:01 - B: NASILSIN','15.03.26 13:02 - A: SEN MİSİN','15.03.26 13:03 - B: MÜSAİT MİSİN','15.03.26 13:04 - A: tamam mı'];
 const sum=G.summarize([G.parse(lines.join('\n'))],2026,null);
 assert.equal(sum.style.questionCount,5);
 assert.equal(sum.style.questionPct,100);
 // Explicit media:null records (Node bridge / Android lines) are plain text even
 // when the body only says "GIF" or "video".
 const chat=G.parseMessages([
  {line:'[2026-02-14, 14:00:00] A: GIF',media:null},
  {line:'[2026-02-14, 14:01:00] A: video',media:null},
  {line:'[2026-02-14, 14:02:00] A: fotoğraf',media:null},
  {line:'[2026-02-14, 14:03:00] A: merhaba',media:null}
 ]);
 const clean=G.summarize([chat],2026,null);
 assert.deepEqual(clean.style.mediaKinds,{gif:0,sticker:0,audio:0,image:0,video:0,other:0});
 assert.equal(clean.style.textMsgs,4);
 assert.ok(clean.style.topWords.some(([word])=>word==='gıf'));
 // Without bridge metadata TXT placeholders keep working.
 assert.equal(G.parse('14.02.26 14:00 - A: <Medya dahil edilmedi>').total,1);
});
