'use strict';
const POSTER_THEMES={
 purple:{bg:'#b79aff',ray:'#9e78fc',ink:'#1a102b',headBg:'#1a102b',headBrand:'#ceff45',headPeriod:'#ffffff',footBg:'#1a102b',footInk:'#ffffff',subInk:'#1a102b',tileInk:'#1a102b',tiles:['#d3ff57','#ff99ca','#ff994f','#dbccff','#96ddff','#ffe15c']},
 night:{bg:'#181427',ray:'#282047',ink:'#fbfaff',headBg:'#cbff4c',headBrand:'#14101d',headPeriod:'#14101d',footBg:'#2b224a',footInk:'#cbff4c',subInk:'#d5ccf2',tileInk:'#fbfaff',tiles:['#2c2448','#31264f','#292142','#332854','#2c254a','#2f254c']},
 coral:{bg:'#ff9eb8',ray:'#f56c96',ink:'#380e22',headBg:'#380e22',headBrand:'#ffe15c',headPeriod:'#ffffff',footBg:'#380e22',footInk:'#ffffff',subInk:'#380e22',tileInk:'#380e22',tiles:['#ffe15c','#ffd1e0','#ffb48c','#e3ccff','#b3ebff','#d3ff57']},
 mint:{bg:'#82f4ca',ray:'#39d49d',ink:'#0b2d22',headBg:'#0b2d22',headBrand:'#cbff4c',headPeriod:'#ffffff',footBg:'#0b2d22',footInk:'#ffffff',subInk:'#0b2d22',tileInk:'#0b2d22',tiles:['#d3ff57','#ffadc9','#ffbe85','#d2c2ff','#a6e3ff','#ffe878']}
};
const CARD_PALETTES={
 cover:{bg:'#b395ff',ray:'#9772ff',ink:'#1a102b',chip:'#ffffff80',accent:'#1a102b',barPeak:'#5612e0',brand:'#1a102b'},
 rose:{bg:'#ff90c7',ray:'#fa4393',ink:'#390f2a',chip:'#ffffff78',accent:'#390f2a',barPeak:'#6e0b4e',brand:'#390f2a'},
 duo:{bg:'#ffb97d',ray:'#ff8647',ink:'#341509',chip:'#ffffff80',accent:'#341509',barPeak:'#8a2c08',brand:'#341509'},
 indigo:{bg:'#a6adff',ray:'#7782ff',ink:'#13163b',chip:'#ffffff88',accent:'#4f28ff',barPeak:'#4f28ff',brand:'#13163b'},
 split:{bg:'#d6a6ff',ray:'#a467ff',ink:'#251142',chip:'#ffffff7c',accent:'#251142',barPeak:'#5612e0',brand:'#251142'},
 blue:{bg:'#96ddff',ray:'#60c0fc',ink:'#102343',chip:'#ffffff80',accent:'#102343',barPeak:'#5612e0',brand:'#102343'},
 mint:{bg:'#82f4ca',ray:'#30d69a',ink:'#0b2d22',chip:'#ffffff7a',accent:'#0b2d22',barPeak:'#5612e0',brand:'#0b2d22'},
 evo:{bg:'#b8dcff',ray:'#69adff',ink:'#0f2247',chip:'#ffffff84',accent:'#0f2247',barPeak:'#1d4ed8',brand:'#0f2247'},
 daily:{bg:'#ffa4a8',ray:'#f76270',ink:'#360f19',chip:'#ffffff84',accent:'#360f19',barPeak:'#7c1028',brand:'#360f19'},
 calm:{bg:'#a6e8e3',ray:'#4cc7bf',ink:'#0a2c2e',chip:'#ffffff84',accent:'#0a2c2e',barPeak:'#0f6368',brand:'#0a2c2e'},
 gold:{bg:'#ffe15c',ray:'#f1b418',ink:'#2b1a06',chip:'#ffffff88',accent:'#2b1a06',barPeak:'#8a4b00',brand:'#2b1a06'},
 'group-role':{bg:'#cab8ff',ray:'#8f72ff',ink:'#1c1140',chip:'#ffffff84',accent:'#1c1140',barPeak:'#4f28ff',brand:'#1c1140'},
 peach:{bg:'#ffaf96',ray:'#ff7050',ink:'#361313',chip:'#ffffff80',accent:'#361313',barPeak:'#8a1c1c',brand:'#361313'},
 'word-card':{bg:'#291449',ray:'#5c3593',ink:'#fdf6ff',chip:'#ffffff22',accent:'#c8fb58',barPeak:'#cbff4c',brand:'#ffffff',dark:true},
 'media-card':{bg:'#ffd4f0',ray:'#f584cf',ink:'#3a0e2e',chip:'#ffffff86',accent:'#3a0e2e',barPeak:'#8a1468',brand:'#3a0e2e'},
 lime:{bg:'#d3ff57',ray:'#b0e429',ink:'#242114',chip:'#ffffff82',accent:'#242114',barPeak:'#242114',brand:'#242114'},
 archetype:{bg:'#1c1532',ray:'#342263',ink:'#fbfaff',chip:'#ffffff1c',accent:'#cbff4c',barPeak:'#cbff4c',brand:'#cbff4c',dark:true},
 phrases:{bg:'#ffb16b',ray:'#ff7d4d',ink:'#341408',chip:'#ffffff80',accent:'#341408',barPeak:'#8a2c08',brand:'#341408'},
 cloud:{bg:'#15264e',ray:'#28458c',ink:'#f6f9ff',chip:'#ffffff12',accent:'#8deaff',barPeak:'#8deaff',brand:'#f6f9ff',dark:true},
 signature:{bg:'#f1b8ff',ray:'#cf7bf0',ink:'#351043',chip:'#ffffff80',accent:'#351043',barPeak:'#6b1c9e',brand:'#351043'},
 awards:{bg:'#ffd24a',ray:'#ff9a2e',ink:'#2c1604',chip:'#ffffff86',accent:'#2c1604',barPeak:'#8a4500',brand:'#2c1604'}
};
function wrapCanvasText(g,str,maxW,size){
 const words=String(str||'').trim().split(/\s+/).filter(Boolean);
 if(!words.length)return [];
 const lines=[]; let cur=words[0];
 const widthOf=s=>{
   const m=g.measureText?.(s);
   return m&&typeof m.width==='number'?m.width:s.length*size*0.54;
 };
 for(let i=1;i<words.length;i++){
   const next=cur+' '+words[i];
   if(widthOf(next)<=maxW)cur=next;
   else{lines.push(cur);cur=words[i];}
 }
 lines.push(cur);
 return lines;
}
// Wrap at startSize, shrink stepwise until it fits maxLines (down to minSize), then ellipsize the last allowed line.
function fitCanvasText(g,str,maxW,startSize,maxLines,minSize,weight=850){
 const setFont=sz=>{
  g.font=weight+' '+sz+'px Outfit, Arial, sans-serif';
  if('letterSpacing'in g)g.letterSpacing=-(sz*.022)+'px';
 };
 const widthOf=s=>{
  const m=g.measureText?.(s);
  return m&&typeof m.width==='number'?m.width:s.length*startSize*0.54;
 };
 let size=startSize,lines=[];
 for(;;){
  setFont(size);
  lines=wrapCanvasText(g,String(str||''),maxW,size);
  if(lines.length<=maxLines||size<=minSize)break;
  size=Math.max(minSize,size-2);
 }
 if(lines.length>maxLines){
  lines=lines.slice(0,maxLines);
  let last=lines[maxLines-1];
  setFont(size);
  while(last.length>1&&widthOf(last+'…')>maxW)last=last.slice(0,-1).replace(/\s+$/,'');
  lines[maxLines-1]=last+'…';
 }
 return {size,lines};
}
function paintRays(g,bg,ray){
 g.fillStyle=bg;g.fillRect(0,0,1080,1920);
 g.fillStyle=ray;
 for(let i=0;i<18;i++){
   g.save();g.translate(540,1330);g.rotate(Math.PI*i/9);
   g.beginPath();g.moveTo(0,0);g.lineTo(0,1800);g.lineTo(300,1800);g.fill();g.restore();
 }
}
// Render a 9:16 summary poster. Main summary is strictly numeric (no chat or sender names).
function paintPoster(data,theme){
 const activeTheme=theme||(typeof posterTheme==='string'?posterTheme:'purple');
 const th=POSTER_THEMES[activeTheme]||POSTER_THEMES.purple;
 const c=document.createElement('canvas');
 c.width=1080;c.height=1920;
 const g=c.getContext('2d');
 paintRays(g,th.bg,th.ray);
 function text(s,x,y,size,weight=750,color=th.ink,limit=960,align='center'){
   g.fillStyle=color;g.font=weight+' '+size+'px Outfit, Arial, sans-serif';
   if('letterSpacing'in g)g.letterSpacing=-(size*.025)+'px';
   g.textAlign=align;g.fillText(String(s),x,y,limit);
 }
 function box(x,y,w,h,r,color){
   g.fillStyle=color;g.beginPath();g.roundRect(x,y,w,h,r);g.fill();
 }
 box(66,72,948,125,64,th.headBg);
 text('goygoy',230,153,64,900,th.headBrand);
 const period=periodText(data);
 if(period.length>6){
   text(period,960,150,40,800,th.headPeriod,560,'right');
 } else {
   text(period,880,153,58,800,th.headPeriod);
 }
 function metric(x,y,num,label,color){
   box(x,y,453,234,50,color);
   text(num,x+226,y+115,86,800,th.tileInk,405);
   text(label,x+226,y+181,40,600,th.tileInk,405);
 }
 if(data.isDuo){
   const masked=typeof podiumMasked==='boolean'&&podiumMasked;
   const pairTitle=masked?'İkili Özet':(data.isGroup?data.label:(data.personal?'Sen × '+data.label:data.label));
   text(pairTitle,540,344,70,800,th.ink,920);
   text(fmt(data.total),540,569,215,850,th.ink,940);
   text('mesaj birlikte',540,661,76,750,th.subInk);
   duoMetrics(data).forEach(([value,label],i)=>metric(i%2?560:67,743+263*Math.floor(i/2),value,label,th.tiles[i]));
   box(67,1550,946,145,72,th.footBg);
   text('Goygoy İkili Özet',540,1644,54,750,th.footInk,870);
   text(data.demo?'WhatsApp ikili özet  ·  Örnek veriler':'WhatsApp ikili özet',540,1820,44,700,th.subInk);
   return c;
 }
 text(data.total<5?'Sohbet özeti':archetypeOf(data).title,540,344,72,800,th.ink,920);
 text(fmt(data.total),540,569,225,850,th.ink,940);
 text('mesaj',540,661,80,750,th.subInk);
 const ix=data.interactions;
 const fourthVal=ix&&ix.replyMedianMin!==null?formatDuration(ix.replyMedianMin):activeAverage(data);
 const fourthLbl=ix&&ix.replyMedianMin!==null?'medyan yanıt':'günlük ort.';
 metric(67,743,fmt(data.chatCount),'sohbet',th.tiles[0]);
 metric(560,743,fmt(data.days),'aktif gün',th.tiles[1]);
 metric(67,1006,pad(data.peakHour),'en yoğun saat',th.tiles[2]);
 metric(560,1006,fourthVal,fourthLbl,th.tiles[3]);
 metric(67,1269,fmt(data.style.totalWords),'kelime',th.tiles[4]);
 metric(560,1269,fmt(data.emojiTotal),'emoji',th.tiles[5]);
 box(67,1550,946,145,72,th.footBg);
 text('En yoğun ay · '+monthName(data.busiestMonth),540,1644,54,700,th.footInk,870);
 text(data.demo?'WhatsApp yıl özeti  ·  Örnek veriler':isCustomPeriod(data)?'WhatsApp sohbet özeti':'WhatsApp yıl özeti',540,1820,44,700,th.subInk);
 return c;
}
// Render any individual story card as a 1080x1920 PNG (respecting active mask state via slide.png).
function paintSlideCard(slide,theme){
 if(slide?.png?.isFinal&&typeof model!=='undefined'&&model)return paintPoster(model,theme);
 const meta=slide?.png||{label:slide?.label||'Goygoy',color:slide?.color||'cover',badge:''};
 const baseColor=String(meta.color||slide?.color||'cover').split(' ')[0];
 const pal=CARD_PALETTES[baseColor]||CARD_PALETTES.cover;
 const c=document.createElement('canvas');
 c.width=1080;c.height=1920;
 const g=c.getContext('2d');
 paintRays(g,pal.bg,pal.ray);
 function text(s,x,y,size,weight=750,color=pal.ink,limit=920,align='center'){
   g.fillStyle=color;g.font=weight+' '+size+'px Outfit, Arial, sans-serif';
   if('letterSpacing'in g)g.letterSpacing=-(size*.022)+'px';
   g.textAlign=align;g.fillText(String(s),x,y,limit);
 }
 function box(x,y,w,h,r,color){
   g.fillStyle=color;g.beginPath();g.roundRect(x,y,w,h,r);g.fill();
 }
 // Top brand bar
 box(66,76,948,116,58,pal.dark?'#cbff4c':pal.ink);
 text('goygoy',222,152,58,900,pal.dark?'#14101d':'#cbff4c',320,'center');
 text(meta.badge||'',960,148,40,800,pal.dark?'#14101d':'#ffffff',560,'right');
 // Header text stack
 let y=320;
 if(meta.eyebrow){
   text(meta.eyebrow,540,y,54,750,pal.dark?'#cbff4c':pal.ink,900);
   y+=90;
 }
 if(meta.hero){
   const heroStr=String(meta.hero);
   const isEmoji=heroStr.length<=4&&/\p{Extended_Pictographic}/u.test(heroStr);
   const baseSize=isEmoji?260:heroStr.length<=6?190:heroStr.length<=12?128:heroStr.length<=22?88:72;
   const darkHero=pal.dark&&!isEmoji;
   const fit=isEmoji?{size:baseSize,lines:[heroStr]}:fitCanvasText(g,heroStr,darkHero?840:880,baseSize,2,44,850);
   const heroSize=fit.size, lines=fit.lines;
   if(darkHero){
     const bh=lines.length*(heroSize*1.16)+64;
     box(90,y-heroSize*0.25,900,bh,54,'#cbff4c');
     lines.forEach((ln,i)=>text(ln,540,y+heroSize*0.82+i*(heroSize*1.14),heroSize,850,'#14101d',840));
     y+=bh+48;
   } else {
     lines.forEach((ln,i)=>text(ln,540,y+heroSize*0.86+i*(heroSize*1.12),heroSize,850,pal.ink,900));
     y+=lines.length*(heroSize*1.12)+44;
   }
 }
 if(meta.follow){
   text(meta.follow,540,y+30,62,750,pal.ink,900);
   y+=96;
 }
 if(meta.sub){
   const fit=fitCanvasText(g,String(meta.sub),880,44,3,30,600);
   const subSize=fit.size, lh=Math.round(subSize*1.32);
   fit.lines.forEach((ln,i)=>text(ln,540,y+subSize+i*lh,subSize,600,pal.dark?'#dcd5f2':pal.ink,900));
   y+=fit.lines.length*lh+Math.round(subSize*1.5);
 }
 // Visualization blocks anchored cleanly in the lower half
 if(meta.evoGrid&&meta.evoGrid.length){
   const tones=['#1d4ed8','#7c3aed','#e11d74','#0f766e','#b45309'];
   const items=meta.evoGrid.slice(0,12);
   const legs=meta.evoLegend&&meta.evoLegend.length?meta.evoLegend.slice(0,3):[];
   const hasLegend=legs.length>0;
   const twoCol=items.length>6;
   const cols=twoCol?2:1, rows=Math.ceil(items.length/cols);
   const gapX=24, minGapY=12;
   const cardW=twoCol?456:936, baseCardH=twoCol?148:156, minCardH=118;
   const legendTop=1616, legendH=84;
   let gapY=twoCol?24:28, cardH=baseCardH;
   let totalH=rows*cardH+(rows-1)*gapY;
   const gridTop=y+24, gridBottom=hasLegend?legendTop-36:1700;
   if(gridTop+totalH>gridBottom){
     gapY=minGapY;
     cardH=Math.max(minCardH,Math.min(baseCardH,Math.floor((gridBottom-gridTop-(rows-1)*gapY)/rows)));
     totalH=rows*cardH+(rows-1)*gapY;
   }
   const startY=Math.max(gridTop,Math.min(Math.round((y+gridBottom-totalH)/2),gridBottom-totalH));
   const f=cardH/baseCardH, dy=Math.round(13*f), nameDy=Math.round(14*f);
   const monthSz=Math.round((twoCol?32:38)*f), nameSz=Math.round((twoCol?38:46)*f), countSz=Math.round((twoCol?32:40)*f);
   items.forEach((it,i)=>{
     const r=twoCol?Math.floor(i/2):i, col=twoCol?i%2:0;
     const x=72+col*(cardW+gapX), sy=startY+r*(cardH+gapY);
     const isDom=it.tone===0&&hasLegend;
     box(x,sy,cardW,cardH,38,isDom?'#ffffffd4':'#ffffff96');
     text(it.month,x+28,sy+cardH/2+dy,monthSz,850,'#0f2247a8',twoCol?92:130,'left');
     const dotX=x+(twoCol?122:168), dotY=sy+cardH/2;
     g.fillStyle=tones[it.tone||0]||tones[0];
     g.beginPath();g.arc(dotX,dotY,twoCol?11:13,0,Math.PI*2);g.fill();
     text(it.name,dotX+26,sy+cardH/2+nameDy,nameSz,800,pal.ink,twoCol?205:520,'left');
     text(it.count,x+cardW-24,sy+cardH/2+dy,countSz,800,'#0f2247b8',twoCol?92:180,'right');
   });
   if(hasLegend){
     const lw=Math.floor((936-20*(legs.length-1))/legs.length);
     legs.forEach((lg,i)=>{
       const lx=72+i*(lw+20);
       box(lx,legendTop,lw,legendH,42,'#ffffffa8');
       g.fillStyle=tones[lg.tone||0]||tones[0];
       g.beginPath();g.arc(lx+34,legendTop+42,10,0,Math.PI*2);g.fill();
       text(lg.name+' · '+lg.wins+' ay',lx+56,legendTop+54,30,750,pal.ink,lw-74,'left');
     });
   }
 } else if(meta.list&&meta.list.length){
   const rows=meta.list.slice(0,8);
   const rowH=rows.length>5?112:148;
   const gap=rows.length>5?20:26;
   const totalH=rows.length*rowH+(rows.length-1)*gap;
   let ry=Math.max(y+20,1690-totalH);
   rows.forEach(([name,val],i)=>{
     const first=i===0&&!pal.dark;
     box(76,ry,928,rowH,38,first?'#ffffffc4':pal.chip);
     box(102,ry+(rowH-64)/2,64,64,32,first?pal.ink:'#1a102b24');
     text(String(i+((baseColor==='word-card'||baseColor==='phrases'||baseColor==='signature')?2:1)),134,ry+rowH/2+14,38,850,first?'#cbff4c':pal.ink,56);
     text(name,194,ry+rowH/2+15,44,800,pal.ink,560,'left');
     text(val,968,ry+rowH/2+15,44,850,pal.ink,220,'right');
     ry+=rowH+gap;
   });
 } else if(meta.heatmap){
   const grid=meta.heatmap, pc=meta.peakCell||{};
   let max=1;
   for(let d=0;d<7;d++)for(let s=0;s<4;s++)if(grid[d][s]>max)max=grid[d][s];
   const bx=76, by=1030, bw=928, bh=620;
   box(bx,by,bw,bh,52,pal.chip);
   const colW=100, rowH=108, gx=bx+152, gy=by+110;
   dayShort.forEach((d,i)=>text(d,gx+i*(colW+8)+colW/2,by+76,34,800,pal.ink,96));
   const shades=['#0b2d2214','#0b2d2236','#0b2d2266','#0b2d22a6','#0b2d22e6'];
   for(let s=0;s<4;s++){
     text(slotLabel[s],bx+34,gy+s*(rowH+12)+68,34,800,pal.ink,110,'left');
     for(let d=0;d<7;d++){
       const v=grid[d][s];
       const lvl=v===0?0:Math.min(4,Math.ceil((v/max)*4));
       const isPeak=pc.day===d&&pc.slot===s&&v>0;
       box(gx+d*(colW+8),gy+s*(rowH+12),colW,rowH,20,isPeak?pal.barPeak:shades[lvl]);
     }
   }
 } else if(meta.bars&&meta.bars.length){
   const vals=meta.bars, max=Math.max(1,...vals);
   const bx=82, by=1100, bw=916, bh=480;
   const gap=vals.length>18?8:16;
   const barW=Math.max(10,(bw-gap*(vals.length-1))/vals.length);
   vals.forEach((v,i)=>{
     const h=v?Math.max(14,(v/max)*bh):0;
     if(!h)return;
     box(bx+i*(barW+gap),by+(bh-h),barW,h,Math.min(18,barW/2),v===max?pal.barPeak:pal.ink);
   });
   if(meta.axis&&meta.axis.length===2){
     text(meta.axis[0],bx,by+bh+64,42,800,pal.ink,240,'left');
     text(meta.axis[1],bx+bw,by+bh+64,42,800,pal.ink,240,'right');
   }
 } else if(meta.traits&&meta.traits.length){
   let ty=1210;
   meta.traits.forEach(tr=>{
     box(140,ty,800,114,57,pal.chip);
     text(tr,540,ty+74,46,750,pal.ink,740);
     ty+=140;
   });
 } else if(meta.cloud&&meta.cloud.length){
   const items=meta.cloud.slice(0,24);
   const max=Math.max(1,...items.map(([,n])=>n));
   const colors=pal.dark?['#ffffff','#8deaff','#cbff4c','#ffc2da','#ffe27a']:['#f6f9ff','#235a9e','#1c7a3e','#a12f63','#8a4b00'];
   const boxX=60,boxW=960,maxW=boxW-140;
   const topY=Math.max(y+26,560),bottomY=1716;
   let scale=1,lines=[],totalH=0;
   for(let attempt=0;attempt<5;attempt++){
     const placed=items.map(([w,n])=>({w,size:(48+Math.pow(n/max,0.72)*74)*scale}));
     const space=26*scale;
     const rows=[];let cur=[],curW=0;
     for(const p of placed){
       let psize=Math.round(p.size);
       g.font='800 '+psize+'px Outfit, Arial, sans-serif';
       if('letterSpacing' in g)g.letterSpacing=(-psize*.03)+'px';
       p.wd=g.measureText(p.w).width;
       if(p.wd>maxW){
         p.size*=maxW/p.wd*.96;psize=Math.round(p.size);
         g.font='800 '+psize+'px Outfit, Arial, sans-serif';
         if('letterSpacing' in g)g.letterSpacing=(-psize*.03)+'px';
         p.wd=g.measureText(p.w).width;
       }
       if(cur.length&&curW+space+p.wd>maxW){rows.push({items:cur,w:curW});cur=[];curW=0;}
       if(!cur.length){cur=[p];curW=p.wd;}else{cur.push(p);curW+=space+p.wd;}
     }
     if(cur.length)rows.push({items:cur,w:curW});
     totalH=0;
     for(const r of rows){r.h=Math.max(...r.items.map(p=>p.size))*1.24;totalH+=r.h;}
     if(totalH<=bottomY-topY-150||attempt===4){lines=rows;break;}
     scale*=0.86;
   }
   const panelH=Math.max(360,Math.min(bottomY-topY,totalH+150));
   const panelY=Math.round(topY+Math.max(0,(bottomY-topY-panelH)/2));
   box(boxX,panelY,boxW,panelH,64,pal.dark?'#ffffff12':'#ffffff4d');
   let cy=panelY+(panelH-totalH)/2,ci=0;
   lines.forEach(r=>{
     let cx=540-r.w/2;
     r.items.forEach(p=>{
       const psize=Math.round(p.size);
       g.font='800 '+psize+'px Outfit, Arial, sans-serif';
       if('letterSpacing' in g)g.letterSpacing=(-psize*.03)+'px';
       g.fillStyle=colors[(ci++)%colors.length];
       g.textAlign='left';
       g.fillText(p.w,cx,cy+r.h*.8);
       cx+=p.wd+26*scale;
     });
     cy+=r.h;
   });
   if('letterSpacing' in g)g.letterSpacing='0px';
   g.textAlign='center';
 } else if(meta.signature&&meta.signature.length){
   const list=meta.signature.slice(0,3);
   const topY=Math.max(y+26,650),bottomY=1712,gap=24;
   const cardH=Math.min(310,Math.floor((bottomY-topY-gap*(list.length-1))/list.length));
   const startY=Math.round(topY+(bottomY-topY-(cardH*list.length+gap*(list.length-1)))/2);
   list.forEach((m,idx)=>{
     const sy=startY+idx*(cardH+gap);
     box(66,sy,948,cardH,52,pal.chip);
     text(m.name,122,sy+70,48,850,pal.ink,860,'left');
     const words=(m.words||[]).slice(0,3);
     const colW=Math.floor(900/Math.max(1,words.length));
     words.forEach(([w,c],j)=>{
       const cx=112+j*colW;
       text(w,cx,sy+cardH*0.68,50,850,pal.ink,colW-36,'left');
       text(c,cx,sy+cardH*0.68+46,32,700,pal.ink,colW-36,'left');
     });
   });
   if('letterSpacing' in g)g.letterSpacing='0px';
   g.textAlign='center';
 } else if(meta.awards&&meta.awards.length){
   const list=meta.awards.slice(0,8);
   const topY=Math.max(y+16,470),bottomY=1716,gap=16;
   const rowH=Math.min(meta.awardsSelf?150:146,Math.floor((bottomY-topY-gap*(list.length-1))/list.length));
   const totalH=list.length*rowH+(list.length-1)*gap;
   const startY=Math.round(topY+(bottomY-topY-totalH)/2);
   const tones=['#ffffff','#ffe27a','#cbff4c','#ffb3d9','#8deaff','#ffd0a6'];
   list.forEach((aw,i)=>{
     const sy=startY+i*(rowH+gap);
     box(66,sy,948,rowH,42,pal.chip);
     const r=Math.max(30,Math.round(rowH*0.27));
     const iconX=66+50+r;
     g.fillStyle=tones[i%tones.length];
     g.beginPath();g.arc(iconX,sy+rowH/2,r,0,Math.PI*2);g.fill();
     if('letterSpacing' in g)g.letterSpacing='0px';
     g.font=Math.round(r*1.08)+'px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif';
     g.textAlign='center';g.textBaseline='middle';
     g.fillStyle=pal.ink;
     g.fillText(String(aw.icon||'★'),iconX,sy+rowH/2+2);
     g.textBaseline='alphabetic';
     const x=66+50+r*2+28;
     const winner=!meta.awardsSelf&&aw.winner;
     const titleLimit=winner?Math.max(280,960-x-300):960-x;
     const titleSize=Math.min(42,Math.round(rowH*0.31));
     const noteSize=Math.min(34,Math.round(rowH*0.24));
     text(aw.title,x,sy+rowH*0.46,titleSize,850,pal.ink,titleLimit,'left');
     text(aw.note||'',x,sy+rowH*0.8,noteSize,650,pal.ink,titleLimit,'left');
     if(winner)text(aw.winner,966,sy+rowH*0.6,titleSize,850,pal.ink,290,'right');
   });
   g.textAlign='center';
 } else if(meta.stats&&meta.stats.length){
   const items=meta.stats.slice(0,4);
   const cols=items.length===1?1:2;
   const w=cols===1?928:448, h=244, gap=32;
   const rows=Math.ceil(items.length/cols);
   const startY=1660-(rows*h+(rows-1)*gap);
   items.forEach(([val,lbl],i)=>{
     const r=Math.floor(i/cols), col=i%cols;
     const x=76+col*(w+gap), sy=startY+r*(h+gap);
     box(x,sy,w,h,48,pal.chip);
     text(val,x+w/2,sy+122,82,850,pal.ink,w-60);
     text(lbl,x+w/2,sy+190,40,700,pal.ink,w-60);
   });
 }
 if(baseColor==='media-card'&&!podiumMasked){
   const stage=$('live').querySelector('.reaction-stage');
   const src=stage?.querySelector('canvas, .reaction-full:not(.loading):not([hidden])')||stage?.querySelector('.reaction-thumb');
   const w=src?.videoWidth||src?.naturalWidth||src?.width;
   const h=src?.videoHeight||src?.naturalHeight||src?.height;
   if(w&&h&&src.complete!==false){
     const room=(meta.stats.length>2?1080:1360)-y;
     const scale=Math.min(860/w,room/h);
     if(scale>0){
       const width=w*scale,height=h*scale,top=y+(room-height)/2;
       box(520-width/2,top-20,width+40,height+40,24,'#fff7ed');
       g.drawImage(src,540-width/2,top,width,height);
     }
   }
 }
 if(baseColor==='cover'){
   const mascot=$('live').querySelector('.mascot');
   if(mascot?.naturalWidth)g.drawImage(mascot,180,920,720,720*mascot.naturalHeight/mascot.naturalWidth);
 }
 text('goygoy  ·  WhatsApp özeti',540,1836,42,700,pal.dark?'#c9beec':pal.ink);
 return c;
}
async function downloadCanvas(c,filename,sharing,shareTitle,okMsg){
 if(window.GoygoyAndroid)return window.GoygoyAndroid.save(c,sharing,okMsg,filename);
 const b=await new Promise(resolve=>c.toBlob(resolve,'image/png'));
 if(!b)throw Error();
 const file=new File([b],filename,{type:'image/png'});
 if(sharing&&navigator.canShare?.({files:[file]})){
   await navigator.share({files:[file],title:shareTitle});return;
 }
 const a=document.createElement('a');a.href=URL.createObjectURL(file);a.download=file.name;
 document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
 $('feedback').textContent=sharing?'Paylaşım desteklenmedi. Kartı indirip paylaşabilirsin.':okMsg;
}
async function sendCard(sharing){
 const data=model;
 if(!data)return;
 try{
   const c=paintPoster(data,posterTheme);
   const tag=isCustomPeriod(data)&&data.fromDay!==null&&data.toDay!==null?Goygoy.fromDayNum(data.fromDay)+'_'+Goygoy.fromDayNum(data.toDay):String(data.year);
   const prefix=data.isDuo?'Goygoy-ikili-':'Goygoy-';
   const msg=data.isDuo?'İkili özet kartın indirildi.':'İsim ve mesaj metni içermeyen kartın hazır.';
   await downloadCanvas(c,prefix+tag+(data.demo?'-demo':'')+'.png',sharing,'Goygoy · '+periodText(data),msg);
 }catch(e){if(e.name!=='AbortError')$('feedback').textContent=sharing?'Paylaşım açılamadı. Kartı indirip paylaşabilirsin.':'Kart oluşturulamadı. Güncel bir tarayıcıyla tekrar dene.';}
}
async function sendSlideCard(){
 if(!model||!stories||!stories[index])return;
 try{
   const slide=stories[index];
   const c=paintSlideCard(slide,posterTheme);
   const trMap={ç:'c',ğ:'g',ı:'i',ö:'o',ş:'s',ü:'u'};
   const slug=String(slide.label||'kart').toLocaleLowerCase('tr').replace(/[çğıöşü]/g,ch=>trMap[ch]||ch).replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')||'kart';
   await downloadCanvas(c,'Goygoy-'+slug+'.png',false,'Goygoy · '+slide.label,'Kart Story PNG olarak indirildi.');
 }catch(e){if(e.name!=='AbortError')$('feedback').textContent='Kart oluşturulamadı. Güncel bir tarayıcıyla tekrar dene.';}
}
$('download').onclick=()=>sendCard(false);
$('share').onclick=()=>sendCard(true);
$('shot-card').onclick=()=>sendSlideCard();
