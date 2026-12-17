/* Goygoy. All input is parsed in memory. No message bodies leave this parser. */
'use strict';
function createGoygoy() {
  const LIMIT = 40 * 1024 * 1024;
  const STARTER_GAP_MIN = 60, SESSION_GAP_MIN = 10;
  const DOUBLE_TEXT_GAP_MIN = 5, BURST_GAP_MIN = 2, BURST_MIN_MSGS = 4;
  const NGRAM_MAX_WORD = 24, NGRAM_MAX_LEN = 48;
  const emoji = /(?:\p{Regional_Indicator}{2}|[#*0-9]\uFE0F?\u20E3|\p{Extended_Pictographic}(?:\uFE0F|\uFE0E)?\p{Emoji_Modifier}?(?:\u200D\p{Extended_Pictographic}(?:\uFE0F|\uFE0E)?\p{Emoji_Modifier}?)*)/gu;
  const stamp = /^\s*\[?(\d{1,4})[./-](\d{1,2})[./-](\d{1,4})(?:,|\s)+(?:(ÖÖ|ÖS|[AP]\.?M\.?)\s*)?(\d{1,2})[:.](\d{2})(?:[:.]\d{2})?\s*(ÖÖ|ÖS|[AP]\.?M\.?)?\s*\]?\s*(?:[-–—]\s*)?(.*)$/i;
  const replaceMark = /[\u0000\u200b\u200e\u200f\u202a-\u202e\u2066-\u2069\uFEFF]/g;
  const mediaRe = /^(?:<)?(?:medya dahil edilmedi|media omitted|medya|görüntü dahil edilmedi|fotoğraf|video dahil edilmedi|video|ses dahil edilmedi|sesli mesaj|çıkartma dahil edilmedi|çıkartma|belge dahil edilmedi|gif dahil edilmedi|gif|image omitted|video omitted|audio omitted|sticker omitted|document omitted|gif omitted|contact card omitted|kartvizit dahil edilmedi|konum dahil edilmedi)(?:>)?$/i;
  const urlRe = /(?:https?:\/\/|www\.)\S+|(?<!\S)[^\s@]+@[^\s@]+\.[^\s@]+/gi;
  const exportNote = /^(?:<)?(?:bu mesaj silindi|bu mesajı sildiniz|bu mesajı sildin|this message was deleted|you deleted this message|this message was edited|bu mesaj düzenlendi)(?:>)?[.!]?$/iu;
  const editSuffix = /\s*<\s*(?:bu mesaj düzenlendi|this message was edited|edited)\s*>\s*$/iu;
  // Turkish yes/no question clitics preceded by a word (e.g. "geliyor musun", "olur mu", "var mı", "tamam mı")
  const trCliticQ = /\p{L}+\s+(?:m[ıiuü](?:y[ıiuü]m|s[ıiuü]n|y[ıiuü]z|s[ıiuü]n[ıiuü]z|lar|ler|d[ıiuü]r|yd[ıiuü]|ym[ıiuü]ş)?)(?![\p{L}\p{N}])/iu;
  // Clear Turkish interrogative starters / phrases (avoids non-question exclamations like "ne güzel")
  const trStartQ = /^(?:naber|ne\s+haber|nasılsın|nasılsınız|napıyorsun|napıyon|napıyosun|napıon|ne\s+yapıyorsun|ne\s+yapıyon|noldu|ne\s+oldu|nerdesin|neredesin|neredeydin|nereye|nerede|nerde|nereden|nerden|ne\s+zaman|saat\s+kaç|saat\s+kaçta|kaçta|kaça|kaç\s+kişi|kaç\s+lira|kaç\s+tl|hangisi|hangi\s+\p{L}+|neden|niye|niçin|acaba|kim\s+\p{L}+|kiminle|kime|kimi)(?![\p{L}\p{N}])/iu;
  const trPhraseQ = /(?<![\p{L}\p{N}])(?:naber|ne\s+haber|nasılsın|nasılsınız|napıyorsun|napıyon|nerdesin|neredesin|ne\s+zaman|saat\s+kaçta|olur\s+mu|var\s+mı|yok\s+mu|tamam\s+mı|müsait\s+misin|gelecek\s+misin|geliyor\s+musun)(?![\p{L}\p{N}])/iu;
  const fmt = new Intl.NumberFormat('tr-TR');
  const inc = (m,k,by=1) => m.set(k,(m.get(k)||0)+by);
  const blank = () => ({total:0, hours:Array(24).fill(0),months:Array(12).fill(0), days:new Map(),faces:new Map(),daily:new Map()});
  const peak = a => a.indexOf(Math.max(...a));
  // The native bridge serializes Go maps in key order, while JS Maps keep
  // insertion order. Resolve tied counts the same way on every device.
  const compareKey = (a,b) => a===b ? 0 : a<b ? -1 : 1;
  const rank = m => [...m].sort((a,b)=>b[1]-a[1]||compareKey(a[0],b[0]));

  function medianFromBins(bins) {
    let total=0;
    for(let i=0;i<bins.length;i++) total+=bins[i];
    if(!total) return null;
    const lo=Math.ceil(total/2), hi=Math.floor(total/2)+1;
    let acc=0, vLo=null, vHi=null;
    for(let i=0;i<bins.length;i++){
      acc+=bins[i];
      if(vLo===null && acc>=lo) vLo=i;
      if(acc>=hi){vHi=i;break;}
    }
    return Math.round((vLo+(vHi===null?vLo:vHi))/2);
  }
  function classifyMedia(s) {
    const t=s.trim();
    if(!t) return null;
    if(!mediaRe.test(t) && !attachment(t)) return null;
    if(/\.(?:webp|was)\b/i.test(t)) return 'sticker';
    if(/gif|\.gif\b/i.test(t)) return 'gif';
    if(/çıkartma|sticker|\.webp\b/i.test(t)) return 'sticker';
    if(/ses|audio|\.(?:opus|ogg|m4a|mp3|wav)\b/i.test(t)) return 'audio';
    if(/görüntü|fotoğraf|image|\.(?:jpg|jpeg|png)\b/i.test(t)) return 'image';
    if(/video|\.(?:mp4|mov)\b/i.test(t)) return 'video';
    return 'other';
  }
  function isQuestionText(s) {
    if(!s) return false;
    const clean=s.replace(urlRe,' ').trim();
    if(!clean) return false;
    if(clean.includes('?')) return true;
    if(clean.length>220) return false;
    const low=clean.normalize('NFC').replace(/’/g,"'").toLocaleLowerCase('tr');
    return trCliticQ.test(low) || trStartQ.test(low) || trPhraseQ.test(low);
  }
  function countWords(s,day,authored=true){
    let count=0;
    for(const part of s.split(urlRe)){
      let previous='',pair='';
      const tokens=part.match(/[\p{L}\p{N}][\p{L}\p{M}\p{N}]*(?:['’][\p{L}\p{M}\p{N}]+)*/gu)||[];
      count+=tokens.length;
      if(!authored)continue;
      for(const token of tokens){
        // Dropped tokens also terminate a phrase: "kahve 2 lira" is not "kahve lira".
        if(token.length>64 || /\p{N}/u.test(token)){previous=pair='';continue;}
        const word=token.normalize('NFC').replace(/’/g,"'").toLocaleLowerCase('tr');
        inc(day.words??=new Map(),word);
        if(word.length<2||word.length>NGRAM_MAX_WORD){previous=pair='';continue;}
        if(pair&&pair.length+1+word.length<=NGRAM_MAX_LEN)inc(day.tg??=new Map(),pair+' '+word);
        pair=previous?previous+' '+word:'';
        if(pair&&pair.length<=NGRAM_MAX_LEN)inc(day.bg??=new Map(),pair);
        previous=word;
      }
    }
    return count;
  }
  const STOP_WORDS=new Set((
    'de da ve ki ile için gibi kadar göre ama fakat lakin ancak çünkü eğer ya yada veya hem ise diye karşı doğru üzere rağmen dolayı sonra önce beri bile sadece yalnız hatta oysa halbuki meğer zaten hani işte yani falan filan fln '+
    'mi mı mu mü misin mısın musun müsün miyiz mıyız muyuz müyüz miyim mıyım muyum müyüm midir mıdır mudur müdür ne nasıl neden niye niçin hangi kim kime kimi kimin nerede nerde nereye nereden nerden kaç acaba '+
    'ben sen biz siz onlar beni seni bizi sizi bana sana bize size bende sende bizde sizde benden senden benim senin bizim sizin onun ona onu onda ondan bu şu bunlar şunlar bunu şunu buna şuna bunda şunda bundan şundan bunun şunun '+
    'burada burda şurada şurda orada orda buraya oraya böyle şöyle öyle kendi kendim kendin kendisi hep hepsi her herkes hiç hiçbir bazı biri birisi birkaç biraz bir bi tüm bütün diğer başka aynı şey şeyi şeyler '+
    'daha çok en az pek gayet oldukça artık henüz hala hâlâ şimdi zaman kez kere defa var yok değil olan olarak oldu olur olsun olmuş oluyor olacak '+
    'aa ee oo uu ha he hm mm of ay oy eh uh ah oh '+
    'the and for that this with you are was were have has had not but from they your all can will just like what when where who how why to of in is it on at by an as be or if so do my me we us she him her '+
    'medya dahil edilmedi omitted silindi image video audio sticker document attached file dosya ekli mesaj mesajı'
  ).split(' '));
  function wordLeaders(words,limit=5){
    function rankPool(filterStops){
      const top=[];
      const collator=new Intl.Collator('tr');
      for(const item of words){
        if(filterStops&&(item[0].length<2||STOP_WORDS.has(item[0])))continue;
        if(top.length===limit&&top[limit-1][1]>item[1])continue;
        const i=top.findIndex(([w,n])=>item[1]>n||(item[1]===n&&collator.compare(item[0],w)<0));
        if(i!==-1)top.splice(i,0,item);
        else top.push(item);
        if(top.length>limit)top.pop();
      }
      return top;
    }
    const clean=rankPool(true);
    return clean.length?clean:rankPool(false);
  }
  function phraseLeaders(bigrams,trigrams,limit=6){
    const collator=new Intl.Collator('tr');
    const pick=map=>{
      const top=[];
      for(const item of map){
        if(item[0].split(' ').every(w=>STOP_WORDS.has(w)))continue;
        if(top.length===limit&&top[limit-1][1]>item[1])continue;
        const i=top.findIndex(([w,n])=>item[1]>n||(item[1]===n&&collator.compare(item[0],w)<0));
        if(i!==-1)top.splice(i,0,item);
        else top.push(item);
        if(top.length>limit)top.pop();
      }
      return top;
    };
    return {bi:pick(bigrams),tri:pick(trigrams)};
  }
  const trCollator=new Intl.Collator('tr');
  function mapSizeTotal(map){let n=0;if(map)for(const v of map.values())n+=v;return n;}
  // Words a person uses disproportionately more often than everyone else (log-odds with Laplace smoothing).
  function signatureWords(myWords,allWords,myTotal,allTotal,limit=5){
    const otherTotal=allTotal-myTotal;
    if(!myWords||!allWords||myTotal<=0||otherTotal<=0)return [];
    const top=[];
    for(const [word,c] of myWords){
      if(c<2||word.length<3||STOP_WORDS.has(word))continue;
      const co=(allWords.get(word)||0)-c;
      if(co<0||c*otherTotal<=co*myTotal)continue;
      const score=Math.log((c+0.5)/(myTotal-c+0.5))-Math.log((co+0.5)/(otherTotal-co+0.5));
      if(!(score>0))continue;
      if(top.length===limit&&top[limit-1].score>score)continue;
      const i=top.findIndex(x=>score>x.score||(score===x.score&&(c>x.count||(c===x.count&&trCollator.compare(word,x.word)<0))));
      const item={word,count:c,others:co,score};
      if(i!==-1)top.splice(i,0,item);
      else top.push(item);
      if(top.length>limit)top.pop();
    }
    return top;
  }
  function attachment(body){
    const match=body.trim().match(/^(?:<\s*(?:attached|ekli|dosya ekli|dosya eklendi|ekte):\s*([^<>]+)>|(.+?)\s*\((?:dosya ekli|dosya eklendi|file attached|attached)\))$/iu);
    return (match?.[1]||match?.[2])?.trim().split(/[\\/]/).pop();
  }
  function toDayNum(v) {
    if(v===null||v===undefined||v==='')return null;
    if(typeof v==='number'&&Number.isFinite(v))return Math.floor(v);
    const m=String(v).match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if(!m)return null;
    const y=+m[1],mo=+m[2],d=+m[3];
    const dt=new Date(Date.UTC(y,mo-1,d));
    if(dt.getUTCFullYear()!==y||dt.getUTCMonth()!==mo-1||dt.getUTCDate()!==d)return null;
    return Math.floor(dt.getTime()/86400000);
  }
  function fromDayNum(d) {
    const dt=new Date(d*86400000);
    return dt.getUTCFullYear()+'-'+String(dt.getUTCMonth()+1).padStart(2,'0')+'-'+String(dt.getUTCDate()).padStart(2,'0');
  }
  function collectFaces(a,s,dayRec) {
    if (!s) return;
    for(const e of s.matchAll(emoji)) {
      const face = e[0];
      if(face.length <= 48 && (a.faces.size<4096 || a.faces.has(face))) {
        inc(a.faces,face);
        if(dayRec){
          if(!dayRec.f)dayRec.f=new Map();
          inc(dayRec.f,face);
        }
      }
    }
  }
  function cleanLines(input) {
    return input.replace(replaceMark,'').replace(/[\u00a0\u202f]/g,' ').split(/\r\n?|\n/);
  }
  function parse(input,order='auto',range=null) {
    return parseLines(cleanLines(input),order,range);
  }
  function parseMessages(messages) {
    function* lines(){
      for(const message of messages){
        // Each linked-device record has exactly one sender, even when its
        // body contains a pasted chat transcript with a timestamp.
        const [line,...rest]=cleanLines(typeof message==='string'?message:message.line);
        yield {line,media:message.media,authored:message.authored};
        for(const continuation of rest)yield {line:continuation,continuation:true};
      }
    }
    return parseLines(lines(),'dmy',null);
  }
  function parseLines(lines,order,range) {
    const minFilter=range?toDayNum(range.from):null, maxFilter=range?toDayNum(range.to):null;
    let us=order==='mdy', decisive=false;
    if(order==='auto') {
      for(const l of lines){
        const v=l.match(stamp);
        if(!v||v[1].length===4)continue;
        if((+v[1]>12 && +v[1]<=31 && +v[2]<=12) || (+v[2]>12 && +v[2]<=31 && +v[1]<=12)){
          us=+v[2]>12;decisive=true;break;
        }
      }
    }
    const years=new Map(), sessions=[], dailyBest=new Map(), allSenders=new Set();
    let last=null,lastDay=null,lastWasMedia=false,lastHadQ=false,lastAuthored=true;
    let total=0,bad=0,normalDate=false,minDay=Infinity,maxDay=-Infinity;
    let prevTsMin=null, prevSender=null, prevDr=null, curSession=null, burstLen=0, burstDr=null;
    let burstParts=null, burstId=0;

    function closeBurst() {
      if(burstLen>=BURST_MIN_MSGS && burstDr){
        if(burstParts){
          for(const part of burstParts)(part.dr.crossRuns??=[]).push([burstId,part.n]);
          burstId++;
        }else{
          burstDr.bc=(burstDr.bc||0)+1;
          burstDr.cm=(burstDr.cm||0)+burstLen;
        }
      }
      burstLen=0;burstDr=null;burstParts=null;
    }
    function flushSession() {
      if(!curSession) return;
      if(curSession.length>1){
        sessions.push(curSession);
      } else {
        const [part]=curSession;
        if(part.end>part.start){
          if(!dailyBest.has(part.day))dailyBest.set(part.day,new Map());
          const winners=dailyBest.get(part.day);
          for(const person of part.people){
            const old=winners.get(person);
            const delta=old ? (part.end-part.start)-(old.end-old.start) : 1;
            if(delta>0 || (delta===0 && part.msgs>old.msgs))winners.set(person,part);
          }
        }
      }
      curSession=null;
    }

    for(const entry of lines) {
      const l=typeof entry==='string'?entry:entry.line;
      const v=entry.continuation?null:l.match(stamp);
      if(!v){
        if(last){
          collectFaces(last,l,lastDay);
          if(!lastWasMedia && lastDay){
            const t=l.replace(editSuffix,'').trim();
            if(t){
              lastDay.ch+=t.length+1;
              lastDay.w+=countWords(t,lastDay,lastAuthored&&!exportNote.test(t));
              if(!lastHadQ && isQuestionText(t)){lastDay.q++;lastHadQ=true;}
            }
          }
        }
        continue;
      }
      last=null;lastDay=null;lastWasMedia=false;lastHadQ=false;
      const from=v[8].match(/^(.{1,160}?):(?:\s|$)(.*)$/);
      if(!from||!from[1].trim())continue;
      const iso=v[1].length===4;
      if(!iso)normalDate=true;
      let year=+(iso?v[1]:v[3]), month=+(iso||!us?v[2]:v[1]), day=+(iso?v[3]:us?v[2]:v[1]);
      if(year<100)year+=2000;
      let hour=+v[5], minute=+v[6], marker=(v[4]||v[7]||'').toUpperCase().replace(/\./g,'');
      if(marker && (hour===0 || hour>12)){bad++;continue;}
      if(marker)hour=hour%12+(marker==='PM'||marker==='ÖS'?12:0);
      const date=new Date(Date.UTC(year,month-1,day));
      if(year<2009||year>2099||month<1||month>12||!day||date.getUTCMonth()!==month-1||hour>23||minute>59){bad++;continue;}
      const dayNum=+date/86400000;
      const tsMin=dayNum*1440+hour*60+minute;
      const name=from[1].trim();
      allSenders.add(name);

      const inRange=(minFilter===null||dayNum>=minFilter)&&(maxFilter===null||dayNum<=maxFilter);
      if(!inRange){
        flushSession();closeBurst();prevTsMin=null;prevSender=null;prevDr=null;
        continue;
      }
      const gap=prevTsMin!==null && tsMin>=prevTsMin ? tsMin-prevTsMin : null;
      const isStarter=gap===null || gap>=STARTER_GAP_MIN;
      const replyMin=gap!==null && gap<STARTER_GAP_MIN && prevSender!==null && prevSender!==name ? gap : null;

      if(gap===null || gap>SESSION_GAP_MIN)flushSession();
      if(!curSession)curSession=[];
      let part=curSession.at(-1);
      if(!part || part.day!==dayNum){
        part={day:dayNum,start:tsMin,end:tsMin,msgs:0,people:new Set()};
        curSession.push(part);
      }
      part.end=tsMin;
      part.msgs++;
      part.people.add(name);

      const prevWho=prevSender, prevRec=prevDr, prevGap=gap;
      const crossesDay=gap!==null && Math.floor(prevTsMin/1440)<dayNum;
      const continuesPreviousDay=!isStarter && crossesDay;
      prevTsMin=tsMin;
      prevSender=name;

      if(!years.has(year))years.set(year,new Map());
      const y=years.get(year);
      if(!y.has(name)){
        if(y.size>=4000)throw Error('Dosyada çok fazla farklı gönderen var.');
        y.set(name,blank());
      }
      const a=y.get(name);
      a.total++;total++;a.hours[hour]++;a.months[month-1]++;
      inc(a.days,dayNum);
      let dayRec=a.daily.get(dayNum);
      if(!dayRec){
        dayRec={c:0,m:month-1,h:{},f:null,w:0,ch:0,tc:0,me:0,mk:null,q:0,st:0,rb:null};
        a.daily.set(dayNum,dayRec);
      }
      // Conversation rhythm signals: double texts, rapid cascades and who ends a long silence.
      if(crossesDay){
        if((prevWho===name&&prevGap<=DOUBLE_TEXT_GAP_MIN)||prevGap>=STARTER_GAP_MIN)
          prevRec.nextEdge=[dayNum,prevGap];
      }else if(prevGap!==null){
        if(prevWho===name&&prevGap<=DOUBLE_TEXT_GAP_MIN&&prevRec)prevRec.dt=(prevRec.dt||0)+1;
        if(prevGap>=STARTER_GAP_MIN&&prevRec){
          prevRec.en=(prevRec.en||0)+1;
          if(prevGap>(prevRec.em||0))prevRec.em=prevGap;
        }
      }
      if(prevGap!==null&&prevWho===name&&prevGap<=BURST_GAP_MIN){
        if(crossesDay){
          burstParts??=[{dr:burstDr,n:burstLen}];
          burstParts.push({dr:dayRec,n:0});
        }
        if(burstParts)burstParts.at(-1).n++;
        burstLen++;burstDr=dayRec;
      }
      else{closeBurst();burstLen=1;burstDr=dayRec;}
      prevDr=dayRec;
      dayRec.c++;
      dayRec.h[hour]=(dayRec.h[hour]||0)+1;
      if(isStarter)dayRec.st++;
      if(continuesPreviousDay)dayRec.carry={replyMin};
      if(replyMin!==null){
        if(!dayRec.rb)dayRec.rb={};
        dayRec.rb[replyMin]=(dayRec.rb[replyMin]||0)+1;
      }

      const body=(from[2]||'').replace(editSuffix,'');
      lastAuthored=entry.authored!==false&&!exportNote.test(body.trim());
      const media=entry.media;
      // Structured bridge/Android records carry media:null for plain text, so a
      // message that only says "GIF" or "video" is not mistaken for an attachment.
      const mediaKind=media?.kind||(media===null?null:classifyMedia(body));
      if(mediaKind){
        const filename=!media&&(mediaKind==='gif'||mediaKind==='sticker')?attachment(body):null;
        if(media?.id)inc(dayRec.mediaIds??=new Map(),media.id);
        else if(filename)inc(dayRec.files??=new Map(),filename);
        dayRec.me++;
        if(!dayRec.mk)dayRec.mk={};
        dayRec.mk[mediaKind]=(dayRec.mk[mediaKind]||0)+1;
        lastWasMedia=true;
      }
      if(!mediaKind || (media && (media.hasCaption ?? !mediaRe.test(body.trim())))){
        lastWasMedia=false;
        const trimmed=body.trim();
        dayRec.tc++;
        dayRec.ch+=trimmed.length;
        dayRec.w+=countWords(trimmed,dayRec,lastAuthored);
        if(isQuestionText(trimmed)){dayRec.q++;lastHadQ=true;}
      }

      if(dayNum<minDay)minDay=dayNum;
      if(dayNum>maxDay)maxDay=dayNum;
      collectFaces(a,body,dayRec);
      last=a;lastDay=dayRec;
    }
    flushSession();closeBurst();
    if(!total)throw Error('WhatsApp mesajı bulunamadı. Medyasız dışa aktarımı ve tarih biçimini kontrol et.');
    for(const winners of dailyBest.values()){
      for(const part of new Set(winners.values()))sessions.push([part]);
    }
    return {
      years,total,bad,
      ambiguous:order==='auto' && !decisive && normalDate,
      order:us?'mdy':'dmy',
      minDay,maxDay,
      participantCount:allSenders.size,
      sessions
    };
  }

  // Merge only after applying the sender and date filters. A global winner
  // can be outside the most-used items of every individual chat.
  // Only count transitions with both endpoints in range. A run spanning
  // midnight must still meet the four-message threshold after filtering.
  function collectRhythm(metrics,dr,lastAllowed,runs){
    metrics.doubleTexts+=dr.dt||0;
    metrics.bursts+=dr.bc||0;
    metrics.chaosMsgs+=dr.cm||0;
    metrics.ends+=dr.en||0;
    metrics.endMax=Math.max(metrics.endMax,dr.em||0);
    if(dr.nextEdge && (lastAllowed===null||dr.nextEdge[0]<=lastAllowed)){
      const gap=dr.nextEdge[1];
      if(gap<=DOUBLE_TEXT_GAP_MIN)metrics.doubleTexts++;
      else{metrics.ends++;metrics.endMax=Math.max(metrics.endMax,gap);}
    }
    if(dr.crossRuns)for(const [id,n] of dr.crossRuns){
      const old=runs.get(id)||0, total=old+n;
      runs.set(id,total);
      if(total<BURST_MIN_MSGS)continue;
      if(old<BURST_MIN_MSGS)metrics.bursts++;
      metrics.chaosMsgs+=old<BURST_MIN_MSGS?total:n;
    }
  }

  function highlights(){
    const words=new Map(), media=new Map(), bigrams=new Map(), trigrams=new Map();
    return {
      collect(dr){
        if(dr.words)for(const [w,n] of dr.words)inc(words,w,n);
        if(dr.bg)for(const [w,n] of dr.bg)inc(bigrams,w,n);
        if(dr.tg)for(const [w,n] of dr.tg)inc(trigrams,w,n);
        if(dr.mediaIds)for(const [id,n] of dr.mediaIds)inc(media,id,n);
      },
      finish(chats){
        const meta=new Map();
        for(const chat of chats){
          for(const list of [chat.topGifs,chat.topStickers])for(const item of list||[]){
            if(item.thumb)meta.set(item.id,item);
          }
          if(chat.assets)for(const [id,item] of chat.assets)meta.set(id,item);
        }
        const ranked=rank(media);
        const winners=kind=>{
          const entries=ranked.filter(([id])=>id.startsWith(kind+':'));
          // Retain the actual winner. Also keep renderable backups when the
          // most frequently sent files have all disappeared from WhatsApp.
          const picks=entries.slice(0,4);
          for(let i=4;i<entries.length&&picks.length<8;i++){
            const item=meta.get(entries[i][0]);
            if(item?.thumb||item?.asset)picks.push(entries[i]);
          }
          return picks.map(([id,count])=>({id,count,kind,thumb:meta.get(id)?.thumb||null,asset:meta.get(id)?.asset}));
        };
        return {topWords:wordLeaders(words),wordCloud:wordLeaders([...words].filter(([w])=>w.length<=20),30),phrases:phraseLeaders(bigrams,trigrams),topGifs:winners('gif'),topStickers:winners('sticker'),allWords:words};
      }
    };
  }

  function summarize(chats,target,who=null) {
    const isRange=target&&typeof target==='object';
    const fromDay=isRange?toDayNum(target.from):null;
    const toDay=isRange?toDayNum(target.to):null;
    const singleYear=!isRange?target:null;
    const startYear=isRange&&fromDay!==null?new Date(fromDay*86400000).getUTCFullYear():singleYear;
    const endYear=isRange&&toDay!==null?new Date(toDay*86400000).getUTCFullYear():singleYear;
    const fullCalendarYear=isRange&&fromDay!==null&&toDay!==null&&startYear===endYear&&
      fromDay===Math.floor(Date.UTC(startYear,0,1)/86400000)&&toDay===Math.floor(Date.UTC(endYear,11,31)/86400000);
    const useYearFastPath=!isRange||fullCalendarYear;
    const targetYear=singleYear??startYear;

    const stats=blank(), top=[], podium=[], people=new Set();
    const weekdays=Array(7).fill(0);
    const heatmap=Array.from({length:7},()=>Array(4).fill(0));
    const replyBins=Array(STARTER_GAP_MIN).fill(0);
    const monthly=new Map();
    const monthlyByChat=new Map(); // monthKey -> Map<chatIdx, count>
    const firstAllowed=isRange?fromDay:Date.UTC(targetYear,0,1)/86400000;
    const lastAllowed=isRange?toDay:Date.UTC(targetYear,11,31)/86400000;
    const startersByName=new Map();
    let totalStarters=0, myStarters=0, replyCount=0;
    let totalWords=0, totalChars=0, textMsgs=0, mediaMsgs=0, questionMsgs=0;
    const favorites=highlights();
    const mediaKinds={gif:0,sticker:0,audio:0,image:0,video:0,other:0};
    const chatQuestions=[], chatMeta=[];
    let longestSession=null;
    const awardMetrics={doubleTexts:0,bursts:0,chaosMsgs:0,ends:0,endMax:0};
    let otherWords=null;

    // Group-specific aggregates for "Grup İçi Rolün"
    let grpChats=0, grpMyMsgs=0, grpAllMsgs=0, grpMedia=0, grpQ=0, grpText=0, grpStarters=0, grpMyStarters=0, grpReplyCount=0;
    const grpReplyBins=Array(STARTER_GAP_MIN).fill(0);
    let topGroup=null;

    for(const [recordIndex,chat] of chats.entries()) {
      const runs=new Map();
      const chatPeople=new Set();
      let qty=0, chatAllQty=0, chatQ=0, chatText=0, chatWords=0, chatMedia=0, chatHasWho=who===null;
      const chatStarterCounts=new Map();
      const chatHours=Array(24).fill(0);
      const chatReplyBins=Array(STARTER_GAP_MIN).fill(0);
      const chatDayTotals=new Map();
      const chatMonthTotals=new Map();
      let chatStartersAll=0, chatReplyCount=0;

      const yearIter=useYearFastPath
        ? (chat.years.has(targetYear) ? [[targetYear,chat.years.get(targetYear)]] : [])
        : [...chat.years.entries()].filter(([yr])=>(startYear===null||yr>=startYear)&&(endYear===null||yr<=endYear));

      for(const [yr,rows] of yearIter){
        for(const [name,v] of rows){
          let matched=0, senderStarters=0;
          for(const [d,dr] of v.daily){
            if(!useYearFastPath){
              if(fromDay!==null&&d<fromDay)continue;
              if(toDay!==null&&d>toDay)continue;
            }
            matched+=dr.c;
            chatAllQty+=dr.c;
            const boundary=d===firstAllowed && dr.carry;
            senderStarters+=dr.st+(boundary?1:0);
            if(who!==null && who!==name){
              if(dr.words)for(const [w,n] of dr.words)inc(otherWords??=new Map(),w,n);
              continue;
            }
            qty+=dr.c;stats.total+=dr.c;
            stats.months[dr.m]+=dr.c;
            const mk=yr*12+dr.m;
            inc(monthly,mk,dr.c);
            inc(chatMonthTotals,mk,dr.c);
            inc(stats.days,d,dr.c);
            inc(chatDayTotals,d,dr.c);
            const dow=((d%7)+10)%7;
            weekdays[dow]+=dr.c;
            for(const h in dr.h){
              const hi=+h, cnt=dr.h[h];
              stats.hours[hi]+=cnt;
              chatHours[hi]+=cnt;
              heatmap[dow][hi<6?0:hi<12?1:hi<18?2:3]+=cnt;
            }
            if(dr.f)for(const [f,n] of dr.f)inc(stats.faces,f,n);
            favorites.collect(dr);
            collectRhythm(awardMetrics,dr,lastAllowed,runs);
            totalWords+=dr.w||0;chatWords+=dr.w||0;
            totalChars+=dr.ch||0;
            textMsgs+=dr.tc||0;
            mediaMsgs+=dr.me||0;chatMedia+=dr.me||0;
            if(dr.mk){
              for(const k in dr.mk) if(k in mediaKinds) mediaKinds[k]+=dr.mk[k];
            } else if(dr.me){
              mediaKinds.other+=dr.me;
            }
            questionMsgs+=dr.q||0;
            chatQ+=dr.q||0;
            chatText+=dr.tc||0;
            if(dr.rb){
              for(const bi in dr.rb){
                const cnt=dr.rb[bi]-(boundary && boundary.replyMin===+bi?1:0);
                if(cnt>0 && +bi<STARTER_GAP_MIN){
                  replyBins[+bi]+=cnt;
                  replyCount+=cnt;
                  chatReplyBins[+bi]+=cnt;
                  chatReplyCount+=cnt;
                }
              }
            }
          }
          if(matched){
            people.add(name);
            chatPeople.add(name);
            if(who!==null && who===name)chatHasWho=true;
            if(senderStarters){
              inc(chatStarterCounts,name,senderStarters);
              chatStartersAll+=senderStarters;
            }
          }
        }
      }

      if(qty){
        const others=[...chatPeople].filter(n=>n!==who);
        const anonymous=/^Sohbet( \d+)?$/.test(chat.label);
        const isGroup=typeof chat.isGroup==='boolean' ? chat.isGroup : ((chat.participantCount||chatPeople.size)>2);
        const label=!isGroup && who!==null && chatPeople.size===2 && anonymous ? others[0] : (chat.label||'Sohbet');
        const avatar=chat.avatar||null;
        const jid=chat.jid||null;
        const idx=chatMeta.length;
        top.push([label,qty]);
        podium.push({label,count:qty,isGroup,jid,avatar,recordIndex});

        for(const [mk,cnt] of chatMonthTotals){
          if(!monthlyByChat.has(mk))monthlyByChat.set(mk,[]);
          monthlyByChat.get(mk).push({idx,label,isGroup,avatar,jid,count:cnt});
        }

        const chatRankedStarters=rank(chatStarterCounts);
        chatMeta.push({
          label,jid,avatar,isGroup,count:qty,allCount:chatAllQty,peopleCount:chatPeople.size,
          peakHour:peak(chatHours),peakHourCount:Math.max(...chatHours),
          totalStarters:chatPeople.size>=2?chatStartersAll:0,
          myStarters:who!==null&&chatPeople.size>=2?(chatStarterCounts.get(who)||0):0,
          topStarter:chatPeople.size>=2&&chatRankedStarters.length?{name:chatRankedStarters[0][0],count:chatRankedStarters[0][1],pct:Math.round((chatRankedStarters[0][1]/chatStartersAll)*100)}:null,
          replyMedianMin:medianFromBins(chatReplyBins),
          replyCount:chatReplyCount,
          avgWords:chatText?Math.round((chatWords/chatText)*10)/10:0,
          mediaPct:Math.round((chatMedia/qty)*100),
          questionPct:chatText?Math.round((chatQ/chatText)*100):0,
          dayTotals:chatDayTotals
        });

        if(isGroup){
          grpChats++;
          grpMyMsgs+=qty;
          grpAllMsgs+=chatAllQty;
          grpMedia+=chatMedia;
          grpQ+=chatQ;
          grpText+=chatText;
          if(chatPeople.size>=2 && chatHasWho && chatStartersAll>0){
            grpStarters+=chatStartersAll;
            if(who!==null)grpMyStarters+=chatStarterCounts.get(who)||0;
          }
          for(let i=0;i<STARTER_GAP_MIN;i++)grpReplyBins[i]+=chatReplyBins[i];
          grpReplyCount+=chatReplyCount;
          if(!topGroup||qty>topGroup.count)topGroup={label,count:qty,avatar,jid};
        }

        if(chatQ>0 && chatText>0){
          chatQuestions.push({label,q:chatQ,text:chatText,rate:chatQ/chatText});
        }

        if(chatPeople.size>=2 && chatHasWho && chatStartersAll>0){
          totalStarters+=chatStartersAll;
          if(who!==null) myStarters+=chatStarterCounts.get(who)||0;
          for(const [n,cnt] of chatStarterCounts) inc(startersByName,n,cnt);
        }

        for(const parts of chat.sessions||[]){
          let first,last,msgs=0,participated=who===null;
          for(const part of parts){
            if(firstAllowed!==null && part.day<firstAllowed)continue;
            if(lastAllowed!==null && part.day>lastAllowed)continue;
            if(!first)first=part;
            last=part;
            msgs+=part.msgs;
            if(part.people.has(who))participated=true;
          }
          if(!first || !participated)continue;
          const minutes=last.end-first.start;
          if(minutes>0 && (!longestSession || minutes>longestSession.minutes || (minutes===longestSession.minutes && msgs>longestSession.msgs))){
            longestSession={minutes,msgs,day:first.day,chat:label};
          }
        }
      }
    }

    let streak=0,prev=-Infinity,running=0, end;
    const activeDays=[...stats.days.keys()].sort((a,b)=>a-b);
    let best;
    for(const d of activeDays){
      const count=stats.days.get(d);
      if(!best||count>best[1])best=[d,count];
      running=d===prev+1?running+1:1;prev=d;
      if(running>streak){streak=running;end=d;}
    }

    // Quietest 7-day window (Digital Detox) strictly within [activeDays[0] .. activeDays.at(-1)]
    let quietWeek=null;
    if(activeDays.length>=2){
      const spanStart=activeDays[0], spanEnd=activeDays.at(-1);
      const spanDays=spanEnd-spanStart+1;
      if(spanDays>=14){
        let winSum=0;
        for(let d=spanStart;d<spanStart+7;d++)winSum+=stats.days.get(d)||0;
        let minSum=winSum, minStart=spanStart;
        for(let d=spanStart+7;d<=spanEnd;d++){
          winSum+=(stats.days.get(d)||0)-(stats.days.get(d-7)||0);
          if(winSum<minSum){minSum=winSum;minStart=d-6;}
        }
        const avgWeek=Math.round((stats.total/spanDays)*7);
        if(avgWeek>minSum){
          quietWeek={startDay:minStart,endDay:minStart+6,count:minSum,avgWeek,ratioPct:avgWeek?Math.round((minSum/avgWeek)*100):0};
        }
      }
    }

    let peakDay=peak(weekdays), peakCell={day:0,slot:0,count:0};
    for(let d=0;d<7;d++){
      for(let s=0;s<4;s++){
        if(heatmap[d][s]>peakCell.count) peakCell={day:d,slot:s,count:heatmap[d][s]};
      }
    }

    let curiousChat=null;
    if(chatQuestions.length){
      const solid=chatQuestions.filter(c=>c.text>=10);
      const pool=solid.length?solid:(chatQuestions.filter(c=>c.text>=3).length?chatQuestions.filter(c=>c.text>=3):chatQuestions);
      pool.sort((a,b)=>b.rate-a.rate||b.q-a.q);
      curiousChat={label:pool[0].label,rate:Math.round(pool[0].rate*100),count:pool[0].q};
    }

    const topStarters=rank(startersByName);
    const replyMedianMin=medianFromBins(replyBins);
    const starterChat=topStarters.length
      ? (chatMeta.find(c=>!c.isGroup&&c.label===topStarters[0][0])||null)
      : null;
    const interactions={
      starterGapMin:STARTER_GAP_MIN,
      totalStarters,
      myStarters,
      myStarterPct:who!==null&&totalStarters?Math.round((myStarters/totalStarters)*100):null,
      topStarter:topStarters.length?{name:topStarters[0][0],count:topStarters[0][1],pct:Math.round((topStarters[0][1]/totalStarters)*100),avatar:starterChat?.avatar||null,jid:starterChat?.jid||null}:null,
      replyMedianMin,
      replyCount
    };

    const {allWords:favWords,...favFields}=favorites.finish(chats);
    let signature=null;
    if(who!==null&&otherWords){
      const all=new Map(favWords);
      for(const [w,n] of otherWords)inc(all,w,n);
      const found=signatureWords(favWords,all,mapSizeTotal(favWords),mapSizeTotal(all),5);
      if(found.length)signature=found;
    }
    const nightMsgs=stats.hours[22]+stats.hours[23]+stats.hours[0]+stats.hours[1]+stats.hours[2]+stats.hours[3]+stats.hours[4]+stats.hours[5];
    awardMetrics.nightMsgs=nightMsgs;
    const style={
      totalWords,textMsgs,
      avgWords:textMsgs?Math.round((totalWords/textMsgs)*10)/10:0,
      avgChars:textMsgs?Math.round(totalChars/textMsgs):0,
      mediaCount:mediaMsgs,
      mediaPct:stats.total?Math.round((mediaMsgs/stats.total)*100):0,
      mediaKinds,
      ...favFields,
      questionCount:questionMsgs,
      questionPct:textMsgs?Math.round((questionMsgs/textMsgs)*100):0,
      curiousChat,
      longestSession
    };

    const groupRole=grpChats>0&&grpMyMsgs>=5?{
      chatCount:grpChats,
      total:grpMyMsgs,
      allTotal:grpAllMsgs,
      shareOfAllPct:stats.total?Math.round((grpMyMsgs/stats.total)*100):0,
      participationPct:who!==null&&grpAllMsgs?Math.round((grpMyMsgs/grpAllMsgs)*100):null,
      starterPct:who!==null&&grpStarters?Math.round((grpMyStarters/grpStarters)*100):null,
      mediaPct:grpMyMsgs?Math.round((grpMedia/grpMyMsgs)*100):0,
      questionPct:grpText?Math.round((grpQ/grpText)*100):0,
      replyMedianMin:medianFromBins(grpReplyBins),
      replyCount:grpReplyCount,
      topGroup
    }:null;

    top.sort((a,b)=>b[1]-a[1]);
    podium.sort((a,b)=>b.count-a.count);
    chatMeta.sort((a,b)=>b.count-a.count);

    let topChat=null;
    if(chatMeta.length){
      const c=chatMeta[0];
      topChat={
        label:c.label,jid:c.jid,avatar:c.avatar,isGroup:c.isGroup,
        count:c.count,sharePct:stats.total?Math.round((c.count/stats.total)*100):0,
        peopleCount:c.peopleCount,
        peakHour:c.peakHour,peakHourCount:c.peakHourCount,
        totalStarters:c.totalStarters,myStarters:c.myStarters,
        myStarterPct:who!==null&&c.totalStarters?Math.round((c.myStarters/c.totalStarters)*100):null,
        topStarter:c.topStarter,
        replyMedianMin:c.replyMedianMin,replyCount:c.replyCount,
        avgWords:c.avgWords,mediaPct:c.mediaPct,questionPct:c.questionPct
      };
    }

    let bestChat=null;
    if(best){
      let maxOnBest=0;
      for(const c of chatMeta){
        const n=c.dayTotals.get(best[0])||0;
        if(n>maxOnBest){
          maxOnBest=n;
          bestChat={label:c.label,jid:c.jid,avatar:c.avatar,isGroup:c.isGroup,count:n};
        }
      }
    }

    const timeline=[];
    const monthlyLeaders=[];
    const monthKey=day=>{
      const date=new Date(day*86400000);
      return date.getUTCFullYear()*12+date.getUTCMonth();
    };
    if(monthly.size){
      const first=monthKey(firstAllowed??activeDays[0]);
      const last=monthKey(lastAllowed??activeDays.at(-1));
      for(let k=Math.max(2009*12,first);k<=Math.min(2100*12-1,last);k++){
        const count=monthly.get(k)||0;
        const year=Math.floor(k/12), month=k%12;
        timeline.push({year,month,count});
        const contenders=monthlyByChat.get(k);
        let leader=null;
        if(contenders&&contenders.length){
          contenders.sort((a,b)=>b.count-a.count);
          const w=contenders[0];
          leader={label:w.label,count:w.count,isGroup:w.isGroup,avatar:w.avatar,jid:w.jid};
        }
        monthlyLeaders.push({year,month,count,leader});
      }
    }
    const busiestMonth=timeline[peak(timeline.map(m=>m.count))];
    const emojiTotal=[...stats.faces.values()].reduce((n,v)=>n+v,0);

    const yearLabel=!isRange?singleYear:(startYear===endYear?startYear:(startYear&&endYear?startYear+'–'+endYear:(endYear||startYear||new Date().getFullYear())));
    const customRange=Boolean(isRange&&!fullCalendarYear&&(fromDay!==null||toDay!==null));
    return {
      year:yearLabel,fromDay,toDay,customRange,personal:who!==null,who,
      chatCount:top.length,people:people.size,total:stats.total,
      hours:stats.hours,months:stats.months,weekdays,heatmap,peakDay,peakCell,
      peakHour:peak(stats.hours),peakMonth:busiestMonth?.month??0,busiestMonth,timeline,monthlyLeaders,
      emojiTotal,emojiTypes:stats.faces.size,firstDay:activeDays[0],lastDay:activeDays.at(-1),
      top,podium,topChat,bestChat,quietWeek,groupRole,faces:rank(stats.faces).slice(0,5),streak,end,
      best,days:stats.days.size,
      interactions,style,awardMetrics,signature
    };
  }

  // Dedicated per-chat Duo Mini-Story summary ("Sen × Kişi / Grup")
  function summarizeChat(chat,target,who=null){
    if(!chat)return null;
    const isRange=target&&typeof target==='object';
    const fromDay=isRange?toDayNum(target.from):null;
    const toDay=isRange?toDayNum(target.to):null;
    const singleYear=!isRange?target:null;
    const startYear=isRange&&fromDay!==null?new Date(fromDay*86400000).getUTCFullYear():singleYear;
    const endYear=isRange&&toDay!==null?new Date(toDay*86400000).getUTCFullYear():singleYear;
    const fullCalendarYear=isRange&&fromDay!==null&&toDay!==null&&startYear===endYear&&
      fromDay===Math.floor(Date.UTC(startYear,0,1)/86400000)&&toDay===Math.floor(Date.UTC(endYear,11,31)/86400000);
    const useYearFastPath=!isRange||fullCalendarYear;
    const targetYear=singleYear??startYear;
    const firstAllowed=isRange?fromDay:Date.UTC(targetYear,0,1)/86400000;
    const lastAllowed=isRange?toDay:Date.UTC(targetYear,11,31)/86400000;

    const hours=Array(24).fill(0), days=new Map(), faces=new Map();
    const bySender=new Map();
    const yearIter=useYearFastPath
      ? (chat.years.has(targetYear)?[[targetYear,chat.years.get(targetYear)]]:[])
      : [...chat.years.entries()].filter(([yr])=>(startYear===null||yr>=startYear)&&(endYear===null||yr<=endYear));

    let total=0, totalWords=0, textMsgs=0, mediaMsgs=0, questionMsgs=0;
    const favorites=highlights();
    const runs=new Map();
    const mediaKinds={gif:0,sticker:0,audio:0,image:0,video:0,other:0};
    for(const [,rows] of yearIter){
      for(const [name,v] of rows){
        let s=bySender.get(name);
        if(!s){s={name,total:0,starters:0,replyBins:Array(STARTER_GAP_MIN).fill(0),replyCount:0,words:0,text:0,media:0,q:0,
          doubleTexts:0,bursts:0,chaosMsgs:0,ends:0,endMax:0,nightMsgs:0,emojiTotal:0,emojiSet:null,memes:0,wordCounts:null};bySender.set(name,s);}
        for(const [d,dr] of v.daily){
          if(!useYearFastPath){
            if(fromDay!==null&&d<fromDay)continue;
            if(toDay!==null&&d>toDay)continue;
          }
          const boundary=d===firstAllowed && dr.carry;
          s.total+=dr.c;total+=dr.c;
          s.starters+=(dr.st||0)+(boundary?1:0);
          inc(days,d,dr.c);
          for(const h in dr.h){hours[+h]+=dr.h[h];if(+h>=22||+h<6)s.nightMsgs+=dr.h[h];}
          if(dr.f){for(const [f,n] of dr.f){inc(faces,f,n);s.emojiTotal+=n;(s.emojiSet??=new Set()).add(f);}}
          favorites.collect(dr);
          collectRhythm(s,dr,lastAllowed,runs);
          if(dr.mk)s.memes+=(dr.mk.gif||0)+(dr.mk.sticker||0);
          if(dr.words)for(const [w,n] of dr.words)inc(s.wordCounts??=new Map(),w,n);
          s.words+=dr.w||0;totalWords+=dr.w||0;
          s.text+=dr.tc||0;textMsgs+=dr.tc||0;
          s.media+=dr.me||0;mediaMsgs+=dr.me||0;
          if(dr.mk){for(const k in dr.mk)if(k in mediaKinds)mediaKinds[k]+=dr.mk[k];}
          else if(dr.me)mediaKinds.other+=dr.me;
          s.q+=dr.q||0;questionMsgs+=dr.q||0;
          if(dr.rb){
            for(const bi in dr.rb){
              const cnt=dr.rb[bi]-(boundary&&boundary.replyMin===+bi?1:0);
              if(cnt>0&&+bi<STARTER_GAP_MIN){s.replyBins[+bi]+=cnt;s.replyCount+=cnt;}
            }
          }
        }
      }
    }
    if(!total)return null;

    const participants=[...bySender.values()].filter(p=>p.total>0).sort((a,b)=>b.total-a.total||compareKey(a.name,b.name));
    const isGroup=typeof chat.isGroup==='boolean'?chat.isGroup:((chat.participantCount||participants.length)>2);
    const meStats=who!==null?(bySender.get(who)||null):null;
    const otherParticipants=participants.filter(p=>p.name!==who);
    const partner=otherParticipants[0]||null;
    const totalStarters=participants.reduce((sum,p)=>sum+p.starters,0);
    const topStarter=participants.slice().sort((a,b)=>b.starters-a.starters)[0]||null;

    // Combined other-side reply speed & starters when in personal mode
    const otherReplyBins=Array(STARTER_GAP_MIN).fill(0);
    let otherReplyCount=0, otherStarters=0, otherMsgs=0;
    for(const p of otherParticipants){
      otherMsgs+=p.total;otherStarters+=p.starters;otherReplyCount+=p.replyCount;
      for(let i=0;i<STARTER_GAP_MIN;i++)otherReplyBins[i]+=p.replyBins[i];
    }
    const allReplyBins=Array(STARTER_GAP_MIN).fill(0);
    let allReplyCount=0;
    for(const p of participants){
      allReplyCount+=p.replyCount;
      for(let i=0;i<STARTER_GAP_MIN;i++)allReplyBins[i]+=p.replyBins[i];
    }

    let bestDay=null;
    for(const [d,n] of days)if(!bestDay||n>bestDay[1])bestDay=[d,n];

    let longestSession=null;
    for(const parts of chat.sessions||[]){
      let first,last,msgs=0;
      for(const part of parts){
        if(firstAllowed!==null&&part.day<firstAllowed)continue;
        if(lastAllowed!==null&&part.day>lastAllowed)continue;
        if(!first)first=part;last=part;msgs+=part.msgs;
      }
      if(!first)continue;
      const minutes=last.end-first.start;
      if(minutes>0&&(!longestSession||minutes>longestSession.minutes||(minutes===longestSession.minutes&&msgs>longestSession.msgs))){
        longestSession={minutes,msgs,day:first.day};
      }
    }

    const anonymous=/^Sohbet( \d+)?$/.test(chat.label);
    const label=!isGroup&&who!==null&&participants.length===2&&anonymous&&partner?partner.name:(chat.label||'Sohbet');
    const yearLabel=!isRange?singleYear:(startYear===endYear?startYear:(startYear&&endYear?startYear+'–'+endYear:(endYear||startYear||new Date().getFullYear())));
    const customRange=Boolean(isRange&&!fullCalendarYear&&(fromDay!==null||toDay!==null));

    // Every participant gets their own stat line, signature words and award inputs.
    const allWordCounts=new Map();
    for(const p of participants)if(p.wordCounts)for(const [w,n] of p.wordCounts)inc(allWordCounts,w,n);
    const allTokens=mapSizeTotal(allWordCounts);
    const members=participants.map(p=>({
      name:p.name,total:p.total,share:total?Math.round((p.total/total)*100):0,
      starters:p.starters,replyMin:medianFromBins(p.replyBins),replyCount:p.replyCount,
      doubleTexts:p.doubleTexts,bursts:p.bursts,chaosMsgs:p.chaosMsgs,ends:p.ends,endMax:p.endMax,
      nightMsgs:p.nightMsgs,nightShare:p.total?Math.round((p.nightMsgs/p.total)*100):0,
      emojiTotal:p.emojiTotal,emojiTypes:p.emojiSet?p.emojiSet.size:0,memes:p.memes,
      avgWords:p.text?Math.round((p.words/p.text)*10)/10:0,
      signature:signatureWords(p.wordCounts,allWordCounts,mapSizeTotal(p.wordCounts),allTokens,5)
    }));
    const {allWords:_chatWordMap,...chatFavFields}=favorites.finish([chat]);

    return {
      isDuo:true,label,jid:chat.jid||null,avatar:chat.avatar||null,isGroup,
      year:yearLabel,fromDay,toDay,customRange,personal:who!==null,who,
      total,days:days.size,hours,peakHour:peak(hours),best:bestDay,
      faces:rank(faces).slice(0,5),
      myMsgs:meStats?meStats.total:null,
      otherMsgs:who!==null?otherMsgs:null,
      myPct:meStats?Math.round((meStats.total/total)*100):null,
      totalStarters,
      myStarters:meStats?meStats.starters:null,
      myStarterPct:meStats&&totalStarters?Math.round((meStats.starters/totalStarters)*100):null,
      otherStarters:who!==null?otherStarters:null,
      topStarter:topStarter&&totalStarters?{name:topStarter.name,count:topStarter.starters,pct:Math.round((topStarter.starters/totalStarters)*100)}:null,
      myReplyMin:meStats?medianFromBins(meStats.replyBins):null,
      myReplyCount:meStats?meStats.replyCount:0,
      otherReplyMin:who!==null?medianFromBins(otherReplyBins):null,
      otherReplyCount,
      allReplyMin:medianFromBins(allReplyBins),
      allReplyCount,
      participants:participants.slice(0,5).map(p=>({name:p.name,total:p.total,replyMin:medianFromBins(p.replyBins),starters:p.starters})),
      members,
      longestSession,
      style:{
        avgWords:textMsgs?Math.round((totalWords/textMsgs)*10)/10:0,
        mediaCount:mediaMsgs,mediaPct:Math.round((mediaMsgs/total)*100),mediaKinds,
        questionCount:questionMsgs,questionPct:textMsgs?Math.round((questionMsgs/textMsgs)*100):0,
        ...chatFavFields
      }
    };
  }

  const table = Array.from({length:256},(_,x)=>{
    for(let k=0;k<8;k++)x=(x>>>1)^((x&1)?0xedb88320:0);return x>>>0;
  });
  function crc32(arr){
    let c=-1; for(const b of arr)c=(c>>>8)^table[(c^b)&255];return (c^-1)>>>0;
  }
  const decoder=new TextDecoder('utf-8');
  function decode(b){
    if(b[0]===255 && b[1]===254)return new TextDecoder('utf-16le').decode(b);
    if(b[0]===254 && b[1]===255)return new TextDecoder('utf-16be').decode(b);
    return decoder.decode(b);
  }
  const invalidZip=()=>Error('ZIP açılamadı. Arşivden sohbetin TXT dosyasını çıkarıp seç.');
  async function* zipEntries(blob,mediaOnly=false) {
    const tailStart=Math.max(0,blob.size-65557);
    const tail=new DataView(await blob.slice(tailStart).arrayBuffer());
    let p=tail.byteLength-22;
    for(;p>=0;p--){
      if(tail.getUint32(p,true)===0x06054b50 && p+22+tail.getUint16(p+20,true)===tail.byteLength)break;
    }
    if(p<0||tail.getUint16(p+4,true)!==0||tail.getUint16(p+6,true)!==0)throw invalidZip();
    const count=tail.getUint16(p+10,true),size=tail.getUint32(p+12,true),offset=tail.getUint32(p+16,true);
    if(offset+size>tailStart+p || size<count*46)throw invalidZip();
    let directory,base=0,i=0,found=false;
    const u16=i=>directory.getUint16(i-base,true),u32=i=>directory.getUint32(i-base,true);
    for(let n=0;n<count;n++){
      if(!directory || i+46+65535>base+directory.byteLength && base+directory.byteLength<size){
        base=i;
        directory=new DataView(await blob.slice(offset+base,offset+Math.min(size,base+131072)).arrayBuffer());
      }
      if(i+46>size||u32(i)!==0x02014b50)throw invalidZip();
      const flags=u16(i+8),method=u16(i+10),crc=u32(i+16),compressed=u32(i+20),len=u32(i+24),local=u32(i+42);
      const next=i+46+u16(i+28)+u16(i+30)+u16(i+32);
      if(next>size)throw invalidZip();
      const filename=decoder.decode(new Uint8Array(directory.buffer,i-base+46,u16(i+28)));
      i=next;
      if(!(mediaOnly?/\.(?:gif|webp|mp4)$/i:/\.txt$/i).test(filename)||/(__MACOSX|(?:^|\/)\._)/i.test(filename))continue;
      if(flags&1)throw Error('Parolalı ZIP yerine içindeki TXT dosyasını seç.');
      if(![0,8].includes(method)||local+30>offset)throw invalidZip();
      const header=new DataView(await blob.slice(local,local+30).arrayBuffer());
      if(header.getUint32(0,true)!==0x04034b50)throw invalidZip();
      const start=local+30+header.getUint16(26,true)+header.getUint16(28,true);
      if(start+compressed>offset || (method===0 && len!==compressed))throw invalidZip();
      found=true;
      yield {filename:filename.split(/[\\/]/).pop(),blob:blob.slice(start,start+compressed),method,len,crc};
    }
    if(!found&&!mediaOnly)throw Error('Arşivde TXT bulunamadı. Medyasız sohbet dosyasını seç.');
  }
  async function extract({blob,method,len,crc}) {
    if(len>LIMIT)throw Error('Tek bir TXT dosyası en fazla 40 MB olabilir.');
    let raw;
    if(method===8){
      try{
        const reader=blob.stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
        raw=new Uint8Array(len);
        let at=0;
        while(true){
          const {done,value}=await reader.read();
          if(done)break;
          if(at+value.length>len){await reader.cancel();throw invalidZip();}
          raw.set(value,at);
          at+=value.length;
        }
        if(at!==len)throw invalidZip();
      }catch{throw invalidZip();}
    }else raw=new Uint8Array(await blob.arrayBuffer());
    if(raw.length!==len || (crc!==undefined && crc32(raw)!==crc))throw invalidZip();
    return raw;
  }
  async function unzip(buffer,maxTextBytes=LIMIT){
    const files=[];
    for await(const entry of zipEntries(new Blob([buffer]))){
      if(entry.len>maxTextBytes)throw Error('TXT dosyası çok büyük.');
      files.push({filename:entry.filename,raw:await extract(entry)});
    }
    return files;
  }
  function label(s) {
    const v=s.replace(/\.(txt|zip)$/i,'').replace(/^WhatsApp (?:Chat with |Sohbeti\s*[-–—]\s*)/i,'').replace(/(?: ile)? WhatsApp (?:Sohbeti|sohbetiniz)$/i,'').trim();
    return /^_?chat$/i.test(v)?'Sohbet':v.slice(0,100)||'Sohbet';
  }
  async function* fileEntries(file){
    if(/\.zip$/i.test(file.name)){
      for await(const entry of zipEntries(file)){
        const title=/^_?chat\.txt$/i.test(entry.filename)?file.name:entry.filename;
        yield {...entry,label:label(title),archive:file};
      }
    }else{
      if(!/\.txt$/i.test(file.name))throw Error('TXT veya ZIP dosyası seç.');
      if(file.size>LIMIT)throw Error('Tek bir TXT dosyası en fazla 40 MB olabilir.');
      yield {label:label(file.name),blob:file,len:file.size,method:0};
    }
  }
  async function read(file){
    const parts=[];
    for await(const entry of fileEntries(file))parts.push({label:entry.label,raw:await extract(entry)});
    return parts;
  }
  function readBuffer(name,buffer){
    return read(new File([buffer],name));
  }
  async function parseEntry(entry,order){
    const raw=await extract(entry);
    const stats=parse(decode(raw),order);
    if(entry.archive)await linkAttachments(stats,entry.archive);
    return {stats,checksum:entry.crc??crc32(raw)};
  }
  async function linkAttachments(stats,archive){
    const refs=new Map();
    for(const rows of stats.years.values())for(const row of rows.values())for(const dr of row.daily.values()){
      if(!dr.files)continue;
      for(const [filename,n] of dr.files){
        if(!refs.has(filename))refs.set(filename,[]);
        refs.get(filename).push([dr,n]);
      }
      delete dr.files;
    }
    if(!refs.size)return;
    const assets=new Map();
    try{
      for await(const file of zipEntries(archive,true)){
        if(!refs.has(file.filename)||file.len>LIMIT)continue;
        try{
          const bytes=await extract(file);
          const kind=/\.webp$/i.test(file.filename)?'sticker':'gif';
          const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
          const id=kind+':'+Array.from(digest,x=>x.toString(16).padStart(2,'0')).join('');
          assets.set(id,{asset:file});
          for(const [dr,n] of refs.get(file.filename))inc(dr.mediaIds??=new Map(),id,n);
          refs.delete(file.filename);
          if(!refs.size)break;
        }catch{/* An unreadable attachment does not invalidate the conversation. */}
      }
    }catch{/* Keep message statistics even when a media entry is unsupported. */}
    if(assets.size)stats.assets=assets;
  }
  function sendersIn(chats,target){
    const isRange=target&&typeof target==='object';
    const fromDay=isRange?toDayNum(target.from):null;
    const toDay=isRange?toDayNum(target.to):null;
    const startYear=isRange&&fromDay!==null?new Date(fromDay*86400000).getUTCFullYear():(!isRange?target:null);
    const endYear=isRange&&toDay!==null?new Date(toDay*86400000).getUTCFullYear():(!isRange?target:null);
    const fullCalendarYear=isRange&&fromDay!==null&&toDay!==null&&startYear===endYear&&
      fromDay===Math.floor(Date.UTC(startYear,0,1)/86400000)&&toDay===Math.floor(Date.UTC(endYear,11,31)/86400000);
    const byName=new Map();
    for(const chat of chats){
      if(!isRange||fullCalendarYear){
        const rows=chat.years.get(isRange?startYear:target);if(!rows)continue;
        for(const [name,v] of rows)inc(byName,name,v.total);
      } else {
        for(const [yr,rows] of chat.years){
          if(startYear!==null&&yr<startYear)continue;
          if(endYear!==null&&yr>endYear)continue;
          for(const [name,v] of rows){
            let matched=0;
            for(const [d,dr] of v.daily){
              if(fromDay!==null&&d<fromDay)continue;
              if(toDay!==null&&d>toDay)continue;
              matched+=dr.c;
            }
            if(matched)inc(byName,name,matched);
          }
        }
      }
    }
    return byName;
  }

  // ---- Archive search ----------------------------------------------------
  // Whole words, Turkish/accent folded, quoted phrases and trailing * prefixes.
  const foldTable={'ı':'i','ş':'s','ğ':'g','ł':'l','ø':'o','đ':'d','ð':'d','þ':'th','ß':'ss','æ':'ae','œ':'oe'};
  function foldSearch(value){
    const lower=String(value??'').normalize('NFC').toLocaleLowerCase('tr');
    let out='';
    for(const ch of lower){
      const mapped=foldTable[ch]??ch;
      for(const c of mapped.normalize('NFD'))if(!/\p{M}/u.test(c))out+=c;
    }
    return out;
  }
  function searchTokens(text){
    const raw=String(text??'').match(/[\p{L}\p{M}\p{N}]+/gu)||[];
    const out=[];
    for(const token of raw){const f=foldSearch(token);if(f)out.push(f);}
    return out;
  }
  function parseSearchQuery(input){
    const s=String(input??'').replace(/[“”„‟«»]/g,'"');
    const terms=[];let i=0;
    const push=(words,prefix,raw)=>{
      if(!words.length)return;
      terms.push({words,phrase:words.length>1,prefix:Boolean(prefix&&words.length===1),raw});
    };
    while(i<s.length){
      while(i<s.length&&/\s/.test(s[i]))i++;
      if(i>=s.length)break;
      if(s[i]==='"'){
        i++;let buf='';
        while(i<s.length&&s[i]!=='"')buf+=s[i++];
        if(i<s.length)i++;
        push(searchTokens(buf),false,buf);
      }else{
        let buf='';
        while(i<s.length&&!/\s/.test(s[i])&&s[i]!=='"')buf+=s[i++];
        let prefix=false;
        if(/\*$/.test(buf)){prefix=true;buf=buf.replace(/\*+$/,'');}
        push(searchTokens(buf),prefix,buf);
      }
    }
    return {terms,valid:terms.length>0};
  }
  function termMatches(tokens,term){
    const words=term.words;
    if(words.length===1){
      const w=words[0];
      return term.prefix?tokens.some(t=>t.startsWith(w)):tokens.includes(w);
    }
    for(let i=0;i+words.length<=tokens.length;i++){
      let ok=true;
      for(let j=0;j<words.length;j++)if(tokens[i+j]!==words[j]){ok=false;break;}
      if(ok)return true;
    }
    return false;
  }
  function matchSearchTokens(tokens,query){
    const parsed=Array.isArray(query?.terms)?query:parseSearchQuery(query);
    if(!parsed.valid)return false;
    for(const term of parsed.terms)if(!termMatches(tokens,term))return false;
    return true;
  }
  // Extract raw message rows lazily (used by offline archive search; stats never carry message bodies).
  function extractRows(input,order='auto'){
    const lines=cleanLines(input);
    let us=order==='mdy',decisive=false;
    if(order==='auto'){
      for(const l of lines){
        const v=l.match(stamp);
        if(!v||v[1].length===4)continue;
        if((+v[1]>12&&+v[1]<=31&&+v[2]<=12)||(+v[2]>12&&+v[2]<=31&&+v[1]<=12)){us=+v[2]>12;decisive=true;break;}
      }
    }
    const rows=[];let bad=0,live=false;
    for(const l of lines){
      const v=l.match(stamp);
      if(!v){
        if(live&&rows.length)rows[rows.length-1].b+='\n'+l;
        continue;
      }
      live=false;
      const from=v[8].match(/^(.{1,160}?):(?:\s|$)(.*)$/);
      if(!from||!from[1].trim())continue;
      const iso=v[1].length===4;
      let year=+(iso?v[1]:v[3]),month=+(iso||!us?v[2]:v[1]),day=+(iso?v[3]:us?v[2]:v[1]);
      if(year<100)year+=2000;
      let hour=+v[5],minute=+v[6],marker=(v[4]||v[7]||'').toUpperCase().replace(/\./g,'');
      if(marker&&(hour===0||hour>12)){bad++;continue;}
      if(marker)hour=hour%12+(marker==='PM'||marker==='ÖS'?12:0);
      const date=new Date(Date.UTC(year,month-1,day));
      if(year<2009||year>2099||month<1||month>12||!day||date.getUTCMonth()!==month-1||hour>23||minute>59){bad++;continue;}
      const d=+date/86400000;
      rows.push({d,t:d*1440+hour*60+minute,s:from[1].trim(),b:from[2]||''});
      live=true;
    }
    return {rows,order:us?'mdy':'dmy',ambiguous:order==='auto'&&!decisive,bad};
  }
  async function rowsFromEntry(entry,order){
    const raw=await extract(entry);
    return extractRows(decode(raw),order);
  }
  return {parse,parseMessages,summarize,summarizeChat,sendersIn,isQuestionText,classifyMedia,toDayNum,fromDayNum,unzip,read,readBuffer,fileEntries,extract,parseEntry,decode,format:n=>fmt.format(n),foldSearch,searchTokens,parseSearchQuery,matchSearchTokens,extractRows,rowsFromEntry,LIMIT,_factory:createGoygoy};
}
const Goygoy = createGoygoy();
if(typeof module!=='undefined') module.exports=Goygoy;
