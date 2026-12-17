'use strict';
const $ = id=>document.getElementById(id);
const fmt=Goygoy.format, months='Ocak Şubat Mart Nisan Mayıs Haziran Temmuz Ağustos Eylül Ekim Kasım Aralık'.split(' ');
const dayShort='Pzt Sal Çar Per Cum Cmt Paz'.split(' ');
const dayFull='Pazartesi Salı Çarşamba Perşembe Cuma Cumartesi Pazar'.split(' ');
const slotLabel=['Gece','Sabah','Öğle','Akşam'];
const slotPhrase=['gecesi','sabahı','öğlesi','akşamı'];
const decFmt=new Intl.NumberFormat('tr-TR',{maximumFractionDigits:1});
const shortDate=d=>new Date(d*86400000).toLocaleDateString('tr-TR',{day:'numeric',month:'short',timeZone:'UTC'});
const fullDate=d=>new Date(d*86400000).toLocaleDateString('tr-TR',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
function isCustomPeriod(a){
 if(!a.customRange)return false;
 if(a.fromDay==null)return a.toDay!=null;
 const fromDt=new Date(a.fromDay*86400000), toDt=a.toDay!==null&&a.toDay!==undefined?new Date(a.toDay*86400000):null;
 const now=new Date(), todayDay=Math.floor(Date.UTC(now.getFullYear(),now.getMonth(),now.getDate())/86400000);
 if(toDt&&fromDt.getUTCFullYear()===toDt.getUTCFullYear()&&fromDt.getUTCMonth()===0&&fromDt.getUTCDate()===1){
   if((toDt.getUTCMonth()===11&&toDt.getUTCDate()===31)||(fromDt.getUTCFullYear()===now.getFullYear()&&a.toDay===todayDay))return false;
 }
 return true;
}
function periodText(a){
 if(!isCustomPeriod(a))return String(a.year);
 if(a.fromDay===a.toDay)return fullDate(a.fromDay);
 if(a.fromDay!==null&&a.toDay!==null){
   const fy=new Date(a.fromDay*86400000).getUTCFullYear(), ty=new Date(a.toDay*86400000).getUTCFullYear();
   return fy===ty?shortDate(a.fromDay)+' – '+fullDate(a.toDay):fullDate(a.fromDay)+' – '+fullDate(a.toDay);
 }
 return a.fromDay!==null?fullDate(a.fromDay)+' itibarıyla':fullDate(a.toDay)+' dahil';
}
const icon=(name,c='i')=>'<svg class="'+c+'" aria-hidden="true"><use href="#'+name+'"/></svg>';
const esc=s=>String(s).replace(/[&<>"']/g,v=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[v]));
const pad=h=>String(h).padStart(2,'0')+':00';
const pct=(n,total)=>total?Math.round(n*100/total):0;
const activeAverage=a=>decFmt.format(a.total/Math.max(1,a.days));
const monthName=m=>months[m.month]+' '+m.year;
function chatSplit(a){
 const groupMsgs=a.podium.reduce((sum,c)=>sum+(c.isGroup?c.count:0),0);
 return {groupMsgs,directMsgs:a.total-groupMsgs,groupPct:pct(groupMsgs,a.total)};
}
const demo={
 firstDay:Date.UTC(2026,0,1)/86400000,lastDay:Date.UTC(2026,11,14)/86400000,
 emojiTypes:186,emojiTotal:5410,year:2026,personal:true,who:'Sen',chatCount:34,total:24836,days:319,streak:67,end:Date.UTC(2026,6,21)/86400000,
 top:[['Ece',5820],['Goygoy Ekibi',4110],['Mert',3290],['Aile Grubu',2640],['Selin',2180]],
 podium:[
  {label:'Ece',count:5820,isGroup:false,avatar:null},
  {label:'Goygoy Ekibi',count:4110,isGroup:true,avatar:null},
  {label:'Mert',count:3290,isGroup:false,avatar:null},
  {label:'Aile Grubu',count:2640,isGroup:true,avatar:null},
  {label:'Selin',count:2180,isGroup:false,avatar:null},
  {label:'Üni Tayfa',count:1620,isGroup:true,avatar:null}
 ],
 topChat:{
  label:'Ece',isGroup:false,avatar:null,count:5820,sharePct:23,peopleCount:2,
  peakHour:22,peakHourCount:920,totalStarters:164,myStarters:105,myStarterPct:64,
  topStarter:{name:'Sen',count:105,pct:64},replyMedianMin:3,replyCount:3120,
  avgWords:8.6,mediaPct:16,questionPct:19
 },
 bestChat:{label:'Ece',isGroup:false,avatar:null,count:218},
 quietWeek:{startDay:Date.UTC(2026,5,14)/86400000,endDay:Date.UTC(2026,5,20)/86400000,count:42,avgWeek:500,ratioPct:8},
 groupRole:{
  chatCount:3,total:8370,allTotal:34875,shareOfAllPct:34,participationPct:24,
  starterPct:31,mediaPct:22,questionPct:14,replyMedianMin:5,replyCount:2940,
  topGroup:{label:'Goygoy Ekibi',count:4110,avatar:null}
 },
 faces:[['😂',1349],['💜',750],['🥹',621],['🔥',481],['🫠',272]],
 hours:[1424,900,450,170,50,60,85,200,400,748,780,825,1221,1114,959,1400,1134,1288,1550,1856,2144,2510,2990,578],
 months:[1448,1766,2136,1536,2000,2572,2276,3410,2266,2142,2032,1252],
 weekdays:[3120,2980,3240,3310,3890,4620,3676],
 heatmap:[
  [340,420,960,1400],
  [290,410,920,1360],
  [310,450,980,1500],
  [360,440,1010,1500],
  [480,460,1050,1900],
  [790,520,1110,2200],
  [484,338,1086,1768]
 ],
 peakDay:5,peakCell:{day:5,slot:3,count:2200},
 peakHour:22,peakMonth:7,best:[Date.UTC(2026,7,17)/86400000,510],
 interactions:{
  starterGapMin:60,totalStarters:412,myStarters:239,myStarterPct:58,
  topStarter:{name:'Sen',count:239,pct:58,avatar:null},
  replyMedianMin:4,replyCount:9840
 },
 style:{
  totalWords:166600,textMsgs:21359,avgWords:7.8,avgChars:44,mediaCount:3477,mediaPct:14,
  mediaKinds:{gif:312,sticker:685,audio:590,image:1340,video:410,other:140},
  topWords:[['tamam',982],['hadi',815],['aynen',567],['yarın',456],['olur',369]],
  topGifs:[{kind:'gif',count:43,example:true}],topStickers:[],
  questionCount:2350,questionPct:11,
  curiousChat:{label:'Ece',rate:19,count:910},
  longestSession:{minutes:142,msgs:318,day:Date.UTC(2026,7,17)/86400000,chat:'Ece'},
  wordCloud:[['tamam',982],['hadi',815],['aynen',567],['yarın',456],['olur',369],['geliyorum',284],['nerede',251],['kahve',226],['tamamdır',214],['buluşalım',188],['bugün',171],['saat',160],['kaçta',147],['geldim',136],['hazır',118],['bakalım',109],['hallederiz',101],['müsait',96],['konuşuruz',88],['görüşürüz',82],['kahvaltı',74],['akşam',68],['gelir',61],['haber',54]],
  phrases:{
   bi:[['tamam mı',42],['ne zaman',38],['iyi geceler',31],['kahve içelim',24],['gelir misin',19],['hadi görüşürüz',14]],
   tri:[['kahve içelim mi',12],['bugün müsait misin',9],['saat kaçta buluşalım',6],['tamam tamam anladım',4],['hadi iyi geceler',3],['yarın görüşürüz mü',2]]
  }
 },
 awardMetrics:{doubleTexts:1840,bursts:96,chaosMsgs:3120,ends:312,endMax:840,nightMsgs:6622},
 signature:[
  {word:'hallederiz',count:148,others:5,score:2.9},
  {word:'aynen',count:567,others:84,score:1.9},
  {word:'buluşalım',count:96,others:11,score:2.4},
  {word:'kahve',count:226,others:38,score:1.6},
  {word:'tamamdır',count:118,others:19,score:1.8}
 ],
 demo:true
};
demo.timeline=demo.months.map((count,month)=>({year:demo.year,month,count}));
demo.busiestMonth=demo.timeline[demo.peakMonth];
{
 const leaders=['Goygoy Ekibi','Goygoy Ekibi','Ece','Ece','Ece','Ece','Ece','Ece','Mert','Mert','Aile Grubu','Ece'];
 demo.monthlyLeaders=demo.timeline.map((m,i)=>({
  ...m,
  leader:{label:leaders[i],count:Math.round(m.count*0.36),isGroup:leaders[i].includes('Ekibi')||leaders[i].includes('Grubu'),avatar:null}
 }));
}
function demoDuo(label){
 const row=demo.podium.find(c=>c.label===label)||demo.podium[0];
 const mine=row.count, other=Math.round(mine*(row.isGroup?2.4:0.92)), total=mine+other;
 const seed=row.label.codePointAt(0)%4;
 const myReply=[3,5,2,6][seed], otherReply=[5,4,6,8][seed];
 const myStartPct=row.isGroup?31:[64,46,57,52][seed];
 const totalStarters=Math.max(24,Math.round(total/65));
 const myStarters=Math.round(totalStarters*myStartPct/100);
 const peakH=[22,21,23,19][seed];
 const hours=demo.hours.map((v,h)=>Math.max(2,Math.round(v*(total/demo.total)*(h===peakH?1.6:0.9))));
 const wordCloud=[['hadi',201],['nerede',168],['çay',98],['kahve',74],['olur',68],['geliyorum',64],['tamam',60],['yarın',56],['saat',51],['kaçta',47],['buluşalım',43],['görüşürüz',39],['akşam',35],['geldim',32],['hazır',29],['bugün',26],['bekliyorum',23],['haber',21],['gelir',19],['müsait',17],['konuşuruz',15],['tamamdır',13],['kahvaltı',11],['görüşelim',9]];
 const phrases={bi:[['ne zaman',18],['kahve içelim',14],['gelir misin',11],['iyi geceler',9],['hadi görüşürüz',7],['sen de gel',5]],tri:[['kahve içelim mi',7],['bugün müsait misin',5],['saat kaçta buluşalım',4],['hadi iyi geceler',3],['yarın görüşürüz mü',2],['sen de gel mi',1]]};
 const odd=seed%2===1;
 const profiles={
  me:{dt:0.17,bursts:0.014,chaos:0.13,emoji:0.58,memes:0.08,ends:odd?0.006:0.022,night:odd?0.2:0.34},
  a:{dt:0.21,bursts:0.009,chaos:0.06,emoji:0.34,memes:0.12,ends:odd?0.024:0.006,night:odd?0.31:0.12},
  b:{dt:0.07,bursts:0.016,chaos:0.14,emoji:0.27,memes:0.09,ends:0.006,night:0.08},
  c:{dt:0.04,bursts:0.005,chaos:0.03,emoji:0.21,memes:0.04,ends:0.003,night:0.05}
 };
 const makeMember=(name,t,role,sigWords)=>{
  const pr=profiles[role];
  const nightMsgs=Math.round(t*pr.night);
  const emojiTotal=Math.round(t*pr.emoji);
  const bursts=role==='c'?0:Math.max(1,Math.round(t*pr.bursts)+(role==='b'?2:0));
  const offset=seed+role.charCodeAt(0);
  return {name,total:t,share:Math.round(t*100/total),starters:Math.round(totalStarters*t/total),replyMin:[2,4,6,9][offset%4],replyCount:Math.round(t*0.44),
   doubleTexts:Math.round(t*pr.dt),bursts,chaosMsgs:Math.round(t*pr.chaos),ends:Math.round(t*pr.ends),endMax:[720,540,360,240][offset%4],
   nightMsgs,nightShare:Math.round(nightMsgs*100/t),emojiTotal,emojiTypes:Math.max(6,Math.round(emojiTotal*0.035)+seed),memes:Math.round(t*pr.memes),
   avgWords:[8.4,6.6,7.2,5.4][offset%4],
   signature:sigWords.map(([word,ratio],i)=>({word,count:Math.max(3,Math.round(t*ratio)),others:[12,28,6,40][(i+seed)%4],score:1.5+i*0.01}))};
 };
 let members;
 if(row.isGroup){
  const t1=Math.round(other*0.39),t2=Math.round(other*0.34),t3=other-t1-t2;
  members=[
   makeMember('Sen',mine,'me',[['aynen',0.09],['hallederiz',0.03],['kahve',0.04]]),
   makeMember('Ece',t1,'a',[['geldim',0.07],['buluşalım',0.05],['saat',0.04]]),
   makeMember('Mert',t2,'b',[['nerede',0.08],['geliyorum',0.06],['kaçta',0.05]]),
   makeMember('Selin',t3,'c',[['tamamdır',0.07],['yarın',0.05],['müsait',0.04]])
  ];
 }else{
  members=[
   makeMember('Sen',mine,'me',[['hallederiz',0.03],['aynen',0.09],['buluşalım',0.02]]),
   makeMember(row.label,other,'a',[['kahve',0.04],['nerede',0.03],['geliyorum',0.03]])
  ];
 }
 return {
  isDuo:true,demo:true,label:row.label,avatar:row.avatar||null,isGroup:row.isGroup,
  year:demo.year,fromDay:null,toDay:null,customRange:false,personal:true,who:'Sen',
  total,days:Math.min(310,Math.max(48,Math.round(mine/24))),hours,peakHour:peakH,
  best:[Date.UTC(2026,7,17)/86400000,Math.round(mine*0.045)],
  faces:[['😂',Math.round(mine*0.08)],['🔥',Math.round(mine*0.05)],['💜',Math.round(mine*0.04)],['🥹',Math.round(mine*0.03)],['👍',Math.round(mine*0.02)]],
  myMsgs:mine,otherMsgs:other,myPct:Math.round(mine*100/total),
  totalStarters,myStarters,myStarterPct:myStartPct,otherStarters:totalStarters-myStarters,
  topStarter:{name:myStartPct>=50?'Sen':row.label,count:Math.max(myStarters,totalStarters-myStarters),pct:Math.max(myStartPct,100-myStartPct)},
  myReplyMin:myReply,myReplyCount:Math.round(mine*0.45),
  otherReplyMin:otherReply,otherReplyCount:Math.round(other*0.42),
  allReplyMin:Math.round((myReply+otherReply)/2),allReplyCount:Math.round(total*0.43),
  longestSession:{minutes:[142,88,116,64][seed],msgs:[318,205,244,128][seed],day:Date.UTC(2026,7,17)/86400000},
  members,
  style:{avgWords:[8.6,6.1,7.2,9.4][seed],mediaCount:Math.round(total*0.14),mediaPct:14,mediaKinds:{gif:Math.round(total*0.02),sticker:Math.round(total*0.03),audio:Math.round(total*0.02),image:Math.round(total*0.05),video:Math.round(total*0.02),other:0},questionCount:Math.round(total*0.13),questionPct:13,topWords:[['hadi',201],['nerede',168],['çay',98],['kahve',74],['olur',68]],topGifs:[{kind:'gif',count:15,example:true}],topStickers:[],wordCloud,phrases}
 };
}
const coverSrc='art/mascot.webp';
const motif='<div class="deco"></div>';
const sparkle=icon('star','shine')+icon('star','shine b');
const barChart=(values,first,last)=>{
 const max=Math.max(1,...values);
 return '<div class="bars" aria-hidden="true">'+values.map((v,i)=>'<div class="bar '+(v===max?'peak':'')+'" style="--i:'+i+';--h:'+(100*v/max)+'%;opacity:'+(v?1:0)+'"></div>').join('')+'</div><div class="axis"><span>'+first+'</span><span>'+last+'</span></div>';
};
function persona(h){return h<5?'Gece kuşu':h<10?'Erkenci kuş':h<13?'Kahve molası':h<18?'Gündüzcü':h<22?'Akşam yıldızı':'Gece kuşu'}
function formatDuration(min){
 if(min===null||min===undefined)return '—';
 if(min===0)return '< 1 dk';
 if(min<60)return min+' dk';
 const h=Math.floor(min/60), m=min%60;
 return m?h+' sa '+m+' dk':h+' sa';
}
function speedLabel(min){
 if(min<=2)return 'Işık hızında yanıt';
 if(min<=10)return 'Anında dönüş';
 if(min<=25)return 'Rahat tempo';
 if(min<=45)return 'Sakin cevaplayıcı';
 return 'Kendi zamanında';
}
function styleTitle(st){
 if(st.avgWords>=12)return 'Roman yazarı';
 if(st.mediaPct>=30)return 'Görsel anlatıcı';
 if(st.questionPct>=20)return 'Meraklı kâşif';
 if(st.longestSession&&st.longestSession.minutes>=90)return 'Maraton sohbetçi';
 if(st.avgWords>0&&st.avgWords<=3.5)return 'Kısa ve net';
 return 'Dengeli sohbetçi';
}
function groupRoleInfo(gr,me){
 if(me&&gr.participationPct!==null&&gr.participationPct<=8){
   return {title:'Sessiz Gözlemci',note:'Grupları yakından takip edip yalnızca gerektiğinde yazıyorsun.'};
 }
 if(me&&gr.starterPct!==null&&gr.starterPct>=28){
   return {title:'Grup Ateşleyicisi',note:'Sessizleşen grupları yeniden canlandıran kıvılcım sensin.'};
 }
 if(gr.mediaPct>=25){
   return {title:'Medya ve Meme Tedarikçisi',note:'Grupların görsel, GIF ve sesli mesaj akışı senden soruluyor.'};
 }
 if(gr.questionPct>=18){
   return {title:'Soru Makinesi',note:'Planı soran, organizasyonu başlatan meraklı güç sensin.'};
 }
 if(gr.replyMedianMin!==null&&gr.replyMedianMin<=4){
   return {title:'Anında Reaksiyoncu',note:'Gruba bir şey düştüğü an ilk tepki genelde senden geliyor.'};
 }
 return {title:'Grup Dengesi',note:'Ne fazla sessiz ne fazla gürültülü — grupların istikrarlı sesi.'};
}
function avatarBadge(item,masked,cls=''){
 const isGroup=Boolean(item&&item.isGroup);
 if(!masked&&item&&item.avatar&&String(item.avatar).startsWith('data:image/')){
   return '<span class="card-av '+cls+'"><img src="'+esc(item.avatar)+'" alt="" width="96" height="96"></span>';
 }
 if(masked)return '<span class="card-av fallback '+cls+'" aria-hidden="true">'+(isGroup?icon('people',''):'#')+'</span>';
 const key=item?.jid?' data-avatar="'+esc(item.jid)+'"':'';
 if(isGroup)return '<span class="card-av fallback '+cls+'" aria-hidden="true"'+key+'>'+icon('people','')+'</span>';
 const label=String(item?.label||item?.name||'?');
 const ini=label.match(/(?:^|\s)(\p{L})/gu);
 const txt=ini?ini.slice(0,2).join('').replace(/\s/g,'').toLocaleUpperCase('tr'):'#';
 return '<span class="card-av fallback '+cls+'" aria-hidden="true"'+key+'>'+esc(txt)+'</span>';
}
function emojiRemark(face,me){
 if(/[😂🤣😭]/.test(face))return me?'Kahkahan hiç eksik olmamış.':'Bu yıl bolca gülünmüş.';
 if(/[❤️💜💙💚💛🧡🩷🖤🤍🥰😍🥹💖]/.test(face))return me?'Duygularını hiç saklamamışsın.':'Samimi tepkiler öne çıkmış.';
 if(/[🔥⚡🚀💥]/.test(face))return me?'Sohbetlerin enerjisi hep yüksek kalmış.':'Tempo hiç düşmemiş.';
 if(/[👍👌🙌👏✅]/.test(face))return me?'Kısa, net ve hızlı onaylar yılı.':'Net yanıtlar dönemi.';
 if(/[🫠💀😅😬🙃]/.test(face))return me?'İnce mizah ve anlık tepkiler ön planda.':'Esprili tepkiler yılı.';
 return me?'Mesajlarına imzanı atan favori tepkin.':'Döneme damga vuran favori tepki.';
}
function archetypeOf(a){
 const me=a.personal, ix=a.interactions||{}, st=a.style||{};
 const {groupPct}=a.podium&&a.podium.length?chatSplit(a):{groupPct:0};
 const ph=a.peakHour, rm=ix.replyMedianMin, sp=ix.myStarterPct;
 let title='Dengeli Akışçı', vibe='balanced', vibeName='Sakin Akış', tagline=me?'Ne aceleci ne uzak; her sohbetin kendi ritmindesin.':'Dengeli ve akıcı bir iletişim ritmi.';
 if(ph>=22||ph<5){
   title=rm!==null&&rm<=5?'Gece Vardiyası Kaptanı':'Gece Kuşu';
   vibe='night';vibeName='Gece Lo-Fi';
   tagline=me?'Gün biterken sohbetlerin hızlanıyor; gece ritmi sende.':'En canlı anlar gece saatlerinde yaşanıyor.';
 } else if(rm!==null&&rm<=2&&ix.replyCount>=15){
   title='Işık Hızı Yanıtçısı';
   vibe='fast';vibeName='Hızlı Synth';
   tagline=me?'Mesaj düşer düşmez oradasın; bekletmeyi sevmiyorsun.':'Karşılıklı yanıtlar neredeyse anında geliyor.';
 } else if(me&&sp!==null&&sp>=60&&ix.totalStarters>=8){
   title='İlk Adımın Ustası';
   vibe='morning';vibeName='Parlak Ritim';
   tagline='1 saatlik sessizliği bozan ve muhabbeti açan hep sensin.';
 } else if(groupPct>=55&&a.chatCount>=2){
   title='Grubun Kalbi';
   vibe='social';vibeName='Grup Groove';
   tagline=me?'Tek bir kişiye değil, bütün kalabalığa aynı anda yetişiyorsun.':'Sohbetin ağırlığı grup enerjisinde toplanmış.';
 } else if(st.longestSession&&st.longestSession.minutes>=60){
   title='Maraton Sohbetçi';
   vibe='social';vibeName='Akışkan Beat';
   tagline=me?'Bir başladın mı durmuyorsun; sohbet saatlere yayılıyor.':'Uzun ve kesintisiz yazışmalar öne çıkıyor.';
 } else if(st.mediaPct>=28){
   title='Görsel Hikâyeci';
   vibe='social';vibeName='Renkli Synth';
   tagline=me?'Uzun uzun yazmak yerine tek kareyle anlatmayı seviyorsun.':'Metinden çok medya ve görseller konuşmuş.';
 } else if(groupPct<=20&&st.avgWords>=8&&a.chatCount>=2){
   title='Bire Bir Derinlikçi';
   vibe='balanced';vibeName='Yumuşak Akor';
   tagline=me?'Kalabalık yerine tek sohbet, kısa cümle yerine gerçek muhabbet.':'Uzun ve derin bire bir sohbetler ağırlıkta.';
 } else if(ph>=6&&ph<11){
   title='Sabah Enerjisi';
   vibe='morning';vibeName='Sabah Marimba';
   tagline=me?'Güne herkesten önce WhatsApp’ta başlıyorsun.':'Sabah saatleri günün en hareketli dilimi.';
 } else if(st.avgWords>0&&st.avgWords<=3.8){
   title='Kısa ve Net';
   vibe='fast';vibeName='Tempolu Beat';
   tagline=me?'Az kelime, yüksek tempo — gereksiz uzatma yok.':'Kısa ve doğrudan mesajlar öne çıkıyor.';
 }
 const traits=[pad(ph)+' zirvesi'];
 if(rm!==null)traits.push(formatDuration(rm)+' medyan yanıt');
 else traits.push(activeAverage(a)+' mesaj/gün');
 if(me&&sp!==null)traits.push('%'+sp+' ilk yazan');
 else if(st.avgWords)traits.push(decFmt.format(st.avgWords)+' ort. kelime');
 else traits.push(fmt(a.chatCount)+' sohbet');
 return {title,tagline,traits,vibe,vibeName};
}
function podiumRowsHtml(list,filter,masked){
 const indexed=(list||[]).map((c,idx)=>({c,idx}));
 const items=indexed.filter(({c})=>filter==='all'||(filter==='group'?c.isGroup:!c.isGroup)).slice(0,5);
 if(!items.length)return '<div class="podium-empty">Bu kategoride sohbet yok.</div>';
 const max=items[0].c.count||1;
 return items.map(({c,idx},i)=>{
   const name=masked?'Sohbet #'+(i+1):esc(c.label);
   const tag=!masked&&c.isGroup?'<span class="ptag">Grup</span>':'';
   const barPct=Math.max(12,Math.round((c.count/max)*100));
   const hasPhoto=!masked&&c.avatar&&String(c.avatar).startsWith('data:image/');
   const badge=hasPhoto
     ? '<span class="prank photo"><img src="'+esc(c.avatar)+'" alt="" width="40" height="40"><i>'+(i+1)+'</i></span>'
     : '<span class="prank"'+(!masked&&c.jid?' data-avatar="'+esc(c.jid)+'"':'')+'>'+(i+1)+'</span>';
   return '<button type="button" class="podium-row'+(i===0?' top1':'')+'" data-duo-idx="'+idx+'" title="İkili özeti aç">'+badge+'<div class="pmain"><div class="pname"><span dir="auto">'+name+'</span>'+tag+'</div><div class="ptrack"><i style="width:'+barPct+'%"></i></div></div><b class="pcount">'+fmt(c.count)+'</b></button>';
 }).join('');
}
function heatmapHtml(grid,peakCell){
 let max=0;
 for(let d=0;d<7;d++)for(let s=0;s<4;s++)if(grid[d][s]>max)max=grid[d][s];
 max=max||1;
 let html='<div class="hm-head"><span></span>'+dayShort.map(d=>'<span>'+d+'</span>').join('')+'</div>';
 for(let s=0;s<4;s++){
   html+='<div class="hm-row"><span class="hm-slot">'+slotLabel[s]+'</span>';
   for(let d=0;d<7;d++){
     const v=grid[d][s];
     const lvl=v===0?0:Math.min(4,Math.ceil((v/max)*4));
     const isPeak=peakCell&&peakCell.day===d&&peakCell.slot===s&&v>0;
     html+='<span class="hm-cell l'+lvl+(isPeak?' peak':'')+'" style="--i:'+(s*7+d)+'" title="'+dayFull[d]+' '+slotPhrase[s]+': '+fmt(v)+'"></span>';
   }
   html+='</div>';
 }
 // The visual grid is purely presentational; expose the same numbers as a
 // screen-reader table so the data is not limited to mouse hover tooltips.
 let sr='<table class="sr-only"><caption>Gün ve zaman dilimine göre mesaj sayıları</caption><thead><tr><th>Zaman</th>'+dayFull.map(d=>'<th>'+esc(d)+'</th>').join('')+'</tr></thead><tbody>';
 for(let s=0;s<4;s++){
   sr+='<tr><th>'+esc(slotLabel[s])+'</th>';
   for(let d=0;d<7;d++)sr+='<td>'+esc(fmt(grid[d][s]))+' mesaj</td>';
   sr+='</tr>';
 }
 sr+='</tbody></table>';
 return '<div class="heatmap" aria-hidden="true">'+html+'</div>'+sr;
}
// Small, self-contained illustrations also work in the offline build.
function chatArt(cls=''){
 return '<div class="chat-art '+cls+'" aria-hidden="true"><span><i></i><i></i><i></i></span><b>'+icon('bubble','')+'</b></div>';
}
function wordCard(make,st,masked,personal){
 const words=st?.topWords;
 if(!words?.length)return;
 const [winner,count]=words[0];
 const tied=words[1]?.[1]===count;
 const caption=personal?'En çok yazdığın kelime':'En sık geçen kelime';
 const text=masked?'••••':winner;
 const line=masked?'Kelimeleri görmek için göz simgesine dokun.':tied?'İlk sırayı paylaşan kelimelerden biri.':personal?'Sohbetlerinde '+fmt(count)+' kez yazdın.':'Bu kelime '+fmt(count)+' kez geçti.';
 const rest=words.slice(1,5).map(([w,n])=>'<span><bdi>'+esc(masked?'•••':w)+'</bdi><small>'+fmt(n)+'×</small></span>').join('');
 const size=Math.min(20,Math.max(5,125/Array.from(text).length));
 make('En sık kullanılan kelime','word-card',
  '<div class="lead">'+caption+'</div><div class="word-bubble"><bdi style="font-size:'+size+'cqw">'+esc(text)+'</bdi><span>'+fmt(count)+'×</span></div>'+
  '<div class="sub">'+line+'</div>',
  motif+sparkle+'<div class="word-list">'+(rest||icon('bubble','solo-word'))+'</div>',
  {eyebrow:caption,hero:text,follow:fmt(count)+' kez',list:words.slice(1).map(([w,n])=>[masked?'•••':w,fmt(n)+'×'])});
}
function mediaCard(make,st,masked){
 if(!st)return;
 const mk=st.mediaKinds||{};
 const types=[['GIF',mk.gif],['Çıkartma',mk.sticker],['Sesli mesaj',mk.audio],['Fotoğraf',mk.image],['Video',mk.video],['Diğer',mk.other]]
   .filter(([,n])=>n>0).sort((a,b)=>b[1]-a[1]);
 const choices=[st.topGifs?.[0],st.topStickers?.[0]].filter(Boolean);
 if(!types.length&&!choices.length)return;
 const hero=choices[0];
 const title=hero?(hero.kind==='gif'?'Favori GIF':'Favori çıkartma'):'Medya albümü';
 const note=hero?fmt(hero.count)+' kez paylaşıldı':fmt(st.mediaCount)+' medya mesajı';
 const chips=types.slice(0,4).map(([k,n])=>'<div><b>'+fmt(n)+'</b><small>'+k+'</small></div>').join('');
 const toggles=choices.length===2&&!masked?'<div class="reaction-tabs">'+choices.map((g,i)=>'<button type="button" data-reaction="'+i+'" aria-pressed="'+!i+'">'+(g.kind==='gif'?'GIF':'Çıkartma')+'</button>').join('')+'</div>':'';
 const illustration='<div class="reaction-art" aria-hidden="true"><span>'+icon('bubble','')+'</span>'+icon('star','flash')+'<i></i></div>';
 const demoArt='<div class="reaction-demo" aria-hidden="true"><div>'+icon('bubble','')+icon('star','')+icon('star','')+'</div></div>';
 const thumbnail=!masked&&hero?.thumb?.startsWith('data:image/')?'<img class="reaction-thumb" alt="En sık paylaşılan medya" width="300" height="220" src="'+esc(hero.thumb)+'">':'';
 const fallback=masked&&hero?'Medya gizlendi':hero?'Yükleniyor…':types[0]?.[0]==='Diğer'?'Medya':types[0]?.[0];
 make('Medya ve GIF’ler','media-card',
   '<div class="title">'+title+'</div><div class="sub">'+note+'</div>',
   motif+'<div class="reaction-wrap"><div class="reaction-stage">'+illustration+'<small class="reaction-label">'+fallback+'</small>'+
   (!masked&&hero?.example?demoArt:thumbnail)+'</div>'+toggles+'</div><div class="media-chips">'+chips+'</div>',
   {eyebrow:title,hero:note,stats:types.slice(0,4).map(([k,n])=>[fmt(n),k])});
}
function duoMetrics(d){
 const rows=[[fmt(d.days),'aktif gün'],[pad(d.peakHour),'zirve saati']];
 if(d.personal&&d.myReplyMin!=null)rows.push([formatDuration(d.myReplyMin),'senin yanıtın']);
 if(d.personal&&d.otherReplyMin!=null)rows.push([formatDuration(d.otherReplyMin),d.isGroup?'grup yanıtı':'karşı yanıt']);
 if(!d.personal&&d.allReplyMin!=null)rows.push([formatDuration(d.allReplyMin),'medyan yanıt']);
 if(d.personal&&d.myStarterPct!=null&&d.otherMsgs>0)rows.push(['%'+d.myStarterPct,'ilk yazan sen']);
 if(d.faces[0])rows.push([d.faces[0][0],'ortak emoji']);
 if(d.longestSession)rows.push([formatDuration(d.longestSession.minutes),'en uzun oturum']);
 rows.push([fmt(d.best[1]),'en yoğun gün'],[fmt(d.totalStarters),'başlangıç'],[fmt(d.style.mediaCount),'medya'],[decFmt.format(d.style.avgWords),'ort. kelime']);
 return rows.slice(0,6);
}

// ---- Awards, signature words, phrases and word cloud ----
const AWARDS={
 'mvp':{title:'MVP',icon:'🏆'},
 'double-ceo':{title:'Çift Mesaj CEO’su',icon:'👑'},
 'chaos':{title:'Kaos Bakanı',icon:'🌀'},
 'emoji':{title:'Emoji Ekonomisti',icon:'📊'},
 'meme':{title:'Meme Lord',icon:'🖼️'},
 'night':{title:'Gece Kuşu',icon:'🦉'},
 'killer':{title:'Sohbet Katili',icon:'🤫'},
 'ghost':{title:'Hayalet',icon:'👻'}
};
const AWARD_ORDER=['mvp','double-ceo','chaos','emoji','meme','night','killer','ghost'];
const MASK_CLOUD=[['••••••',10],['•••••',9],['••••',8],['•••',7],['•••••',7],['••••',6],['•••',5],['••••',5],['•••',4],['••',4],['•••',3],['••',3]];
const wordCloudCollator=new Intl.Collator('tr');
function award(id,note,detail){const a=AWARDS[id];return {id,title:a.title,icon:a.icon,note,detail:detail||note};}
function selfAwards(a){
 const total=a.total||0,m=a.awardMetrics||{},st=a.style||{};
 if(total<5)return [];
 const list=[];
 const dt=m.doubleTexts||0;
 if(dt>=5&&dt/total>=0.05)list.push(award('double-ceo',fmt(dt)+' çift mesaj'));
 const bursts=m.bursts||0,chaos=m.chaosMsgs||0;
 if(bursts>=2&&chaos>=10&&chaos/total>=0.08)list.push(award('chaos',fmt(bursts)+' hızlı seri',fmt(bursts)+' hızlı seri · '+fmt(chaos)+' mesaj'));
 const emojiTotal=a.emojiTotal||0,textMsgs=st.textMsgs||0;
 if(emojiTotal>=10&&textMsgs>0&&emojiTotal/textMsgs>=0.2&&(a.emojiTypes||0)>=2)list.push(award('emoji',fmt(emojiTotal)+' emoji · '+fmt(a.emojiTypes)+' çeşit'));
 const mk=st.mediaKinds||{},memes=(mk.gif||0)+(mk.sticker||0);
 if(memes>=8&&memes/total>=0.02)list.push(award('meme',fmt(memes)+' GIF & çıkartma'));
 const night=m.nightMsgs||0;
 if(night>=5&&night/total>=0.2)list.push(award('night','%'+pct(night,total)+' gece mesajı'));
 const ends=m.ends||0;
 if(ends>=5)list.push(award('killer',fmt(ends)+' uzun sessizlik','En uzunu '+formatDuration(m.endMax||0)));
 return list;
}
function memberAwards(d){
 const members=(d.members||[]).filter(m=>m&&m.total>0);
 if(members.length<2)return [];
 const total=d.total||0;
 const isGroup=Boolean(d.isGroup)&&members.length>=3;
 const choose=score=>{let best=null,bv=0;for(const m of members){const v=score(m);if(v>bv){best=m;bv=v;}}return best?{m:best,v:bv}:null;};
 const hits={};
 if(isGroup&&total>=8&&members[0].total>=3)hits.mvp={m:members[0],v:members[0].total};
 const dbl=choose(m=>(m.doubleTexts||0)>=3?m.doubleTexts:0);if(dbl)hits['double-ceo']=dbl;
 const chaos=choose(m=>((m.bursts||0)>=1&&(m.chaosMsgs||0)>=4)?m.chaosMsgs:0);if(chaos)hits.chaos=chaos;
 const emoji=choose(m=>(m.emojiTotal||0)>=5?m.emojiTotal/m.total:0);if(emoji)hits.emoji=emoji;
 const meme=choose(m=>(m.memes||0)>=1?m.memes:0);if(meme)hits.meme=meme;
 const night=choose(m=>(m.total>=5&&(m.nightMsgs||0)>=3)?m.nightMsgs/m.total:0);if(night&&pct(night.m.nightMsgs,night.m.total)>=20)hits.night=night;
 const killer=choose(m=>(m.ends||0)>=2?m.ends:0);if(killer)hits.killer=killer;
 if(isGroup&&total>=12){
   let ghost=null;for(const m of members)if(!ghost||m.total<ghost.total)ghost=m;
   if(ghost&&ghost.total<members[0].total)hits.ghost={m:ghost,v:ghost.total};
 }
 const list=[];
 for(const id of AWARD_ORDER){
   const hit=hits[id];if(!hit)continue;
   const m=hit.m;let note='',detail='';
   if(id==='mvp'||id==='ghost'){note=fmt(m.total)+' mesaj · %'+pct(m.total,total)+' pay';}
   else if(id==='double-ceo'){note=fmt(m.doubleTexts||0)+' çift mesaj';}
   else if(id==='chaos'){note=fmt(m.bursts||0)+' hızlı seri';detail=fmt(m.bursts||0)+' hızlı seri · '+fmt(m.chaosMsgs||0)+' mesaj';}
   else if(id==='emoji'){note=fmt(m.emojiTotal||0)+' emoji · '+fmt(m.emojiTypes||0)+' çeşit';}
   else if(id==='meme'){note=fmt(m.memes||0)+' GIF & çıkartma';}
   else if(id==='night'){note='%'+pct(m.nightMsgs||0,m.total)+' gece mesajı';}
   else if(id==='killer'){note=fmt(m.ends||0)+' uzun sessizlik';detail='En uzunu '+formatDuration(m.endMax||0);}
   const item=award(id,note,detail);item.winner=m.name;item.value=hit.v;list.push(item);
 }
 return list;
}
function memberLabel(name,d,masked,members){
 if(d.personal&&d.who&&name===d.who)return 'Sen';
 if(!masked)return name;
 if(!d.isGroup&&d.who)return 'Karşı taraf';
 const list=members||d.members||[];
 const i=list.findIndex(m=>m.name===name);
 return i>=0?'Katılımcı #'+(i+1):'Katılımcı';
}
function topPhrases(st,limit=5){
 const ph=st?.phrases||{};
 const items=[...(ph.bi||[]).map(([text,count])=>({text,count,kind:'bi'})),...(ph.tri||[]).map(([text,count])=>({text,count,kind:'tri'}))];
 items.sort((a,b)=>b.count-a.count||wordCloudCollator.compare(a.text,b.text)||(a.kind===b.kind?0:a.kind==='bi'?-1:1));
 return items.slice(0,limit);
}
function cloudWordsHtml(st,masked,limit=24,report=false){
 const src=masked?MASK_CLOUD:(st?.wordCloud||[]).slice(0,limit);
 if(!src.length)return '';
 const max=src[0]?.[1]||1;
 return '<div class="cloud-words'+(report?' report':'')+'">'+src.map(([w,n],i)=>{
   const r=max?Math.pow(n/max,0.72):0;
   const chars=Math.max(4,Array.from(w).length);
   const size=report?(0.86+r*0.95).toFixed(2)+'rem':masked?Math.min(7.2+r*5.1,64/chars).toFixed(2)+'cqw':Math.min(4.8+r*4.7,66/chars).toFixed(2)+'cqw';
   return '<bdi class="cw cw-t'+(i%4)+(i===0?' top':'')+'" style="--s:'+size+';--i:'+i+'">'+esc(w)+'</bdi>';
 }).join('')+'</div>';
}
function phraseKindLabel(kind){return kind==='tri'?'3 kelimelik':'2 kelimelik';}
function phraseCard(make,st,masked,personal){
 const all=topPhrases(st,5);
 if(all.length<2)return;
 const caption=personal?'En sık kullandığın ifadeler':'En sık kullanılan ifadeler';
 const top=all[0],rest=all.slice(1);
 const hide=s=>s.split(' ').map(()=>'••••').join(' ');
 const topTxt=masked?'•••• ••••':top.text;
 const line=masked?'Kelimeleri görmek için göz simgesine dokun.':personal?'En sık kurduğun '+phraseKindLabel(top.kind)+' ifade.':phraseKindLabel(top.kind)+' ifade '+fmt(top.count)+' kez tekrar etmiş.';
 const size=Math.min(12.5,Math.max(5.2,88/Array.from(topTxt).length));
 make('En sık kullanılan ifadeler','phrases',
   '<div class="lead">'+caption+'</div>'+
   '<div class="phrase-hero"><span class="quote-mark" aria-hidden="true">“</span><bdi style="font-size:'+size+'cqw">'+esc(topTxt)+'</bdi><span class="phrase-count">'+fmt(top.count)+'×</span><small>'+phraseKindLabel(top.kind)+' ifade</small></div>'+
   '<div class="sub">'+line+'</div>',
   motif+sparkle+'<div class="phrase-list">'+rest.map((it,i)=>{
     const txt=masked?hide(it.text):it.text;
     return '<div class="phrase-row"><span class="phrase-rank">'+(i+2)+'</span><div><bdi>'+esc(txt)+'</bdi><small>'+phraseKindLabel(it.kind)+'</small></div><em>'+fmt(it.count)+'×</em></div>';
   }).join('')+'</div>',
   {eyebrow:caption,hero:topTxt,follow:fmt(top.count)+' kez',sub:line,
    list:rest.map(it=>[masked?hide(it.text):it.text,fmt(it.count)+'×'])});
}
function cloudCard(make,st,masked,personal){
 const words=st?.wordCloud||[];
 if(words.length<4)return;
 const caption=personal?'Kelime bulutun':'Kelime bulutu';
 const sub=masked?'Kelimeleri görmek için göz simgesine dokun.':personal?'En sık yazdığın kelimeler; ne kadar büyükse o kadar sık.':'En sık geçen kelimeler; ne kadar büyükse o kadar sık.';
 make('Kelime bulutu','cloud',
   '<div class="lead">'+caption+'</div><div class="sub cloud-sub">'+sub+'</div>',
   motif+sparkle+'<div class="cloud-panel">'+cloudWordsHtml(st,masked,24)+'</div>',
   {eyebrow:caption,sub,cloud:masked?MASK_CLOUD:words.slice(0,24)});
}
function selfSignatureCard(make,a,masked,me){
 const sig=a.signature||[];
 if(!sig.length)return;
 const caption=me?'İmza kelimelerin':'İmza kelimeler';
 const top=sig[0],rest=sig.slice(1);
 const topWord=masked?'••••':top.word;
 const line=masked?'Kelimeleri görmek için göz simgesine dokun.':me?'Senin daha sık kullandığın kelimeler.':'Bu kişiye özel kelimeler.';
 const size=Math.min(13,Math.max(6,96/Array.from(topWord).length));
 const otherNote=s=>masked?'Sana özel':(s.others>0?'Diğerleri '+fmt(s.others)+'×':'Sadece sende');
 make(me?'İmza kelimelerin':'İmza kelimeler','signature',
   '<div class="lead">'+caption+'</div>'+
   '<div class="sig-hero"><bdi style="font-size:'+size+'cqw">'+esc(topWord)+'</bdi><span>'+fmt(top.count)+'×</span></div>'+
   '<div class="sub">'+line+'</div>',
   motif+sparkle+'<div class="sig-list">'+rest.map((s,i)=>'<div class="sig-row"><span class="sig-rank">'+(i+2)+'</span><div><bdi>'+esc(masked?'••••':s.word)+'</bdi><small>'+otherNote(s)+'</small></div><em>'+fmt(s.count)+'×</em></div>').join('')+'</div>',
   {eyebrow:caption,hero:topWord,follow:fmt(top.count)+' kez',sub:line,
    list:rest.map(s=>[masked?'••••':s.word,fmt(s.count)+'×'])});
}
function duoSignatureCard(make,d,masked){
 const eligible=(d.members||[]).filter(m=>m.signature?.length);
 const mine=eligible.findIndex(m=>d.personal&&m.name===d.who);
 if(mine>0)eligible.unshift(eligible.splice(mine,1)[0]);
 const pages=Math.ceil(eligible.length/3);
 for(let page=0;page<pages;page++){
   const members=eligible.slice(page*3,page*3+3);
   const caption='İmza kelimeleriniz'+(pages>1?' · '+(page+1)+'/'+pages:'');
   signaturePage(make,d,masked,members,caption);
 }
}
function signaturePage(make,d,masked,members,caption){
 const line='Her kişinin kendine özgü kelimeleri.';
 const rows=members.map(m=>{
   const who=memberLabel(m.name,d,masked,d.members);
   const words=(m.signature||[]).slice(0,3);
   return '<div class="sig-person"><div class="sig-who"><b dir="auto">'+esc(who)+'</b><small>'+fmt(m.total)+' mesaj</small></div><div class="sig-chips">'+words.map(w=>'<span><bdi>'+esc(masked?'••••':w.word)+'</bdi><small>'+fmt(w.count)+'×</small></span>').join('')+'</div></div>';
 }).join('');
 make(caption,'signature signature-duo',
   '<div class="lead">'+caption+'</div><div class="sub">'+line+'</div>',
   motif+sparkle+'<div class="sig-people">'+rows+'</div>',
   {eyebrow:caption,sub:line,
    signature:members.map(m=>({name:memberLabel(m.name,d,masked,d.members),words:(m.signature||[]).slice(0,3).map(w=>[masked?'••••':w.word,fmt(w.count)+'×'])})),
   });
}
function selfAwardsCard(make,a,masked,me){
 const list=selfAwards(a);
 if(list.length<2)return;
 const caption=me?'Ödül dolabın':'Sohbet ödülleri';
 const sub=me?'Bu yıl kazandığın unvanlar':'Bu sohbetin öne çıkan unvanları';
 const rows=list.map(aw=>'<div class="award-row"><span class="award-ico" aria-hidden="true">'+aw.icon+'</span><div class="award-txt"><b>'+esc(aw.title)+'</b><small>'+esc(aw.note)+'</small></div><span class="award-mark" aria-hidden="true">'+icon('star','')+'</span></div>').join('');
 make(caption,'awards',
   '<div class="lead">'+caption+'</div><div class="sub">'+sub+'</div>',
   motif+sparkle+'<div class="award-list">'+rows+'</div>',
   {eyebrow:caption,sub,awards:list.map(aw=>({icon:aw.icon,title:aw.title,note:aw.note})),awardsSelf:true});
}
function memberAwardsCard(make,d,masked){
 const list=memberAwards(d);
 if(list.length<2)return;
 const group=Boolean(d.isGroup)&&(d.members||[]).filter(m=>m&&m.total>0).length>=3;
 const title=group?'Grup ödülleri':'İkili ödüller';
 const sub=group?'Grubun yıldızları':'İkinizin kazandığı unvanlar';
 const withName=list.map(aw=>({...aw,who:memberLabel(aw.winner,d,masked,d.members)}));
 const rows=withName.map(aw=>'<div class="award-row"><span class="award-ico" aria-hidden="true">'+aw.icon+'</span><div class="award-txt"><b>'+esc(aw.title)+'</b><small>'+esc(aw.note)+'</small></div><span class="award-who" dir="auto">'+esc(aw.who)+'</span></div>').join('');
 make(title,group?'awards awards-group':'awards awards-duo',
   '<div class="lead">'+title+'</div><div class="sub">'+sub+'</div>',
   motif+sparkle+'<div class="award-list">'+rows+'</div>',
   {eyebrow:title,sub,awards:withName.map(aw=>({icon:aw.icon,title:aw.title,note:aw.note,winner:aw.who})),awardsSelf:false});
}

function slides(a,masked=false,filter='all'){
 const result=[];
 const me=a.personal, custom=isCustomPeriod(a), badge=periodText(a);
 const top=a.top[0], b=a.best, ph=a.peakHour, pm=a.busiestMonth;
 const topName=masked?'Sohbet #1':top[0];
 const tc=a.topChat||{label:top[0],count:top[1],sharePct:pct(top[1],a.total),isGroup:false,avatar:null};
 const arch=archetypeOf(a);
 const lead=s=>'<div class="lead">'+s+'</div>', title=s=>'<div class="title">'+s+'</div>';
 const big=s=>'<div class="big" style="font-size:'+Math.min(24,143/String(s).length)+'cqw">'+s+'</div>';
 const sub=s=>'<div class="sub">'+s+'</div>';
 const row=(value,label)=>'<div><b>'+value+'</b><small>'+label+'</small></div>';
 function make(label,color,copy,extra,png){
    const brand='<div class="brandline"><span class="mini">'+icon('bubble','')+'goygoy</span><span class="yearmark">'+(a.demo?'Örnek · ':'')+esc(badge)+'</span></div>';
    const html='<div class="card enter '+color+'">'+brand+'<div class="cardcopy">'+copy+'</div>'+extra+'</div>';
    result.push({label,color,html,png:{label,color,badge:(a.demo?'Örnek · ':'')+badge,...(png||{})}});
 }
 const intro=custom?'Bu aralıkta tam':a.demo||a.year===new Date().getFullYear()?'Bu yıl tam':'O yıl tam';
 const novels=a.style&&a.style.totalWords>=15000?' · ~'+decFmt.format(a.style.totalWords/60000)+' roman':'';
 const coverNote='Aktif gün ort. '+activeAverage(a)+' mesaj'+novels;
 make('Mesaj sayısı','cover',lead(intro)+big(fmt(a.total))+'<div class="follow">mesaj '+(me?'gönderdin.':'yazıldı.')+'</div><div class="cover-pill">'+coverNote+'</div>',
     '<div class="ray"></div><img class="mascot" src="'+coverSrc+'" draggable="false" alt="">'+sparkle,
     {eyebrow:intro,hero:fmt(a.total),follow:'mesaj '+(me?'gönderdin.':'yazıldı.'),sub:coverNote});

 const topShare=pct(top[1],a.total);
 const topCommentary=a.chatCount===1
   ? (me?'Bu sohbete '+fmt(top[1])+' mesaj gönderdin.':'Burada toplam '+fmt(top[1])+' mesaj yazıldı.')
   : topShare>=35
     ? (me?'Mesajlarının %'+topShare+'’i burada — yılın açık ara başrolü.':'Mesajların %'+topShare+'’i tek başına burada geçmiş.')
     : (me?'Buraya '+fmt(top[1])+' mesaj gönderdin · toplamdaki payı %'+topShare+'.':'Burada '+fmt(top[1])+' mesaj yazıldı · payı %'+topShare+'.');
 const hasTopPp=!masked&&tc.avatar&&String(tc.avatar).startsWith('data:image/');
 const topVisual=hasTopPp||(!masked&&tc.jid)
   ? '<div class="top-pp-wrap">'+avatarBadge(tc,false,'hero-av')+'<span class="top-pp-ring" aria-hidden="true"></span></div>'
   : '<div class="heartpair">'+icon('bubble','')+icon('bubble','')+'</div>';
 make('En hareketli sohbet','rose',lead(a.chatCount===1?(custom?'Dönemin sohbeti':'Yılın sohbeti'):me?'En çok yazdığın sohbet':'En hareketli sohbet')+
    '<div class="title who" style="font-size:'+Math.max(6,Math.min(17,144/[...topName].length))+'cqw" dir="auto">'+esc(topName)+'</div>'+
    sub(topCommentary),
    motif+topVisual+sparkle,
    {eyebrow:me?'En çok yazdığın sohbet':'En hareketli sohbet',hero:topName,sub:topCommentary,stats:[[fmt(top[1]),'mesaj'],['%'+topShare,'pay']]});

 if(a.topChat&&(a.topChat.replyCount>0||a.topChat.totalStarters>0||a.topChat.peopleCount>=2)){
   const d=a.topChat;
   const dName=masked?'Sohbet #1':d.label;
   const speedCmp=d.replyMedianMin!==null&&a.interactions&&a.interactions.replyMedianMin!==null
     ? (d.replyMedianMin<a.interactions.replyMedianMin?'Genel hızından daha hızlı':d.replyMedianMin>a.interactions.replyMedianMin?'Burada biraz daha sakin':'Genel temponla aynı')
     : 'Bu sohbetteki medyan yanıt';
   const starterTile=me&&d.myStarterPct!==null
     ? '<div class="duo-tile"><b>%'+d.myStarterPct+'</b><small>İlk mesaj senden</small><span>'+(d.myStarterPct>=55?'Sessizliği genelde sen bozmuşsun':'İlk adımı genelde karşı taraf atmış')+'</span></div>'
     : d.topStarter
       ? '<div class="duo-tile"><b>%'+d.topStarter.pct+'</b><small>En sık başlatan</small><span dir="auto">'+(masked?'Katılımcı #1':esc(d.topStarter.name))+'</span></div>'
       : '<div class="duo-tile"><b>'+decFmt.format(d.avgWords)+'</b><small>Ort. kelime</small><span>Bu sohbetteki uzunluk</span></div>';
   const replyTile=d.replyMedianMin!==null
     ? '<div class="duo-tile"><b>'+esc(formatDuration(d.replyMedianMin))+'</b><small>Yanıt hızın</small><span>'+speedCmp+'</span></div>'
     : '<div class="duo-tile"><b>%'+d.mediaPct+'</b><small>Medya oranı</small><span>Bu sohbetteki paylaşımlar</span></div>';
   make('1 numaralı sohbetin','duo',
     '<div class="duo-head">'+avatarBadge(d,masked,'duo-av')+'<div class="duo-meta"><small>1 numaralı sohbetle ritmin</small><b dir="auto">'+esc(dName)+'</b></div></div>'+
     sub(d.isGroup?'Bu gruptaki en canlı anlar '+pad(d.peakHour)+' civarında yaşanmış.':'En çok '+pad(d.peakHour)+' – '+pad((d.peakHour+1)%24)+' arasında buluşmuşsunuz.'),
     motif+'<div class="duo-grid">'+replyTile+starterTile+
       '<div class="duo-tile wide"><b>'+pad(d.peakHour)+'</b><div><small>Ortak zirve saatiniz</small><span>Bu saatte '+fmt(d.peakHourCount)+' mesaj · Toplam %'+d.sharePct+' pay</span></div></div>'+
     '</div>',
     {eyebrow:'1 numaralı sohbetle ritmin',hero:dName,stats:[
       [d.replyMedianMin!==null?formatDuration(d.replyMedianMin):'%'+d.mediaPct,d.replyMedianMin!==null?'yanıt hızın':'medya'],
       [me&&d.myStarterPct!==null?'%'+d.myStarterPct:pad(d.peakHour),me&&d.myStarterPct!==null?'ilk mesaj senden':'zirve saati'],
       [pad(d.peakHour),'ortak zirve saati'],[fmt(d.count),'mesaj']
     ]});
 }

 const podiumList=a.podium&&a.podium.length?a.podium:a.top.map(([l,c])=>({label:l,count:c,isGroup:false,avatar:null}));
 if(podiumList.length>=2){
   const hasGroup=podiumList.some(c=>c.isGroup), hasDm=podiumList.some(c=>!c.isGroup);
   const filters=hasGroup&&hasDm?[['all','Tümü'],['dm','Kişiler'],['group','Gruplar']]:[];
   const filterBtns=filters.map(([key,label])=>'<button type="button" data-podium-filter="'+key+'" aria-pressed="'+(key===filter)+'">'+label+'</button>').join('');
   const filteredPodium=podiumList.filter(c=>filter==='all'||(filter==='group'?c.isGroup:!c.isGroup)).slice(0,5);
   make('İlk 5 sohbet','indigo',
     lead(podiumList.length<5?'Sohbet sıralaması':me?'En çok yazdığın 5 sohbet':'En hareketli 5 sohbet')+
     '<div class="podium-bar">'+filterBtns+'</div><div class="podium-hint">İkili özet için bir sohbete tıkla</div>',
     motif+'<div class="podium-list">'+podiumRowsHtml(podiumList,filter,masked)+'</div>',
     {eyebrow:me?'Yılın ilk 5 sohbeti':'En hareketli ilk 5',list:filteredPodium.map((c,i)=>[masked?'Sohbet #'+(i+1):c.label,fmt(c.count)])});
   if(hasGroup && hasDm){
     const {groupMsgs,directMsgs,groupPct}=chatSplit(a);
   const splitNote=groupPct>=60?'Sohbetlerin çoğu gruplarda geçmiş.':groupPct<=25?'Bire bir sohbetler öne çıkıyor.':'Grup mesajlarıyla bire bir sohbetler dengede.';
     make('Kişiler ve gruplar','split',
       lead('Grup sohbetlerinin payı')+big('%'+groupPct)+
       sub(splitNote+'<br>'+fmt(groupMsgs)+' grup · '+fmt(directMsgs)+' bire bir'),
       motif+'<div class="donut" style="--share:'+groupPct+'%">'+icon('bubble','')+'</div>'+
       '<div class="legend"><span>Gruplar</span><span>Kişiler</span></div>',
       {eyebrow:'Grup sohbetlerinin payı',hero:'%'+groupPct,sub:splitNote,stats:[[fmt(groupMsgs),'grup mesajı'],[fmt(directMsgs),'bire bir mesaj']]});
   }
 }

 const hourNote=a.days===1?fullDate(b[0]):ph>=22||ph<5?'Gece sessizliğinde ekran hep açık.':ph<12?'Güne hızlı bir mesaj trafiğiyle başlıyorsun.':ph<18?'Gün ortası ritmin hiç düşmemiş.':'Akşam saatleri senin ana sahnen.';
 make('En yoğun saat','blue',title(me?persona(ph):'Sohbetin ritmi')+big(pad(ph))+sub(hourNote+'<br>'+pad(ph)+' – '+pad((ph+1)%24)+' arası '+fmt(a.hours[ph])+' mesaj'),motif+barChart(a.hours,'00.00','23.59'),
   {eyebrow:me?persona(ph):'Sohbetin ritmi',hero:pad(ph),sub:hourNote,bars:a.hours,axis:['00:00','23:59']});

 if(a.days>1&&a.heatmap&&a.weekdays){
   const pc=a.peakCell||{day:a.peakDay||0,slot:3,count:0};
   const pd=a.peakDay||0;
   const weekendAvg=(a.weekdays[5]+a.weekdays[6])/2, weekdayAvg=(a.weekdays[0]+a.weekdays[1]+a.weekdays[2]+a.weekdays[3]+a.weekdays[4])/5;
   const wkLine=weekdayAvg>0&&weekendAvg>weekdayAvg*1.12
     ? 'Hafta sonları hafta içine göre %'+Math.round(((weekendAvg/weekdayAvg)-1)*100)+' daha hareketli.'
     : 'En yoğun gün '+dayFull[pd].toLocaleLowerCase('tr')+' ('+fmt(a.weekdays[pd])+' mesaj).';
   make('Haftanın ritmi','mint',
     lead(me?'En yoğun zamanın':'En yoğun zaman')+
     '<div class="title hm-title">'+dayFull[pc.day]+' '+slotPhrase[pc.slot]+'</div>'+
     sub('Bu dilimde '+fmt(pc.count)+' mesaj.<br>'+wkLine),
     motif+heatmapHtml(a.heatmap,pc),
     {eyebrow:me?'En yoğun zamanın':'En yoğun zaman',hero:dayFull[pc.day]+' '+slotPhrase[pc.slot],sub:wkLine,heatmap:a.heatmap,peakCell:pc});
 }

 // Month-by-month evolution card ("Ay ay 1 numaran")
 const mLeaders=(a.monthlyLeaders||[]).filter(m=>m.leader);
 if(mLeaders.length>=2 && a.chatCount>=2){
   const slice=mLeaders.length>12?mLeaders.slice(-12):mLeaders;
   const multiYr=slice[0].year!==slice.at(-1).year;
   const winStats=new Map();
   for(const m of slice){
     const cur=winStats.get(m.leader.label)||{label:m.leader.label,wins:0,sum:0};
     cur.wins++;cur.sum+=m.leader.count;
     winStats.set(m.leader.label,cur);
   }
   const rankedLeaders=[...winStats.values()].sort((x,y)=>y.wins-x.wins||y.sum-x.sum);
   const aliasMap=new Map(), toneOf=new Map();
   rankedLeaders.forEach((l,idx)=>{
     aliasMap.set(l.label,'Sohbet #'+(idx+1));
     toneOf.set(l.label,Math.min(idx,4));
   });
   const maskName=lbl=>masked?aliasMap.get(lbl):lbl;
   const compactNum=n=>n>=10000?Math.round(n/1000)+'B':n>=1000?decFmt.format(Math.floor(n/100)/10)+'B':fmt(n);
   const dom=rankedLeaders[0], domName=maskName(dom.label);
   const evoSub=rankedLeaders.length===1
     ? esc(domName)+' '+fmt(slice.length)+' ay boyunca zirvedeydi.'
     : esc(domName)+' '+dom.wins+' ay zirvedeydi · '+rankedLeaders.length+' farklı lider';
   const evoSubPlain=rankedLeaders.length===1
     ? domName+' '+fmt(slice.length)+' ay boyunca zirvedeydi.'
     : domName+' '+dom.wins+' ay zirvedeydi · '+rankedLeaders.length+' farklı lider';
   const maxM=Math.max(1,...slice.map(m=>m.leader.count));
   const isTwoCol=slice.length>6;
   const evoHtml=slice.map((m,idx)=>{
     const nm=maskName(m.leader.label);
     const tone=toneOf.get(m.leader.label);
     const mLbl=months[m.month].slice(0,3)+(multiYr?' '+String(m.year).slice(-2):'');
     const barPct=Math.max(12,Math.round(m.leader.count*100/maxM));
     const countTxt=isTwoCol?compactNum(m.leader.count):fmt(m.leader.count);
     const isDom=tone===0&&rankedLeaders.length>1;
     return '<div class="evo-cell t'+tone+(isDom?' is-dom':'')+'" style="--i:'+idx+';--w:'+barPct+'%">'+
       '<span class="evo-m">'+mLbl+'</span>'+
       '<i class="evo-dot" aria-hidden="true"></i>'+
       '<b dir="auto" title="'+esc(nm)+'">'+esc(nm)+'</b>'+
       '<small>'+countTxt+'</small></div>';
   }).join('');
   const legendHtml=rankedLeaders.length>=2
     ? '<div class="evo-legend">'+rankedLeaders.slice(0,3).map((l,idx)=>{
         const nm=maskName(l.label);
         return '<span class="t'+Math.min(idx,4)+'"><i class="evo-dot" aria-hidden="true"></i><bdi title="'+esc(nm)+'">'+esc(nm)+'</bdi><em>'+l.wins+' ay</em></span>';
       }).join('')+(rankedLeaders.length>3?'<span class="evo-more">+'+(rankedLeaders.length-3)+'</span>':'')+'</div>'
     : '';
   make('Ay ay yılın','evo',
     lead('Ay ay 1 numaran')+sub(evoSub),
     motif+'<div class="evo-wrap"><div class="evo-grid '+(isTwoCol?'two-col':'one-col')+'">'+evoHtml+'</div>'+legendHtml+'</div>',
     {
       eyebrow:'Ay ay 1 numaran',
       sub:evoSubPlain,
       evoGrid:slice.map(m=>({
         month:months[m.month].slice(0,3)+(multiYr?' '+String(m.year).slice(-2):''),
         name:maskName(m.leader.label),
         count:isTwoCol?compactNum(m.leader.count):fmt(m.leader.count),
         tone:toneOf.get(m.leader.label)
       })),
       evoLegend:rankedLeaders.length>=2?rankedLeaders.slice(0,3).map((l,idx)=>({name:maskName(l.label),wins:l.wins,tone:Math.min(idx,4)})):null
     });
 }

 // "O gün ne oldu?" Peak Day Depth Card
 const dayAvg=a.days?a.total/a.days:b[1];
 const ratio=dayAvg?b[1]/dayAvg:1;
 const bc=a.bestChat;
 const bcLabel=bc?(masked?'Öne çıkan sohbet':bc.label):null;
 const driverFact=bc&&a.chatCount>1
   ? '<div class="day-driver">'+(masked?'':avatarBadge(bc,false,'mini-av'))+'<div><b dir="auto">'+esc(bcLabel)+'</b><small>O günün başrolü · '+fmt(bc.count)+' mesaj</small></div></div>'
   : '';
 const ratioFact=a.days>1&&ratio>=1.2
   ? row(decFmt.format(ratio)+'×','günlük ortalamaya göre')
   : row(fmt(a.days),'aktif gün');
 if(a.days>1)make('En yoğun gün','daily',
   lead(a.days>1?'O gün ne oldu?':'En yoğun gün')+title(fullDate(b[0]))+big(fmt(b[1]))+lead('mesaj'),
   motif+'<div class="day-wrap"><div class="day-facts">'+ratioFact+row(activeAverage(a),'günlük ortalama')+'</div>'+driverFact+'</div>',
   {eyebrow:a.days>1?'O gün ne oldu?':'En yoğun gün',hero:fmt(b[1])+' mesaj',follow:fullDate(b[0]),stats:[[decFmt.format(ratio)+'×','günlük ort. göre'],[activeAverage(a),'günlük ort.']]});

 // Quietest Week (Digital Detox)
 if(a.quietWeek){
   const qw=a.quietWeek;
   const qwRange=shortDate(qw.startDay)+' – '+shortDate(qw.endDay);
   const qwSub=qw.count===0
     ? 'Tam bir dijital detoks haftası: bu 7 günde hiç mesaj yok.'
     : 'Haftalık ortalamanın ('+fmt(qw.avgWeek)+') yalnızca %'+qw.ratioPct+'’i.';
   const barW=Math.max(4,Math.min(100,qw.ratioPct));
   make('Dijital detoks','calm',
     lead('En sakin haftan')+title(qwRange)+big(fmt(qw.count))+lead('mesaj'),
     motif+'<div class="detox-box"><div class="detox-note">'+qwSub+'</div><div class="detox-bars"><div><span>En sakin hafta</span><b>'+fmt(qw.count)+'</b></div><div class="detox-track"><i style="width:'+barW+'%"></i></div><div><span>Haftalık ortalama</span><b>'+fmt(qw.avgWeek)+'</b></div><div class="detox-track fullbar"><i style="width:100%"></i></div></div></div>',
     {eyebrow:'En sakin haftan',hero:fmt(qw.count)+' mesaj',follow:qwRange,sub:qwSub,stats:[[fmt(qw.count),'en sakin 7 gün'],[fmt(qw.avgWeek),'haftalık ort.']]});
 }

 // First Writer & Reply Speed (1-hour gap!)
 const ix=a.interactions;
 if(ix&&(ix.totalStarters>0||ix.replyMedianMin!==null)){
   let copy='', extra='', pHero='', pSub='';
   if(me&&ix.myStarterPct!==null){
     const starterNote=ix.myStarterPct>=60
       ? '1 saatlik sessizliğe bile dayanamayıp ilk yazan hep sensin.'
       : ix.myStarterPct<=40
         ? 'Genelde ilk mesajı karşıdan beklemişsin.'
         : 'Sohbetleri başlatmada dengeli bir paylaşım var.';
     copy=lead('1 saatlik aradan sonra')+big('%'+ix.myStarterPct)+sub(starterNote+' ('+fmt(ix.myStarters)+' / '+fmt(ix.totalStarters)+')');
     extra='<div class="tempo-split"><div class="split-labels"><span>Sen · '+fmt(ix.myStarters)+'</span><span>Diğerleri · '+fmt(ix.totalStarters-ix.myStarters)+'</span></div><div class="split-track"><i style="width:'+ix.myStarterPct+'%"></i></div></div>';
     pHero='%'+ix.myStarterPct;pSub=starterNote;
   } else if(ix.topStarter){
     const sName=masked?'Katılımcı #1':ix.topStarter.name;
     copy=lead('Sohbeti en çok başlatan')+
       (!masked&&(ix.topStarter.avatar||ix.topStarter.jid)?'<div class="starter-av-row">'+avatarBadge(ix.topStarter,false,'starter-av')+'</div>':'')+
       '<div class="title who" style="font-size:'+Math.max(6,Math.min(15,130/[...sName].length))+'cqw" dir="auto">'+esc(sName)+'</div>'+
       sub('1 saatlik sessizliği '+fmt(ix.topStarter.count)+' kez (%'+ix.topStarter.pct+') bozdu.');
     pHero=sName;pSub=fmt(ix.topStarter.count)+' kez ilk mesajı yazdı.';
   } else {
     copy=lead('Yanıt hızı')+big(esc(formatDuration(ix.replyMedianMin)))+lead(speedLabel(ix.replyMedianMin));
     pHero=formatDuration(ix.replyMedianMin);pSub=speedLabel(ix.replyMedianMin);
   }
   const replyCard=ix.replyMedianMin!==null && ix.totalStarters
     ? '<div class="tempo-box"><b>'+esc(formatDuration(ix.replyMedianMin))+'</b><div><strong>'+speedLabel(ix.replyMedianMin)+'</strong><small>Medyan yanıt süresi · '+fmt(ix.replyCount)+' yanıt</small></div></div>'
     : '';
   make('İlk yazan ve hız','gold',copy,motif+'<div class="tempo-stack">'+extra+replyCard+'</div>',
     {eyebrow:'1 saatlik aradan sonra',hero:pHero,sub:pSub,stats:[[ix.replyMedianMin!==null?formatDuration(ix.replyMedianMin):'—','medyan yanıt'],[fmt(ix.totalStarters),'başlangıç']]});
 }

 // Group Role Card ("Grup içi rolün")
 if(a.groupRole){
   const gr=a.groupRole, role=groupRoleInfo(gr,me);
   const tgName=gr.topGroup?(masked?'Grup #1':gr.topGroup.label):'';
   const tgBox=gr.topGroup
     ? '<div class="day-driver">'+(masked?'':avatarBadge({...gr.topGroup,isGroup:true},false,'mini-av'))+'<div><b dir="auto">'+esc(tgName)+'</b><small>En aktif grubun · '+fmt(gr.topGroup.count)+' mesaj</small></div></div>'
     : '';
   make('Grup içi rolün','group-role',
     lead(me?'Gruplardaki rolün':'Grup dinamiği')+title(role.title)+sub(role.note),
     motif+chatArt('group-art')+'<div class="grp-wrap"><div class="grp-tiles">'+
       row('%'+gr.shareOfAllPct,'grup payın')+
       row(gr.starterPct!==null?'%'+gr.starterPct:fmt(gr.chatCount),gr.starterPct!==null?'grup başlatma':'aktif grup')+
       row('%'+gr.mediaPct,'medya ve GIF')+
     '</div>'+tgBox+'</div>',
     {eyebrow:'Gruplardaki rolün',hero:role.title,sub:role.note,stats:[['%'+gr.shareOfAllPct,'grup payı'],['%'+gr.mediaPct,'medya/GIF'],[fmt(gr.chatCount),'grup']]});
 }

 const st=a.style;
 if(st){
   const lenVal=st.textMsgs?decFmt.format(st.avgWords)+' kelime':'—';
   const lenSub=st.textMsgs?'Ort. '+fmt(st.avgChars)+' karakter':'Sadece medya';
   const mediaSub=st.mediaCount?fmt(st.mediaCount)+' medya mesajı':'Medya yok';
   const qSub=st.curiousChat&&!masked?'En meraklı: '+esc(st.curiousChat.label):fmt(st.questionCount)+' soru mesajı';
   const sesVal=st.longestSession?formatDuration(st.longestSession.minutes):fmt(a.days);
   const sesSub=st.longestSession?fmt(st.longestSession.msgs)+' mesaj aralıksız':'Mesaj yazılan günler';
   if(st.textMsgs&&a.total>1)make('İletişim tarzın','peach',
     lead(me?'İletişim tarzın':'Sohbet tarzı')+title(styleTitle(st)),
     motif+'<div class="style-grid">'+
       '<div class="st-tile"><b>'+lenVal+'</b><small>Ortalama mesaj</small><span>'+lenSub+'</span></div>'+
       '<div class="st-tile"><b>%'+st.mediaPct+'</b><small>Medya ve sesli</small><span>'+mediaSub+'</span></div>'+
       '<div class="st-tile"><b>%'+st.questionPct+'</b><small>Soru oranı</small><span dir="auto">'+qSub+'</span></div>'+
       '<div class="st-tile"><b>'+sesVal+'</b><small>'+(st.longestSession?'En uzun oturum':'Aktif gün')+'</small><span>'+sesSub+'</span></div>'+
     '</div>',
     {eyebrow:'İletişim tarzın',hero:styleTitle(st),stats:[[lenVal,'ort. mesaj'],['%'+st.mediaPct,'medya/sesli'],['%'+st.questionPct,'soru oranı'],[sesVal,st.longestSession?'en uzun oturum':'aktif gün']]});

   wordCard(make,st,masked,me);
   phraseCard(make,st,masked,me);
   cloudCard(make,st,masked,me);
   selfSignatureCard(make,a,masked,me);
   mediaCard(make,st,masked);
 }

 if(a.faces.length){
   make('Favori emoji','lime',
     title(me?'Favori emojin':custom?'Dönemin emojisi':'Yılın emojisi')+
     '<span class="face">'+esc(a.faces[0][0])+'</span>'+
     lead(fmt(a.faces[0][1])+' kez '+(me?'kullandın.':'kullanıldı.'))+
     '<div class="emoji-note">'+emojiRemark(a.faces[0][0],me)+'</div>',
     motif+'<div class="faces">'+a.faces.slice(1).map(([e,n])=>'<div>'+esc(e)+'<small>'+fmt(n)+'</small></div>').join('')+'</div>',
     {eyebrow:me?'Favori emojin':'Yılın emojisi',hero:a.faces[0][0],follow:fmt(a.faces[0][1])+' kez',sub:emojiRemark(a.faces[0][0],me)});
 }

 const series=a.timeline, multipleYears=series[0].year!==series.at(-1).year;
 const abbreviated=m=>months[m.month].slice(0,3)+(multipleYears?' '+m.year:'');
 const chart=series.length>36?series.slice(Math.max(0,series.indexOf(pm)-11),series.indexOf(pm)+12):series;
 if(series.filter(m=>m.count>0).length>1){
   const activeMonths=series.filter(m=>m.count>0);
   const minM=activeMonths.length?Math.min(...activeMonths.map(m=>m.count)):0;
   const mRatio=minM>0&&activeMonths.length>1?pm.count/minM:0;
   const monthCopy=mRatio>=1.6
     ? fmt(pm.count)+' mesaj — en sakin ayın '+decFmt.format(mRatio)+' katı.'
     : 'Bu ay '+fmt(pm.count)+' mesaj '+(me?'gönderdin.':'yazıldı.');
   make('En yoğun ay','rose',lead(custom?'En yoğun ay':'Yılın en yoğun ayı')+
     '<div class="big" style="font-size:'+(multipleYears?12:17)+'cqw">'+(multipleYears?monthName(pm):months[pm.month])+'</div>'+
     sub(monthCopy),
     motif+barChart(chart.map(m=>m.count),abbreviated(chart[0]),abbreviated(chart.at(-1))),
     {eyebrow:custom?'En yoğun ay':'Yılın en yoğun ayı',hero:multipleYears?monthName(pm):months[pm.month],sub:monthCopy,bars:chart.map(m=>m.count),axis:[abbreviated(chart[0]),abbreviated(chart.at(-1))]});
 }

 if(a.total>=5)make('Sohbet kimliğin','archetype',
   lead(me?'Sohbet kimliğin':'Sohbet kimliği')+
   '<div class="arch-badge">'+esc(arch.title)+'</div>'+
   sub(arch.tagline),
   '<div class="arch-glow" aria-hidden="true"></div><div class="arch-orbit" aria-hidden="true">'+icon('bubble','')+'</div>'+
   '<div class="arch-traits">'+arch.traits.map(t=>'<span>'+esc(t)+'</span>').join('')+'</div>'+
   sparkle,
   {eyebrow:me?'Sohbet kimliğin':'Sohbet kimliği',hero:arch.title,sub:arch.tagline,traits:arch.traits});

 selfAwardsCard(make,a,masked,me);

 const fourthVal=ix&&ix.replyMedianMin!==null?esc(formatDuration(ix.replyMedianMin)):activeAverage(a);
 const fourthLbl=ix&&ix.replyMedianMin!==null?'medyan yanıt':'günlük ort.';
 make('Özet kartı','final',lead(a.total<5?'Sohbet özeti':arch.title)+big(fmt(a.total))+lead('mesaj'),motif+
   '<div class="results">'+row(fmt(a.chatCount),'sohbet')+row(fmt(a.days),'aktif gün')+
     row(pad(ph),'en yoğun saat')+row(fourthVal,fourthLbl)+
     row(fmt(a.style.totalWords),'kelime')+row(fmt(a.emojiTotal),'emoji')+'</div>'+
   '<div class="final-foot">'+icon('star','')+(a.demo?'Örnek veriler':custom?'WhatsApp sohbet özeti':'WhatsApp yıl özeti')+icon('star','')+'</div>',
   {isFinal:true});
 return result;
}

// Interactive Duo Mini-Story ("Sen × Kişi / Grup")
function duoSlides(d,masked=false){
 const result=[];
 const badge=periodText(d);
 const name=masked?(d.isGroup?'Grup Özeti':'Arkadaş Kartı'):d.label;
 const pairTitle=masked?'İkili Özet':(d.isGroup?d.label:(d.personal?'Sen × '+d.label:d.label));
 const lead=s=>'<div class="lead">'+s+'</div>', title=s=>'<div class="title">'+s+'</div>';
 const big=s=>'<div class="big" style="font-size:'+Math.min(23,138/String(s).length)+'cqw">'+s+'</div>';
 const sub=s=>'<div class="sub">'+s+'</div>';
 const row=(v,l)=>'<div><b>'+v+'</b><small>'+l+'</small></div>';
 function make(label,color,copy,extra,png){
   const brand='<div class="brandline"><span class="mini">'+icon('bubble','')+'goygoy</span><span class="yearmark">'+(d.demo?'Örnek · ':'')+esc(badge)+'</span></div>';
   const html='<div class="card enter '+color+'">'+brand+'<div class="cardcopy">'+copy+'</div>'+extra+'</div>';
   result.push({label,color,html,png:{label,color,badge:(d.demo?'Örnek · ':'')+badge,...(png||{})}});
 }
 const splitBar=d.personal&&d.myPct!==null
   ? '<div class="tempo-split"><div class="split-labels"><span>Sen · %'+d.myPct+' ('+fmt(d.myMsgs)+')</span><span>'+esc(d.isGroup?'Grup':'Karşı taraf')+' · %'+(100-d.myPct)+'</span></div><div class="split-track"><i style="width:'+d.myPct+'%"></i></div></div>'
   : '';
 make('İkili özet','rose duo-intro',
   '<div class="duo-head">'+avatarBadge(d,masked,'duo-av')+'<div class="duo-meta"><small>İkili özet</small><b dir="auto">'+esc(pairTitle)+'</b></div></div>'+
   big(fmt(d.total))+'<div class="follow">toplam mesaj</div>'+sub(fmt(d.days)+' aktif gün birlikte'),
   motif+chatArt('intro-art')+'<div class="tempo-stack">'+splitBar+'</div>',
   {eyebrow:'İkili özet',hero:pairTitle,follow:fmt(d.total)+' mesaj',sub:fmt(d.days)+' aktif gün'});

 if(d.personal&&(d.myReplyMin!=null||d.otherReplyMin!=null)){
   const faster=d.myReplyMin!==null&&d.otherReplyMin!==null
     ? (d.myReplyMin<d.otherReplyMin?'Daha hızlı dönen sensin!':d.myReplyMin>d.otherReplyMin?(d.isGroup?'Grup senden biraz daha hızlı.':'Karşı taraf biraz daha hızlı dönüyor.'):'İkiniz de aynı hızda dönüyorsunuz!')
     : 'Bir taraftan yanıt geldi.';
   const startBox=d.myStarterPct!==null
     ? '<div class="tempo-split"><div class="split-labels"><span>İlk yazan sen · %'+d.myStarterPct+'</span><span>'+(d.isGroup?'Diğerleri':'Karşı taraf')+' · %'+(100-d.myStarterPct)+'</span></div><div class="split-track"><i style="width:'+d.myStarterPct+'%"></i></div></div>'
     : '';
   make('Kim daha hızlı?','gold duo-speed',
     lead('Kim daha hızlı?')+title(faster),
     motif+chatArt('speed-art')+'<div class="duo-grid"><div class="duo-tile"><b>'+(d.myReplyMin==null?'Yanıt yok':esc(formatDuration(d.myReplyMin)))+'</b><small>Senin yanıtın</small><span>'+fmt(d.myReplyCount)+' yanıt</span></div><div class="duo-tile"><b>'+(d.otherReplyMin==null?'Yanıt yok':esc(formatDuration(d.otherReplyMin)))+'</b><small>'+(d.isGroup?'Grup yanıtı':'Karşı yanıt')+'</small><span>'+fmt(d.otherReplyCount)+' yanıt</span></div><div class="duo-tile wide" style="padding:0;background:transparent">'+startBox+'</div></div>',
     {eyebrow:'Kim daha hızlı?',hero:faster,stats:[[formatDuration(d.myReplyMin),'senin yanıtın'],[formatDuration(d.otherReplyMin),'karşı yanıt'],[d.myStarterPct!==null?'%'+d.myStarterPct:'—','ilk yazan sen']]});
 }

 const sesTxt=d.longestSession?'<b>'+formatDuration(d.longestSession.minutes)+'</b> · '+fmt(d.longestSession.msgs)+' mesaj':'—';
 const sesPlain=d.longestSession?formatDuration(d.longestSession.minutes)+' · '+fmt(d.longestSession.msgs)+' mesaj':'Her aktif gün '+activeAverage(d)+' mesaj';
 make('Ortak ritminiz','blue duo-rhythm',
   lead('Ortak zirve saatiniz')+big(pad(d.peakHour))+sub((d.best?'En yoğun gün: '+fullDate(d.best[0])+' ('+fmt(d.best[1])+' mesaj)':'')),
   motif+'<div class="duo-rhythm-note">'+(d.longestSession?'En uzun oturum · '+sesTxt:'Günlük ortalama · '+activeAverage(d)+' mesaj')+'</div>'+barChart(d.hours,'00.00','23.59'),
   {eyebrow:'Ortak zirve saatiniz',hero:pad(d.peakHour),sub:d.longestSession?'En uzun oturum · '+sesPlain:'Günlük ortalama · '+activeAverage(d)+' mesaj',bars:d.hours,axis:['00:00','23:59']});

 wordCard(make,d.style,masked,false);
 phraseCard(make,d.style,masked,false);
 cloudCard(make,d.style,masked,false);
 duoSignatureCard(make,d,masked);
 mediaCard(make,d.style,masked);
 if(d.faces.length){
   make('Ortak emojiniz','lime',
     title('Bu sohbetin emojisi')+'<span class="face">'+esc(d.faces[0][0])+'</span>'+lead(fmt(d.faces[0][1])+' kez kullanıldı.')+
     '<div class="emoji-note">Ort. '+decFmt.format(d.style.avgWords)+' kelime · %'+d.style.questionPct+' soru · %'+d.style.mediaPct+' medya</div>',
     motif+'<div class="faces">'+d.faces.slice(1).map(([e,n])=>'<div>'+esc(e)+'<small>'+fmt(n)+'</small></div>').join('')+'</div>',
     {eyebrow:'Bu sohbetin emojisi',hero:d.faces[0][0],follow:fmt(d.faces[0][1])+' kez'});
 }

 memberAwardsCard(make,d,masked);

 make('Arkadaş kartı','final',
   lead(esc(pairTitle))+big(fmt(d.total))+lead('mesaj birlikte'),
   motif+'<div class="results">'+
     duoMetrics(d).map(([v,l])=>row(esc(v),l)).join('')+
   '</div><div class="final-foot">'+icon('star','')+'Goygoy İkili Özet'+icon('star','')+'</div>',
   {isFinal:true,isDuo:true,pairTitle});
 return result;
}

const examples=slides(demo);
const previews=examples.filter(s=>['Mesaj sayısı','En hareketli sohbet','Haftanın ritmi','İlk yazan ve hız','Favori emoji','Sohbet kimliğin'].includes(s.label));
function playPreview(){play(demo,examples.indexOf(previews[sample]));}
let sample=0;
function display(index){
 $('sample').classList.toggle('reverse',index<sample);
 sample=(index+previews.length)%previews.length;
 $('sample').innerHTML=previews[sample].html;
 $('sample').setAttribute('aria-label',previews[sample].label+' · Örnek hikâyeyi aç');
 Array.from($('dots').children).forEach((o,i)=>o.setAttribute('aria-current',i===sample));
}
previews.forEach(({label},i)=>{
 const btn=document.createElement('button');btn.setAttribute('aria-label',label);btn.title=label;btn.onclick=()=>display(i);$('dots').append(btn);
});
display(0);
$('sample-prev').onclick=document.querySelector('.left').onclick=()=>display(sample-1);
$('sample-next').onclick=document.querySelector('.right').onclick=()=>display(sample+1);
$('sample').onclick=playPreview;
$('sample').onkeydown=e=>{
 if(e.key==='Enter'||e.key===' '){e.preventDefault();playPreview();}
 if(e.key==='ArrowRight'){e.preventDefault();display(sample+1);}
 if(e.key==='ArrowLeft'){e.preventDefault();display(sample-1);}
};

// 1:1 Apple-style direct manipulation swipe for hero deck + story cards (with stack peek, hold-to-hide & pull-to-dismiss)
function fluidSwipe(el,getState,onStep,opts={}){
 let id=null,sx=0,sy=0,dx=0,dy=0,locked=null,swiped=false,pts=[];
 let holdTimer=null,holdingClean=false,wasHeldBefore=false,peekDir=0,peekNode=null,settling=false;
 let motionTimer=null;
 const storyEl=opts.story?$(opts.story):null;
 const playerEl=storyEl?storyEl.querySelector('.player'):null;
 const targetCard=()=>el.querySelector(':scope > .card')||el.querySelector('.card')||el;
 function rubberband(over,dim){return (over*dim*0.42)/(dim+0.42*Math.abs(over));}
 function clearHoldTimer(){if(holdTimer){clearTimeout(holdTimer);holdTimer=null;}}
 function removePeek(){if(peekNode){peekNode.remove();peekNode=null;}peekDir=0;}
 function afterMotion(callback,ms){
   clearTimeout(motionTimer);
   motionTimer=setTimeout(()=>{motionTimer=null;callback();},ms);
 }
 function reset(){
   clearTimeout(motionTimer);
   clearHoldTimer();
   removePeek();
   id=null;locked=null;settling=false;holdingClean=false;
   if(storyEl){
     storyEl.classList.remove('clean-hold','dismissing');
     storyEl.style.removeProperty?.('--dismiss-dim');
   }
   if(playerEl){playerEl.style.transition='';playerEl.style.transform='';playerEl.style.opacity='';}
 }
 function ensurePeek(dir){
   if(!opts.getPeekHtml||dir===0){removePeek();return;}
   if(dir===peekDir&&peekNode)return;
   removePeek();
   const html=opts.getPeekHtml(dir);
   if(!html)return;
   const wrap=document.createElement('div');
   wrap.className='peek-layer';
   wrap.setAttribute('aria-hidden','true');
   wrap.innerHTML=html;
   const inner=wrap.querySelector('.card');
   if(inner)inner.classList.remove('enter');
   el.prepend(wrap);
   peekNode=wrap;peekDir=dir;
 }
 function endCleanHold(suppress){
   if(!holdingClean)return;
   holdingClean=false;
   if(suppress)swiped=true;
   if(storyEl)storyEl.classList.remove('clean-hold');
   if(opts.onHoldEnd)opts.onHoldEnd(wasHeldBefore);
 }
 el.addEventListener('contextmenu',e=>{if(opts.allowHold)e.preventDefault();});
 el.addEventListener('pointerdown',e=>{
   if(settling||id!==null||e.isPrimary===false)return;
   if(e.button&&e.button!==0)return;
   if(e.target&&e.target.closest&&e.target.closest('button'))return;
   if(motionTimer){
     clearTimeout(motionTimer);motionTimer=null;
     removePeek();
     const c=targetCard();
     if(c){c.style.transition='';c.style.transform='';c.classList.remove('dragging');}
     if(playerEl){playerEl.style.transition='';playerEl.style.transform='';}
   }
   swiped=false;id=e.pointerId;sx=e.clientX;sy=e.clientY;dx=0;dy=0;locked=null;
   if(opts.story){
     try{el.setPointerCapture(id);}catch{}
   }
   pts=[{x:e.clientX,y:e.clientY,t:performance.now()}];
   clearHoldTimer();
   if(opts.allowHold){
     holdTimer=setTimeout(()=>{
       holdTimer=null;
       if(id===null||locked!==null)return;
       holdingClean=true;
       wasHeldBefore=opts.onHoldStart?opts.onHoldStart():false;
       if(storyEl)storyEl.classList.add('clean-hold');
       window.GoygoyAndroid?.haptic?.('tick');
     },180);
   }
 });
 el.addEventListener('pointermove',e=>{
   if(e.pointerId!==id)return;
   const mx=e.clientX-sx, my=e.clientY-sy;
   if(locked===null){
     if(Math.abs(mx)<8&&Math.abs(my)<8)return;
     clearHoldTimer();
     if(holdingClean)endCleanHold(true);
     locked=Math.abs(mx)>=Math.abs(my)?'x':'y';
     if(locked==='y'&&!opts.allowDismiss){id=null;locked=null;return;}
     if(!reduced){
       try{el.setPointerCapture(id);}catch{}
       if(locked==='x'){
         const c=targetCard();
         if(c){c.style.transition='none';c.classList.add('dragging');}
       }else if(locked==='y'&&playerEl){
         playerEl.style.transition='none';
         if(storyEl)storyEl.classList.add('dismissing');
       }
     }
   }
   pts.push({x:e.clientX,y:e.clientY,t:performance.now()});
   if(pts.length>5)pts.shift();
   if(locked==='x'){
     dx=mx;
     const st=getState(), w=el.offsetWidth||360, dir=dx<0?1:-1;
     const atEdge=(st.atStart&&dx>0)||(st.atEnd&&dx<0);
     const move=atEdge?rubberband(dx,w):dx;
     const c=targetCard();
     if(!reduced){
       if(c)c.style.transform='translateX('+move+'px) rotate('+(move*0.025)+'deg)';
       if(!atEdge&&opts.getPeekHtml){
         ensurePeek(dir);
         if(peekNode){
           const p=Math.min(1,Math.abs(move)/(w*0.72));
           const sc=(0.92+0.08*p).toFixed(4);
           const shift=(dir*16*(1-p)).toFixed(1);
           peekNode.style.transition='none';
           peekNode.style.transform='translateX('+shift+'px) scale('+sc+')';
           peekNode.style.opacity=String((0.54+0.46*p).toFixed(3));
         }
       }else{
         removePeek();
       }
     }else if(c&&!atEdge){
       const p=Math.min(1,Math.abs(move)/(w*0.72));
       c.style.opacity=String((1-p*0.35).toFixed(3));
     }
   }else if(locked==='y'&&opts.allowDismiss){
     dy=my;
     if(playerEl){
       const moveY=dy>0?dy:rubberband(dy,320)*0.35;
       const dp=Math.max(0,Math.min(1,moveY/280));
       if(!reduced){
         const sc=(1-dp*0.11).toFixed(4);
         playerEl.style.transform='translateY('+moveY.toFixed(1)+'px) scale('+sc+')';
       }else{
         playerEl.style.opacity=String((1-dp*0.35).toFixed(3));
       }
       if(storyEl)storyEl.style.setProperty?.('--dismiss-dim',String((1-dp*0.68).toFixed(3)));
     }
   }
 });
 function finish(cancelled){
   if(id===null)return;
   clearHoldTimer();
   if(holdingClean){
     id=null;locked=null;dx=0;dy=0;
     endCleanHold(true);
     return;
   }
   const mode=locked;
   const curDx=dx, curDy=dy;
   id=null;locked=null;dx=0;dy=0;
   if(!mode)return;
   const first=pts[0], last=pts.at(-1);
   const dt=last&&first?Math.max(16,last.t-first.t):100;
   if(mode==='x'){
     const st=getState(), w=el.offsetWidth||360;
     const vx=last&&first?((last.x-first.x)/dt)*1000:0;
     const projected=curDx+vx*0.14;
     const dir=curDx<0?1:-1;
     const blocked=(dir<0&&st.atStart)||(dir>0&&st.atEnd);
     const commit=!cancelled&&!blocked&&projected*curDx>0&&
       (Math.abs(projected)>w*0.26||(Math.abs(vx)>420&&Math.abs(curDx)>22));
     const c=targetCard();
     if(commit){
       swiped=true;
       window.GoygoyAndroid?.haptic?.('tick');
       if(c&&!reduced&&peekNode){
         settling=true;
         c.style.transition='transform .19s cubic-bezier(.22,1,.36,1), opacity .19s ease';
         c.style.transform='translateX('+(-dir*(w*1.12))+'px) rotate('+(-dir*9)+'deg)';
         c.style.opacity='0.35';
         peekNode.style.transition='transform .19s cubic-bezier(.22,1,.36,1), opacity .19s ease';
         peekNode.style.transform='translateX(0) scale(1)';
         peekNode.style.opacity='1';
         afterMotion(()=>{
           settling=false;
           removePeek();
           onStep(dir,true);
         },185);
       }else{
         removePeek();
         if(c){c.style.transition='';c.style.transform='';c.classList.remove('dragging');}
         onStep(dir,false);
       }
     }else{
       if(Math.abs(curDx)>14)swiped=true;
       if(c&&!reduced){
         c.style.transition='transform .36s cubic-bezier(.19,.83,.28,1.15)';
         c.style.transform='translateX(0) rotate(0deg)';
         if(peekNode){
           peekNode.style.transition='transform .32s ease, opacity .28s ease';
           peekNode.style.transform='translateX('+(peekDir*16)+'px) scale(.92)';
           peekNode.style.opacity='0';
         }
         afterMotion(()=>{
           removePeek();
           if(c){c.style.transition='';c.style.transform='';c.classList.remove('dragging');}
         },360);
       }else{
         removePeek();
         if(c){c.style.opacity='';c.classList.remove('dragging');}
       }
     }
   }else if(mode==='y'&&opts.allowDismiss){
     const vy=last&&first?((last.y-first.y)/dt)*1000:0;
     const shouldClose=!cancelled&&(curDy>112||(vy>480&&curDy>38));
     if(Math.abs(curDy)>12)swiped=true;
     if(shouldClose){
       window.GoygoyAndroid?.haptic?.('tick');
       if(playerEl&&!reduced){
         settling=true;
         playerEl.style.transition='transform .21s cubic-bezier(.22,1,.36,1), opacity .19s ease';
         playerEl.style.transform='translateY(105%) scale(.86)';
         playerEl.style.opacity='0';
         if(storyEl)storyEl.style.setProperty?.('--dismiss-dim','0');
         afterMotion(()=>{
           settling=false;
           opts.onDismiss?.();
         },200);
       }else{
         opts.onDismiss?.();
       }
     }else if(playerEl){
       if(!reduced){
         playerEl.style.transition='transform .34s cubic-bezier(.19,.83,.28,1.15)';
         playerEl.style.transform='translateY(0) scale(1)';
         afterMotion(()=>{
           if(playerEl){playerEl.style.transition='';playerEl.style.transform='';}
         },350);
       }else{
         playerEl.style.opacity='';
       }
       if(storyEl){
         storyEl.style.setProperty?.('--dismiss-dim','1');
         storyEl.classList.remove('dismissing');
       }
     }
   }
 }
 el.addEventListener('pointerup',e=>{if(e.pointerId===id)finish(false)});
 el.addEventListener('pointercancel',e=>{if(e.pointerId===id)finish(true)});
 el.addEventListener('lostpointercapture',e=>{if(e.pointerId===id)finish(true)});
 el.addEventListener('click',e=>{if(swiped&&e.detail){e.stopImmediatePropagation();swiped=false}},true);
 return {reset,get active(){return settling||id!==null;}};
}
fluidSwipe(document.querySelector('.scene'),()=>({atStart:false,atEnd:false}),n=>display(sample+n));
function openDialog(id,stack=false){
 const target=$(id);
 // Archive search can layer over the current flow so closing it returns to
 // the report, picker or setup screen instead of dropping the user on home.
 if(!stack)document.querySelectorAll('dialog[open]').forEach(d=>{if(d!==target)d.close();});
 if(!target.open)target.showModal();
 target.scrollTop=0;
}
let confirmResolve=null;
function askConfirm({title,message,confirmLabel='Onayla',danger=false}={}){
 const dialog=$('confirm');
 $('confirm-title').textContent=title||'Emin misin?';
 $('confirm-message').textContent=message||'';
 const ok=$('confirm-ok');
 ok.textContent=confirmLabel||'Onayla';
 ok.classList.toggle('danger',Boolean(danger));
 if(confirmResolve){const previous=confirmResolve;confirmResolve=null;previous(false);}
 return new Promise(resolve=>{
   confirmResolve=resolve;
   if(!dialog.open)dialog.showModal();
   else ok.focus();
 });
}
$('confirm-ok').onclick=()=>{const resolve=confirmResolve;confirmResolve=null;if(resolve)resolve(true);$('confirm').close();};
$('confirm').addEventListener('close',()=>{const resolve=confirmResolve;confirmResolve=null;if(resolve)resolve(false);});
document.querySelectorAll('[data-open]').forEach(b=>b.onclick=()=>openDialog(b.dataset.open));
document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>b.closest('dialog').close());
document.querySelectorAll('dialog').forEach(d=>d.addEventListener('click',e=>{
 const r=d.getBoundingClientRect();if(e.target===d&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom))d.close();
}));
document.querySelectorAll('[data-os]').forEach(b=>b.onclick=()=>{
 document.querySelectorAll('[data-os]').forEach(k=>k.setAttribute('aria-pressed',k===b));
 $('os-step').textContent=b.dataset.os==='android'?'Sağ üstteki üç noktadan “Diğer” ve ardından “Sohbeti dışa aktar”ı seç.':'Üstteki kişi veya grup adına dokun. Aşağı kaydırıp “Sohbeti Dışa Aktar”ı seç.';
});
$('demo').onclick=()=>play(demo);
let model,stories,index=0,hold=false,elapsed=0,tick=0,raf,track=null,podiumFilter='all',podiumMasked=false;
let focusPaused=false,storyKeyNav=false;
let posterTheme='purple', parentStory=null, savedSummary=null, savedSummaryIndex=0;
let savedSummaryMasked=false;
function syncResumeShortcut(summary){
 if(summary!==undefined){
   if(summary&&!summary.demo&&!summary.isDuo){
     const same=savedSummary&&savedSummary.total===summary.total&&savedSummary.chatCount===summary.chatCount&&
       periodText(savedSummary)===periodText(summary)&&savedSummary.who===summary.who;
     savedSummary=summary;
     if(!same)savedSummaryIndex=0;
   }else{
     savedSummary=null;savedSummaryIndex=0;
   }
 }
 const card=$('resume-card'), meta=$('resume-meta');
 if(!card||!meta)return;
 if(!savedSummary){card.hidden=true;meta.textContent='';return;}
 card.hidden=false;
 meta.textContent=fmt(savedSummary.total)+' mesaj · '+fmt(savedSummary.chatCount)+' sohbet · '+periodText(savedSummary);
}
$('resume-card').onclick=()=>{
 if(!savedSummary)return;
 window.GoygoyAndroid?.haptic?.('tick');
 play(savedSummary,savedSummaryIndex);
};
const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const duration=7500;
function celebrate(){
 if(reduced)return;
 const wrap=document.createElement('div');
 wrap.className='confetti';
 wrap.setAttribute('aria-hidden','true');
 wrap.innerHTML=Array.from({length:25},(_,i)=>'<i style="--x:'+i*4+'%;--dx:'+(i%2?1:-1)*(5+i%8)+'cqw;--delay:'+(i%7)*80+'ms"></i>').join('');
 const fin=$('live').querySelector('.final');
 if(fin)fin.append(wrap);
}
function applyPosterTheme(){
 const fin=$('live').querySelector('.final');
 if(fin)fin.dataset.theme=posterTheme;
 document.querySelectorAll('#theme-bar button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.theme===posterTheme)));
}
document.querySelectorAll('#theme-bar button').forEach(b=>b.onclick=()=>{
 posterTheme=b.dataset.theme;
 applyPosterTheme();
});
function updateMaskButtons(){
 for(const id of ['mask','report-mask']){
   const button=$(id);
   button.innerHTML=icon(podiumMasked?'eye-off':'eye');
   button.title=podiumMasked?'İsimleri ve içeriği göster':'İsimleri ve içeriği gizle';
   button.setAttribute('aria-label',button.title);
   button.setAttribute('aria-pressed',String(podiumMasked));
 }
}
function buildActiveSlides(){
 return model.isDuo?duoSlides(model,podiumMasked):slides(model,podiumMasked,podiumFilter);
}
let reactionUrl=null, reactionVersion=0, cancelReactionMount=null;
function clearReaction(){
 reactionVersion++;
 cancelReactionMount?.();
 if(reactionUrl){URL.revokeObjectURL(reactionUrl);reactionUrl=null;}
}
function hydratePortraits(root){
 if(podiumMasked||!window.GoygoyBridge?.resolveAvatar)return;
 for(const el of root.querySelectorAll('[data-avatar]')){
   const jid=el.dataset.avatar;
   window.GoygoyBridge.resolveAvatar(jid).then(url=>{
     if(!url||!el.isConnected||podiumMasked)return;
     const img=new Image(96,96);
     img.alt='';
     img.onload=()=>{
       if(!el.isConnected||podiumMasked)return;
       if(el.classList.contains('prank')){
         const rank=document.createElement('i');rank.textContent=el.textContent;
         el.classList.add('photo');el.replaceChildren(img,rank);
       }else{
         el.classList.remove('fallback');
         el.replaceChildren(img);
       }
     };
     img.src=url;
   }).catch(()=>{});
 }
}
function syncReaction(){
 const stage=$('live').querySelector('.reaction-stage');
 if(!stage?.isConnected)return;
 const video=stage.querySelector('video');
 if(video){
   if(hold)video.pause();
   else video.play().catch(()=>{});
 }
 // GIF/WebP images have no pause() method. Freeze the current frame.
 const img=stage.querySelector('img.reaction-full');
 if(!img?.naturalWidth)return;
 stage.querySelector('canvas')?.remove();
 if(!hold)return;
 const still=document.createElement('canvas');
 const scale=Math.min(1,720/Math.max(img.naturalWidth,img.naturalHeight));
 still.width=Math.max(1,Math.round(img.naturalWidth*scale));
 still.height=Math.max(1,Math.round(img.naturalHeight*scale));
 still.getContext('2d').drawImage(img,0,0,still.width,still.height);
 stage.append(still);
}
async function loadReactionBlob(item){
 if(item.asset){
   const data=await Goygoy.extract(item.asset);
   const type=/\.mp4$/i.test(item.asset.filename)?'video/mp4':/\.gif$/i.test(item.asset.filename)?'image/gif':'image/webp';
   return new Blob([data],{type});
 }
 return window.GoygoyBridge?.resolveReaction?.(item.id)||null;
}
function mountReactionMedia(stage,blob,title,generation){
 return new Promise(resolve=>{
   if(!blob||!stage.isConnected||generation!==reactionVersion)return resolve(false);
   const isVideo=blob.type.startsWith('video/');
   const media=isVideo?document.createElement('video'):new Image(300,220);
   let settled=false;
   const done=ok=>{
     if(settled)return;
     settled=true;
     clearTimeout(timeout);
     if(cancelReactionMount===cancel)cancelReactionMount=null;
     if(!ok)media.remove();
     resolve(ok);
   };
   const cancel=()=>done(false);
   const timeout=setTimeout(cancel,8000);
   cancelReactionMount=cancel;
   const reveal=()=>{
     if(settled)return;
     if(!media.isConnected||generation!==reactionVersion)return done(false);
     if(isVideo&&media.readyState<2)return;
     media.classList.remove('loading');
     const label=stage.querySelector('.reaction-label');
     if(label)label.hidden=true;
     syncReaction();
     done(true);
   };
   if(isVideo){
     media.muted=true;media.loop=true;media.playsInline=true;media.autoplay=true;
     media.setAttribute('muted','');media.setAttribute('playsinline','');media.setAttribute('autoplay','');
     media.preload='auto';media.setAttribute('aria-label',title);
     media.onloadedmetadata=()=>{if(hold&&media.currentTime===0){try{media.currentTime=0.001;}catch{}}};
     media.onloadeddata=reveal;
     media.oncanplay=reveal;
     media.onplaying=reveal;
   }else{
     media.alt=title;
     media.onload=reveal;
   }
   media.className='reaction-full loading';
   media.onerror=()=>done(false);
   if(reactionUrl){URL.revokeObjectURL(reactionUrl);reactionUrl=null;}
   reactionUrl=URL.createObjectURL(blob);
   media.src=reactionUrl;
   stage.append(media);
   if(isVideo){
     media.load();
     if(media.readyState>=2)reveal();
     if(!hold)media.play().catch(()=>{});
   }else if(media.complete&&media.naturalWidth){
     reveal();
   }
   syncReaction();
 });
}
async function showReaction(i=0){
 clearReaction();
 const stage=$('live').querySelector('.reaction-stage');
 if(!stage?.isConnected||podiumMasked)return;
 const st=model.style;
 const groups=[st.topGifs,st.topStickers].filter(g=>g?.length);
 const candidates=groups[i]||[];
 const primary=candidates[0];
 if(!primary||primary.example)return;
 const generation=reactionVersion;
 const panel=stage.closest('.media-card');
 const label=stage.querySelector('.reaction-label');
 const setHeader=(item,rank)=>{
   const title=rank===0?(item.kind==='gif'?'Favori GIF':'Favori çıkartma'):(item.kind==='gif'?'Öne çıkan GIF':'Öne çıkan çıkartma');
   const note=fmt(item.count)+' kez paylaşıldı';
   panel.querySelector('.title').textContent=title;
   panel.querySelector('.sub').textContent=note;
   const png=stories[index].png;
   png.eyebrow=title;png.hero=note;
   return title;
 };
 const active=()=>stage.isConnected&&generation===reactionVersion;
 const posterFor=async item=>{
   if(!item.thumb?.startsWith('data:image/'))return null;
   const poster=new Image(300,220);
   poster.className='reaction-thumb';
   poster.alt=item.kind==='gif'?'GIF önizlemesi':'Çıkartma önizlemesi';
   poster.src=item.thumb;
   try{await poster.decode();}catch{return null;}
   return poster.naturalWidth&&active()?poster:null;
 };
 for(const btn of panel.querySelectorAll('[data-reaction]'))btn.setAttribute('aria-pressed',Number(btn.dataset.reaction)===i);
 for(const node of stage.querySelectorAll('img,video,canvas'))node.remove();
 const title=setHeader(primary,0);
 label.hidden=false;
 label.textContent='Yükleniyor…';
 const load=item=>loadReactionBlob(item).catch(()=>null);
 // Start fetching the winner immediately. A real decoded thumbnail can be
 // shown while the phone retries an expired URL, even for a lower-ranked item.
 const winner=load(primary);
 let poster=null;
 for(const [rank,item] of candidates.entries()){
   poster=await posterFor(item);
   if(!active())return;
   if(poster){
     stage.append(poster);
     label.hidden=true;
     setHeader(item,rank);
     break;
   }
 }
 const attempt=async (item,blob,rank)=>{
   if(!blob||!active())return false;
   if(!await mountReactionMedia(stage,blob,title,generation)||!active())return false;
   poster?.remove();
   setHeader(item,rank);
   return true;
 };
 if(await attempt(primary,await winner,0)||!active()||poster)return;
 for(let k=1;k<candidates.length;k++){
   const item=candidates[k];
   if(await attempt(item,await load(item),k)||!active())return;
 }
 label.textContent=primary.asset?'Medya dosyası açılamadı':'WhatsApp medyayı sağlayamadı';
 label.hidden=false;
}
function prewarmStoryReactions(a){
 if(!a||a.demo||!window.GoygoyBridge?.resolveReaction)return;
 const st=a.style;
 if(!st)return;
 const ids=[st.topGifs?.[0],st.topStickers?.[0],st.topGifs?.[1],st.topStickers?.[1]]
   .filter(it=>it&&it.id&&!it.asset&&!it.example).map(it=>it.id);
 if(!ids.length)return;
 (async()=>{
   for(const id of ids){
     if(!model||model!==a)return;
     await window.GoygoyBridge.resolveReaction(id);
   }
 })().catch(()=>{});
}
function renderStoryCard(skipEnter=false){
 storyGestures.reset();
 $('live').innerHTML=stories[index].html;
 if(skipEnter){
   const card=$('live').querySelector('.card');
   if(card)card.classList.remove('enter');
 }
 hydratePortraits($('live'));
 showReaction();
}
function toggleMask(){
 podiumMasked=!podiumMasked;
 if(model&&!model.demo&&!parentStory?.model?.demo)savedSummaryMasked=podiumMasked;
 updateMaskButtons();
 if(!hold)toggleHold(true);
 stories=buildActiveSlides();
 if(model&&model.isDuo)$('mode').textContent=(podiumMasked?'İkili özet':model.label)+' · '+periodText(model);
 renderStoryCard();
 applyPosterTheme();
 if($('report').open)renderReport();
}
$('mask').onclick=$('report-mask').onclick=toggleMask;
function openDuoChat(ref){
 if(!ref||!model)return;
 const duo=model.demo
   ? demoDuo(ref.label)
   : window.GoygoyBridge?.summarizeChatByRef?.(ref);
 if(!duo)return;
 if(!model.isDuo)parentStory={model,index,podiumFilter};
 if($('report').open)$('report').close();
 play(duo,0,true);
}
function play(a,at=0,keepParent=false){
 if(!keepParent){parentStory=null;songKey='';}
 model=a;hold=reduced;
 if(!a.demo&&!a.isDuo){
   syncResumeShortcut(a);
   savedSummaryIndex=at;
 }
 if(!keepParent){podiumFilter='all';podiumMasked=!a.demo&&savedSummaryMasked;updateMaskButtons();}
 stories=buildActiveSlides();
 $('mode').textContent=a.isDuo
   ? ((podiumMasked?'İkili özet':a.label)+' · '+periodText(a))
   : ((a.demo?'Örnek özet':a.personal?'Benim özetim':'Sohbet özeti')+' · '+periodText(a));
 $('other').textContent=a.demo?'Kendi özetini oluştur':'Sohbetleri ve tarihi değiştir';
 $('timeline').replaceChildren();
 stories.forEach(({label},i)=>{
   const el=document.createElement('button');el.setAttribute('aria-label',label);el.tabIndex=i===0?0:-1;
   el.title=label;el.append(document.createElement('i'));el.onclick=()=>show(i);$('timeline').append(el);
 });
 if(track&&!keepParent)stopAudio();
 focusPaused=false;storyKeyNav=false;
 openDialog('story');index=0;show(at);
 prewarmStoryReactions(a);
}
$('duo-back').onclick=()=>{
 if(!parentStory)return;
 const prev=parentStory;
 parentStory=null;
 podiumFilter=prev.podiumFilter;
 play(prev.model,prev.index,true);
 parentStory=null;
};
function show(n,skipEnter=false){
 cancelAnimationFrame(raf);
 const prevActive=document.activeElement;
 const hadStoryFocus=Boolean(prevActive&&$('story').open&&$('story').contains(prevActive));
 $('live').classList.toggle('reverse',n<index);
 index=Math.min(stories.length-1,Math.max(0,n));elapsed=0;
 if(model&&!model.demo&&!model.isDuo)savedSummaryIndex=index;
 const last=index===stories.length-1;
 const inDuo=Boolean(model&&model.isDuo);
 $('feedback').textContent='';
 $('prev').disabled=index===0;
 $('next').parentElement.hidden=last;
 $('save').hidden=!last;
 $('theme-bar').hidden=!last;
 $('details-btn').hidden=inDuo;
 $('details-final').hidden=!last||inDuo;
 $('duo-back').hidden=!inDuo;
 $('mask').hidden=last&&!inDuo;
 $('shot-card').hidden=last;
 $('live').setAttribute('aria-label',(index+1)+' / '+stories.length+' · '+stories[index].label);
 renderStoryCard(skipEnter);
 if(last)applyPosterTheme();
 $('pause-btn').hidden=last;
 $('share').hidden=!window.GoygoyAndroid&&(!navigator.canShare||!navigator.share);
 Array.from($('timeline').children).forEach((btn,i)=>{
   btn.firstChild.style.transform='scaleX('+(i<index||last?1:0)+')';
   btn.setAttribute('aria-current',i===index);
   btn.tabIndex=i===index?0:-1;
 });
 // Leaving the last card hides .controls; keep keyboard focus inside the story
 // instead of letting it fall to <body> when the focused button disappears.
 if(hadStoryFocus){
   const still=prevActive&&prevActive.isConnected&&prevActive.getClientRects().length>0&&$('story').contains(prevActive)&&!prevActive.closest('[hidden]');
   if(!still){
     const target=last?$('download'):($('pause-btn').hidden?$('next'):$('pause-btn'));
     if(target&&target.getClientRects().length)target.focus({preventScroll:true});
   }
 }
 if(last){stopAudio();$('music').hidden=true;celebrate()}
 else{$('music').hidden=false;toggleHold(hold)}
}
function advance(t){
 if(hold||!$('story').open||index===stories.length-1)return;
 if(!document.hidden&&!storyGestures.active)elapsed+=Math.min(t-tick,150);
 tick=t;
 if(elapsed>=duration){show(index+1);return;}
 $('timeline').children[index].firstChild.style.transform='scaleX('+(elapsed/duration)+')';
 raf=requestAnimationFrame(advance);
}
function toggleHold(value){
 hold=value;if(!value)focusPaused=false;cancelAnimationFrame(raf);tick=performance.now();
 $('pause-btn').innerHTML=icon(hold?'play':'pause');
 $('pause-btn').setAttribute('aria-label',hold?'Devam et':'Duraklat');
 $('live').classList.toggle('paused',hold);
 syncReaction();
 if(track)track.suspend(hold);
 if(!hold)raf=requestAnimationFrame(advance);
}
$('pause-btn').onclick=()=>toggleHold(!hold);
$('next').onclick=()=>show(index+1);
$('prev').onclick=()=>show(index-1);
$('back-final').onclick=()=>{hold=true;show(index-1)};
$('replay').onclick=()=>{hold=reduced;show(0)};
$('other').onclick=()=>{parentStory=null;openDialog('imports')};
$('live').onclick=e=>{
 const reaction=e.target.closest?.('[data-reaction]');
 if(reaction){showReaction(Number(reaction.dataset.reaction));return;}
 const pbtn=e.target&&e.target.closest?e.target.closest('.podium-bar button'):null;
 if(pbtn&&model){
   e.stopPropagation();
   if(!hold)toggleHold(true);
   if(pbtn.dataset.podiumFilter){
     podiumFilter=pbtn.dataset.podiumFilter;
     stories=buildActiveSlides();
     $('live').querySelectorAll('[data-podium-filter]').forEach(b=>b.setAttribute('aria-pressed',String(b===pbtn)));
   }
   const listEl=$('live').querySelector('.podium-list');
   const src=model.podium&&model.podium.length?model.podium:model.top.map(([l,c])=>({label:l,count:c,isGroup:false}));
   if(listEl){listEl.innerHTML=podiumRowsHtml(src,podiumFilter,podiumMasked);hydratePortraits(listEl);}
   return;
 }
 const duoRow=e.target&&e.target.closest?e.target.closest('.podium-row[data-duo-idx]'):null;
 if(duoRow&&model){
   e.stopPropagation();
   const src=model.podium&&model.podium.length?model.podium:model.top.map(([l,c])=>({label:l,count:c}));
   const item=src[Number(duoRow.dataset.duoIdx)];
   if(item)openDuoChat(item);
   return;
 }
 if(index===stories.length-1){if(e.clientX<$('live').getBoundingClientRect().left+$('live').offsetWidth/2)show(index-1);return}
 const x=(e.clientX-$('live').getBoundingClientRect().left)/$('live').offsetWidth;
 if(x<.33)show(index-1);else if(x>.67)show(index+1);else toggleHold(!hold);
};
const storyGestures=fluidSwipe($('live'),()=>({atStart:index===0,atEnd:index>=stories.length-1}),(n,skip)=>show(index+n,skip),{
 story:'story',
 allowHold:true,
 allowDismiss:true,
 getPeekHtml:dir=>stories[index+dir]?.html||null,
 onHoldStart:()=>{const prev=hold;if(!hold&&index<stories.length-1)toggleHold(true);return prev;},
 onHoldEnd:wasHeld=>{if(!wasHeld&&index<stories.length-1&&$('story').open)toggleHold(false);},
 onDismiss:()=>{if($('story').open)$('story').close();}
});
$('story').addEventListener('keydown',e=>{
 storyKeyNav=true;
 const fromTimeline=document.activeElement&&document.activeElement.parentElement===$('timeline');
 if(e.key==='ArrowRight'||e.key==='ArrowLeft'){
   e.preventDefault();show(index+(e.key==='ArrowLeft'?-1:1));
   if(fromTimeline)$('timeline').children[index]?.focus({preventScroll:true});
 }
 if(e.key===' '&&e.target.tagName!=='BUTTON'&&index!==stories.length-1){e.preventDefault();toggleHold(!hold)}
});
$('story').addEventListener('pointerdown',()=>{storyKeyNav=false;},{passive:true});
$('story').addEventListener('focusin',e=>{
 // Keyboard focus pauses autoplay before the slide swaps under the focused control.
 if(!storyKeyNav||focusPaused||hold||!$('story').open||index>=stories.length-1)return;
 if(e.target?.matches?.(':focus-visible')){focusPaused=true;toggleHold(true);}
});
$('story').onclose=()=>{
 if($('story').open)return;
 storyGestures.reset();
 cancelAnimationFrame(raf);clearReaction();stopAudio();model=null;parentStory=null;stories=[];$('live').replaceChildren();
 syncResumeShortcut();
};
document.addEventListener('visibilitychange',()=>{if(document.hidden&&$('story').open&&index<stories.length-1)toggleHold(true)});
// Original arrangements. Each uses its own tempo, groove and chord voicings.
const songs={
 night:{name:'Gece Lo-Fi',bpm:78,swing:.16,keys:[[41,57,60,64,67],[40,55,59,62,67],[38,53,57,60,64],[43,55,59,62,69]],kick:[0,7,10],riff:[0,3,6,10,13]},
 morning:{name:'Gün Işığı',bpm:103,swing:.05,keys:[[48,55,59,62,64],[43,54,57,59,62],[45,52,55,60,64],[41,53,57,60,67]],kick:[0,6,8,14],riff:[0,4,7,9,12,14]},
 fast:{name:'Neon',bpm:122,swing:0,keys:[[45,52,57,60,64],[41,53,57,60,65],[48,55,60,64,67],[43,55,59,62,67]],kick:[0,4,8,12],riff:[2,5,6,10,13,14]},
 social:{name:'Goygoy',bpm:110,swing:.11,keys:[[38,53,57,60,64],[43,53,57,59,62],[36,52,55,59,62],[45,52,55,60,64]],kick:[0,3,7,10,14],riff:[1,3,7,8,11,14]},
 balanced:{name:'Sakin Akış',bpm:91,swing:.08,keys:[[45,55,59,60,64],[41,53,57,60,64],[36,52,55,59,62],[43,55,59,62,69]],kick:[0,6,10],riff:[0,3,6,12,14]}
};
let songKey='';
function stopAudio(){
 if(track){track.stop();track=null;}
 $('next-song').hidden=true;$('mode').hidden=false;
 $('music').setAttribute('aria-pressed','false');$('music').setAttribute('aria-label','Müziği aç');$('music').title='Müziği aç';$('music').innerHTML=icon('silent');
}
function soundtrack(vibe='balanced'){
 const audio=new (window.AudioContext||window.webkitAudioContext)();
 const song=songs[vibe],step=15/song.bpm;
 const slow=vibe==='night'||vibe==='balanced';
 const mix=audio.createGain(),master=audio.createGain(),compress=audio.createDynamicsCompressor();
 compress.threshold.value=-15;compress.ratio.value=3;compress.attack.value=.008;compress.release.value=.19;
 mix.connect(compress).connect(master).connect(audio.destination);
 master.gain.value=.001;
 master.gain.linearRampToValueAtTime(.54,audio.currentTime+.4);
 const delay=audio.createDelay(),echo=audio.createGain(),tone=audio.createBiquadFilter();
 delay.delayTime.value=step*3;echo.gain.value=slow?.25:.16;tone.frequency.value=2000;
 delay.connect(tone).connect(echo);echo.connect(delay);echo.connect(mix);
 const noise=audio.createBuffer(1,Math.ceil(audio.sampleRate*.25),audio.sampleRate);
 const samples=noise.getChannelData(0);
 for(let j=0;j<samples.length;j++)samples[j]=Math.random()*2-1;
 const hz=n=>440*2**((n-69)/12);
 function envelope(src,t,len,level,attack,pan=0,wet=false){
   const env=audio.createGain();
   env.gain.setValueAtTime(.0001,t);
   env.gain.linearRampToValueAtTime(level,t+attack);
   env.gain.exponentialRampToValueAtTime(.0001,t+len);
   src.connect(env);
   const out=pan?env.connect(audio.createStereoPanner()):env;
   if(pan)out.pan.value=pan;
   out.connect(mix);
   if(wet)out.connect(delay);
 }
 function note(n,t,len,level,type='sine',pan=0,attack=.012,wet=false){
   const o=audio.createOscillator();
   o.type=type;o.frequency.value=hz(n);
   envelope(o,t,len,level,attack,pan,wet);
   o.start(t);o.stop(t+len+.005);
 }
 function kick(t){
   const o=audio.createOscillator();
   o.frequency.setValueAtTime(145,t);o.frequency.exponentialRampToValueAtTime(47,t+.07);
   envelope(o,t,.38,slow?.42:.53,.004);
   o.start(t);o.stop(t+.4);
 }
 function percussion(t,snare,loud){
   const source=audio.createBufferSource(),eq=audio.createBiquadFilter();
   source.buffer=noise;
   eq.type=snare?'bandpass':'highpass';eq.frequency.value=snare?1700:7600;eq.Q.value=.7;
   source.connect(eq);
   const len=snare?.2:loud?.128:.074;
   envelope(eq,t,len,snare?.2:loud?.095:.055,.003,snare?-.1:.24);
   source.start(t);source.stop(t+len);
   if(snare)note(53,t,.12,.07);
 }
 let i=0,next=audio.currentTime+.045;
 function schedule(){
   if(audio.state==='closed')return;
   // No burst of missed notes after the browser has throttled timers.
   if(next<audio.currentTime)next=audio.currentTime+.02;
   while(next<audio.currentTime+.24){
     const k=i%16,bar=Math.floor(i/16)%16,chord=song.keys[bar%4];
     const t=next+(k%2?song.swing*step:0);
     const breakBar=bar===7||bar===15;
     if(song.kick.includes(k)&&(!breakBar||k<10))kick(t);
     if(k===4||k===12)percussion(t+.012,true);
     if(k%2===0&&k%8!==4||(!slow&&bar%2&&k===15))percussion(t,false,k%4===2);
     if(k===0||k===10||(!slow&&k===6)){
       note(chord[0]+(k===6?7:0),t+.016,step*(k===0?9:6),.26);
       note(chord[0]+12,t+.017,step*4,.045,'triangle');
     }
     if(k===0||k===(slow?9:6)||(!slow&&k===12)){
       chord.slice(1).forEach((n,j)=>note(n,t+.012*j,step*(slow?17:10),.085,
         j===1?'triangle':'sine',(j-1.5)*.31,slow?.09:.027));
     }
     const pos=song.riff.indexOf(k);
     if(pos>=0&&(!breakBar||pos<3)&&(bar%4!==2||pos%2===0)){
       const melody=[[4,3,2,3,1,2],[2,4,3,1,3,2],[1,2,4,3,2,1],[3,2,1,2,4,3]];
       const degree=melody[(bar+Math.floor(bar/4))%4][pos];
       const n=chord[degree]+(bar>=8||vibe==='morning'?12:0);
       note(n,t,step*(slow?7:5),.108,vibe==='fast'?'triangle':'sine',.22,.009,true);
       note(n+12,t+.002,step*2,.028,'sine',-.16,.006);
     }
     i++;next+=step;
   }
 }
 schedule();
 const interval=setInterval(schedule,65);
 return {
   stop(){
     clearInterval(interval);
     if(audio.state==='running'){
       master.gain.cancelScheduledValues(audio.currentTime);
       master.gain.setTargetAtTime(0,audio.currentTime,.022);
       setTimeout(()=>audio.close().catch(()=>{}),140);
     }else audio.close().catch(()=>{});
   },
   suspend(v){(v?audio.suspend():audio.resume()).catch(()=>{});}
 };
}
function playSong(key){
 try{
   stopAudio();
   songKey=key;track=soundtrack(key);
   if(hold)toggleHold(false);
   const name=songs[key].name;
   $('next-song').hidden=false;$('mode').hidden=true;
   $('next-song').querySelector('span').textContent=name;
   $('next-song').setAttribute('aria-label',name+' çalıyor. Sonraki parçaya geç');
   $('music').setAttribute('aria-pressed','true');$('music').setAttribute('aria-label','Müziği kapat · '+name);
   $('music').title='Müziği kapat · '+name;$('music').innerHTML=icon('speaker');
 }catch{stopAudio();$('feedback').textContent='Tarayıcın ses çalmayı desteklemiyor.';}
}
$('music').onclick=()=>{
 if(track)stopAudio();
 else playSong(songKey||(model&&!model.isDuo?archetypeOf(model).vibe:'balanced'));
};
$('next-song').onclick=()=>{
 const keys=Object.keys(songs);
 playSong(keys[(keys.indexOf(songKey)+1)%keys.length]);
};
