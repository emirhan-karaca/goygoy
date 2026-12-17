'use strict';
// The report shares the story model, pause state and name visibility setting.
let chartMode='hours', chartYear=null;
function summaryText(a){
 const ratio=a.best[1]*a.days/a.total;
 const when=dayFull[a.peakCell.day].toLocaleLowerCase('tr')+' '+slotPhrase[a.peakCell.slot];
 const peak='En yoğun zaman dilimi <b>'+when+'</b> oldu.';
 if(a.days===1)return 'Tüm mesajlar <b>'+fullDate(a.best[0])+'</b> gününe ait. '+peak;
 const day='<b>'+fullDate(a.best[0])+'</b> günü '+fmt(a.best[1])+' mesaj '+(a.personal?'gönderdin.':'yazıldı.');
 if(ratio>=1.1)return day+' Bu, aktif gün ortalamasının <b>'+decFmt.format(ratio)+' katı</b>.';
 return day+' '+peak;
}
function chartData(a){
 if(chartMode==='days')return {counts:a.weekdays,labels:dayFull,ticks:dayShort,peak:a.peakDay};
 if(chartMode==='months'){
   const series=a.timeline.filter(m=>m.year===chartYear);
   const counts=series.map(m=>m.count);
   return {counts,labels:series.map(monthName),ticks:series.map(m=>months[m.month].slice(0,3)),peak:counts.indexOf(Math.max(...counts))};
 }
 return {counts:a.hours,labels:a.hours.map((_,i)=>pad(i)+' – '+pad((i+1)%24)),ticks:a.hours.map((_,i)=>i%4===0||i===23?String(i).padStart(2,'0'):''),peak:a.peakHour};
}
function drawChart(){
 const {counts,labels,ticks,peak}=chartData(model);
 const max=Math.max(...counts,1);
 const chart=$('report-chart');
 chart.innerHTML=counts.map((n,i)=>
   '<button type="button" data-bar="'+i+'" aria-label="'+labels[i]+', '+fmt(n)+' mesaj" style="--i:'+i+';--height:'+100*n/max+'%"><i></i><small>'+ticks[i]+'</small></button>'
 ).join('');
 const buttons=Array.from(chart.children);
 const select=i=>{
   if(i<0||i>=labels.length)return;
   $('chart-readout').textContent=labels[i]+' · '+fmt(counts[i])+' mesaj';
   buttons.forEach((b,j)=>{b.setAttribute('aria-pressed',String(j===i));b.tabIndex=j===i?0:-1;});
 };
 buttons.forEach((b,i)=>{
   b.onpointerenter=b.onfocus=b.onclick=()=>select(i);
   b.onkeydown=e=>{
     let next=i;
     if(e.key==='ArrowRight'||e.key==='ArrowDown')next=(i+1)%buttons.length;
     else if(e.key==='ArrowLeft'||e.key==='ArrowUp')next=(i-1+buttons.length)%buttons.length;
     else if(e.key==='Home')next=0;
     else if(e.key==='End')next=buttons.length-1;
     else return;
     e.preventDefault();select(next);buttons[next].focus();
   };
 });
 const pick=x=>{
   if(!buttons.length)return peak;
   let best=0,bestD=Infinity;
   buttons.forEach((b,i)=>{
     const r=b.getBoundingClientRect();
     const d=Math.abs(x-(r.left+r.width/2));
     if(d<bestD){bestD=d;best=i;}
   });
   return best;
 };
 chart.onclick=e=>{if(e.target===chart)select(pick(e.clientX));};
 select(peak);
 $('chart-year').hidden=chartMode!=='months'||model.timeline[0].year===model.timeline.at(-1).year;
 for(const b of document.querySelectorAll('[data-chart]'))b.setAttribute('aria-pressed',String(b.dataset.chart===chartMode));
}
function renderReport(){
 const a=model, st=a.style, ix=a.interactions, session=st.longestSession;
 const weekend=a.weekdays[5]+a.weekdays[6];
 const {groupMsgs,directMsgs}=chatSplit(a);
 const count=n=>fmt(n)+' mesaj';
 const metric=(value,label)=>'<div><b>'+value+'</b><small>'+label+'</small></div>';
 const line=(key,value)=>'<div class="stat-line"><span>'+key+'</span><b>'+value+'</b></div>';
 const section=(title,html)=>'<section class="report-section"><h3>'+title+'</h3>'+html+'</section>';
 const name=n=>podiumMasked?'':'<bdi>'+esc(n)+'</bdi> · ';
 const years=[...new Set(a.timeline.map(m=>m.year))];
 const podium=a.podium.slice(0,5).map((c,i)=>{
   const pic=!podiumMasked&&c.avatar&&String(c.avatar).startsWith('data:image/')
     ? '<img class="report-av" src="'+esc(c.avatar)+'" alt="" width="24" height="24">'
     : (!podiumMasked&&c.jid?'<span class="report-av card-av" data-avatar="'+esc(c.jid)+'" aria-hidden="true">'+icon('bubble','')+'</span>':'');
   return '<button type="button" class="report-chat report-duo-btn" data-duo-idx="'+i+'" title="İkili özeti aç"><span>'+(i+1)+'</span>'+pic+'<bdi>'+(podiumMasked?'Sohbet #'+(i+1):esc(c.label))+'</bdi><b>'+fmt(c.count)+'</b><small>%'+pct(c.count,a.total)+'</small></button>';
 }).join('');
 $('report-period').textContent=(a.demo?'Örnek özet':a.personal?'Kendi mesajların':'Herkes')+' · '+periodText(a);
 $('report-totals').innerHTML=metric(fmt(a.total),'mesaj')+metric(fmt(a.days),'aktif gün')+metric(activeAverage(a),'aktif gün başına mesaj');
 $('report-summary').innerHTML=summaryText(a);
 $('chart-year').innerHTML=years.map(y=>'<option '+(chartYear===y?'selected':'')+'>'+y+'</option>').join('');
 const bestWho=a.bestChat&&!podiumMasked&&a.chatCount>1?' · <bdi>'+esc(a.bestChat.label)+'</bdi>':'';
 const quietLine=a.quietWeek?line('En sakin hafta',shortDate(a.quietWeek.startDay)+' – '+shortDate(a.quietWeek.endDay)+' · '+count(a.quietWeek.count)):'';
 $('report-activity').innerHTML=
   line('En yoğun gün',fullDate(a.best[0])+' · '+count(a.best[1])+bestWho)+
   line('En yoğun ay',monthName(a.busiestMonth)+' · '+count(a.busiestMonth.count))+
   line('En yoğun saat',pad(a.peakHour)+' – '+pad((a.peakHour+1)%24)+' · '+count(a.hours[a.peakHour]))+
   quietLine+
   line('Hafta sonu',count(weekend)+' · %'+pct(weekend,a.total));
 const mk=st.mediaKinds||{};
 const mediaBreak=[['GIF',mk.gif],['Çıkartma',mk.sticker],['Sesli',mk.audio],['Fotoğraf',mk.image],['Video',mk.video]].filter(([,n])=>n>0).map(([k,n])=>fmt(n)+' '+k).join(' · ');
 const awardList=selfAwards(a);
 const cloud=a.style.wordCloud||[];
 const ph=a.style.phrases||{bi:[],tri:[]};
 const sig=a.signature||[];
 const phraseRows=pick=>pick.slice(0,5).map(([text,c])=>'<div class="rp-row"><b dir="auto">'+esc(text)+'</b><span>'+fmt(c)+'×</span></div>').join('')||'<small>Henüz yeterli veri yok.</small>';
 const wordsSection=!podiumMasked&&(cloud.length>=4||ph.bi.length||ph.tri.length||sig.length)?
   section('Kelimeler',
     '<div class="report-words">'+
       (cloud.length>=4?'<div class="report-cloud"><h4>Kelime bulutu</h4>'+cloudWordsHtml(a.style,false,28,true)+'</div>':'')+
       ((ph.bi.length||ph.tri.length)?'<div class="report-phrases"><h4>Sık kullanılan ifadeler</h4><div class="report-phrase-cols"><div><div class="rp-head">İkili ifadeler</div>'+phraseRows(ph.bi)+'</div><div><div class="rp-head">Üçlü ifadeler</div>'+phraseRows(ph.tri)+'</div></div></div>':'')+
       (sig.length?'<div class="report-signature"><h4>İmza kelimelerin</h4><div class="sig-chips">'+sig.map(x=>'<span><bdi>'+esc(x.word)+'</bdi><small>'+fmt(x.count)+'×</small></span>').join('')+'</div></div>':'')+
     '</div>'+
     '<details><summary>Kelimeler ve unvanlar nasıl belirleniyor?</summary><p>Tek kelimeler ve ikili/üçlü ifadeler her mesajın içinde yan yana geçen kelimelerden sayılır. Bağlaçlar ve dolgu kelimeleri listelerden çıkarılır. İmza kelimeler, bir kişinin diğerlerine göre belirgin biçimde daha sık kullandığı kelimelerdir.</p><p>Unvanlar; çift mesaj, hızlı mesaj serisi, emoji, GIF ve çıkartma, gece yazışması, uzun sessizlik ve grup payı ölçümlerine göre verilir. Eşiği dolduracak verisi olmayan unvanlar gösterilmez.</p></details>'
   ):'';
 $('report-body').innerHTML=
   '<div class="report-columns">'+
   section('Sohbetler · '+fmt(a.chatCount),podium+
     line('Bire bir',count(directMsgs))+line('Gruplar',count(groupMsgs))+
     (a.groupRole?line('Grup içi rol',esc(groupRoleInfo(a.groupRole,a.personal).title)):''))+
   section('Yazışma tarzı',line('Sohbet kimliği',esc(archetypeOf(a).title))+
     (awardList.length?line('Unvanlar',awardList.map(aw=>aw.icon+' '+esc(aw.title)).join(' · ')):'')+
     line('Metin mesajı',fmt(st.textMsgs))+line('Toplam kelime',fmt(st.totalWords))+
     (!podiumMasked&&st.topWords?.length?line('En sık geçen kelime','<bdi>'+esc(st.topWords[0][0])+'</bdi> · '+fmt(st.topWords[0][1])+' kez'):'')+
     (st.textMsgs?line('Mesaj başına',decFmt.format(st.avgWords)+' kelime')+line('Soru içeren',count(st.questionCount)+' · %'+st.questionPct):'')+
     line('Medya',count(st.mediaCount)+' · %'+st.mediaPct)+
     (mediaBreak?line('Medya dağılımı',mediaBreak):'')+
     (st.curiousChat&&!podiumMasked?line('Soru oranı en yüksek',name(st.curiousChat.label)+'%'+st.curiousChat.rate):''))+
   '</div>'+wordsSection+
   (a.faces.length?section('Emojiler','<p>'+fmt(a.emojiTypes)+' farklı emoji, toplam '+fmt(a.emojiTotal)+' kullanım.</p><div class="report-faces">'+
     a.faces.map(([face,n])=>'<div><span>'+esc(face)+'</span><b>'+fmt(n)+'</b></div>').join('')+'</div>'):'')+
   ((ix.totalStarters||ix.replyCount||session)?section('Sohbet temposu',
     (ix.totalStarters?line(a.personal?'İlk mesajı sen yazdın':'En sık ilk yazan',(a.personal?'':name(ix.topStarter.name))+fmt(a.personal?ix.myStarters:ix.topStarter.count)+' / '+fmt(ix.totalStarters)+' kez'):'')+
     (ix.replyCount?line('Medyan yanıt süresi',esc(formatDuration(ix.replyMedianMin))+' · '+fmt(ix.replyCount)+' yanıt'):'')+
     (session?line('En uzun oturum',name(session.chat)+fullDate(session.day)+' · '+formatDuration(session.minutes)+' · '+count(session.msgs)):'')+
     '<details><summary>Nasıl hesaplanıyor?</summary><p>En az iki kişinin yazdığı sohbetlerde ilk kayıt ve en az 1 saatlik aradan sonraki ilk mesaj başlangıç sayılır. Gönderen 1 saat dolmadan değişirse aradaki süre yanıt süresidir. Medyan, sürelerin ortasındaki değerdir.</p><p>Oturumda iki mesaj arasındaki ara en fazla 10 dakikadır. Kişi seçtiysen katıldığı oturumdaki herkesin mesajları oturum toplamına dahildir.</p></details>'):'')+
   '<p class="report-note">İlk mesaj '+fullDate(a.firstDay)+' · Son mesaj '+fullDate(a.lastDay)+'</p>';
 for(const b of document.querySelectorAll('[data-chart]'))b.onclick=()=>{chartMode=b.dataset.chart;drawChart();};
 hydratePortraits($('report-body'));
 for(const b of document.querySelectorAll('.report-duo-btn'))b.onclick=()=>{
   const item=a.podium[Number(b.dataset.duoIdx)];
   if(item)openDuoChat(item);
 };
 $('chart-year').onchange=e=>{chartYear=+e.target.value;drawChart();};
 drawChart();
}
function openReport(){
 if(!model)return;
 toggleHold(true);
 chartMode='hours';
 chartYear=model.busiestMonth.year;
 renderReport();
 $('report').showModal();
 $('report').scrollTop=0;
}
$('details-btn').onclick=$('details-final').onclick=openReport;
$('report').onclose=()=>{
 if($('report').open)return;
 for(const id of ['report-body','report-chart','report-activity','report-totals','report-summary','report-period','chart-readout','chart-year'])$(id).replaceChildren();
};
