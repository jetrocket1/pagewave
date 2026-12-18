'use strict';
const Library = (() => {
  const collator = new Intl.Collator('en', { numeric:true, sensitivity:'base' });
  const compare = (a,b) => collator.compare(a,b);
  const number = n => parseInt(n,10) || 0;
  const sum = tracks => tracks.reduce((n,t) => n + t.seconds,0);
  function seriesFromText(value) {
    const text=(value||'').trim();
    // Prefer explicit book markers. Chapter and track numbers are not volumes.
    const match=text.match(/[(\[]([^()[\]]+?)[,\s–—-]+(?:book\s*|vol(?:ume)?\.?\s*|#)\s*(\d+(?:\.\d+)?)[)\]]/i)
      ||text.match(/^(.+?)[\s,–—:-]+(?:book\s*|vol(?:ume)?\.?\s*|#)\s*(\d+(?:\.\d+)?)(?=$|[\s:–—,-])/i)
      ||text.match(/^(.+?)[\s,–—:-]+\s*(\d{1,3}(?:\.\d+)?)\s*[:–—-]\s+\S/);
    if(!match||/^(book|vol\.?|volume)$/i.test(match[1])||/\b(chapter|part|track|disc|cd)$/i.test(match[1]))return null;
    return {series:match[1].trim(),volume:+match[2]};
  }
  function detectSeries(b){
    if(b.seriesEdited)return;
    const t=b.tracks[0]||{};
    const named=[b.title,t.album,t.name,t.folder].map(seriesFromText).find(Boolean);
    const parent=t.dir?.split(/[\\/]/).at(-2);
    const index=t.folder?.match(/^(?:book|volume|vol\.?)\s*(\d+(?:\.\d+)?)(?=$|[\s:–—-])/i);
    const folder=parent&&index&&!/^(books|audiobooks|music|downloads)$/i.test(parent)?{series:parent,volume:+index[1]}:null;
    const source=named||folder;
    const name=(b.series||t.series||source?.series||'').trim();
    if(!name)return;
    const volume=b.volume??t.volume??source?.volume;
    b.series=name;
    b.volume=volume!=null&&volume!==''&&Number.isFinite(+volume)?+volume:null;
  }
  const seriesKey=b=>(b.series||'').toLowerCase().replace(/\s+/g,' ').trim();
  const volumeOrder=(a,b)=>(a.volume??Infinity)-(b.volume??Infinity)||compare(a.title,b.title);
  function seriesOrder(a,b){
    const first=seriesKey(a),second=seriesKey(b);
    return compare(first||a.title,second||b.title)||first.localeCompare(second)||volumeOrder(a,b);
  }
  const inProgress=b=>!!b.played&&!b.done&&!b.dnf&&!b.progressHidden;
  const narrators=b=>(b.narrator||'').split(/[,;]/).map(name=>name.trim()).filter(Boolean);
  // Only numbered volumes give us a reliable forward direction. Earlier
  // unmarked volumes remain on the shelf without becoming recommendations.
  function seriesPath(sorted){
    let through=-Infinity;
    for(const b of sorted)if(b.done&&b.volume!=null&&Number.isFinite(+b.volume))
      through=Math.max(through,+b.volume);
    return sorted.filter(b=>!b.done&&!b.dnf&&(through===-Infinity||
      (b.volume!=null&&Number.isFinite(+b.volume)&&+b.volume>through)));
  }
  function seriesGroups(books){
    const groups=new Map();
    for(const b of books){
      if(!b.series)continue;
      const key=seriesKey(b);
      if(!groups.has(key))groups.set(key,{name:b.series,books:[]});
      groups.get(key).books.push(b);
    }
    return [...groups.values()].sort((a,b)=>compare(a.name,b.name)).map(g=>{
      g.books.sort(volumeOrder);
      g.remaining=seriesPath(g.books);
      g.next=g.remaining.find(inProgress)||g.remaining[0];
      return g;
    });
  }
  // Preserve the first matching position in the chosen sort. Order volumes inside each stack.
  function seriesStacks(books){
    const stacks=[],byName=new Map();
    for(const book of books){
      const key=seriesKey(book);
      if(key && byName.has(key))byName.get(key).push(book);
      else{
        const stack=[book];
        stacks.push(stack);
        if(key)byName.set(key,stack);
      }
    }
    return stacks.map(stack=>stack.sort(volumeOrder));
  }
  // Only rotate the visible jackets. Opening a stack always uses the original reading order.
  function stackCovers(items,currentId){
    if(!items.length)return [];
    const active=items.find(b=>b.id===currentId && inProgress(b));
    const last=active||items.reduce((a,b)=>b.played>(a?.played||0)?b:a,null);
    const start=last?items.indexOf(last)+(last.done||last.dnf?1:0):0;
    const ordered=items.slice(start).concat(items.slice(0,start));
    const path=seriesPath(items);
    const first=active||(items.some(b=>b.done&&b.volume!=null)?
      (path.find(inProgress)||path[0]||items.filter(b=>b.done).at(-1)):
      ordered.find(b=>!b.done&&!b.dnf))||last||items[0];
    return [first,...ordered.filter(b=>b!==first)].slice(0,3);
  }
  function group(tracks,mode) {
    const groups = new Map();
    for (const t of tracks) {
      const match = t.name.match(/^(.*?)(?:\b(?:chapter|ch|track|part|disc|cd|book)\s*[-._ ]*)?(\d{1,4})(?:\b|[_ -])/i);
      const prefix = match?.[1].replace(/[- _.]+$/,'').trim();
      const volume=seriesFromText(t.name);
      const key = mode==='combine' ? 'all' :
        mode==='separate' || t.ext==='.m4b' ? t.src :
        volume ? [t.dir,'volume',volume.series,volume.volume].join('|') :
        !t.album&&/^(?:book|vol(?:ume)?\.?)\s*\d+/i.test(t.name) ? t.src :
        t.series&&t.volume!=null ? [t.dir,'series',t.series,t.volume].join('|') :
        t.album?.trim() ? [t.dir,'album',t.album.trim()].join('|') :
        match ? [t.dir,'parts',prefix].join('|') : t.src;
      const id = key.toLowerCase();
      if (!groups.has(id)) groups.set(id,{parts:[],prefix});
      groups.get(id).parts.push(t);
    }
    return Array.from(groups.values(),({parts,prefix}) => {
      parts.sort((a,b)=>number(a.disc)-number(b.disc) || number(a.track)-number(b.track) || compare(a.name,b.name));
      const t=parts[0];
      const title = parts.length>1 ? (t.album || prefix || t.folder || t.name) : (t.title || t.album || t.name);
      const b={title,author:t.author||'',narrator:parts.find(p=>p.narrator)?.narrator?.trim()||'',cover:parts.find(p=>p.cover)?.cover,tracks:parts,
        duration:sum(parts),pos:0,played:0,done:false,fav:false,shelves:[]};
      detectSeries(b);
      return b;
    });
  }

  function locate(book,pos) {
    let offset=0;
    for (const [i,track] of book.tracks.entries()) {
      if (pos<offset+track.seconds || i===book.tracks.length-1)
        return {track,i,offset,time:Math.max(0,pos-offset)};
      offset+=track.seconds;
    }
  }

  function chapters(book) {
    const result=[];
    let offset=0;
    for (const t of book.tracks) {
      const parts=(t.chapters||[]).filter(c=>Number.isFinite(c.start)&&c.start>=0&&c.start<t.seconds)
        .sort((a,b)=>a.start-b.start);
      if (!parts.length || parts[0].start>0.2)
        result.push({at:offset,title:t.title || t.name});
      for (const [i,c] of parts.entries()){
        if(i>0&&c.start===parts[i-1].start)continue;
        const at=offset+(i===0&&c.start<=.2?0:c.start);
        if(result.at(-1)?.at!==at)result.push({at,title:c.title || 'Chapter '+(result.length+1)});
      }
      offset+=t.seconds;
    }
    result.forEach((c,i)=>{c.seconds=(result[i+1]?.at??offset)-c.at;});
    return result;
  }
  function timeline(chapters,pos,duration,chapterTime){
    // Chapter starts are sorted by chapters(). Find the last start at or before the playhead.
    let lo=0,hi=chapters.length;
    while(lo<hi){
      const mid=(lo+hi)>>>1;
      if(chapters[mid].at<=pos)lo=mid+1;else hi=mid;
    }
    const index=lo-1;
    const chapter=chapters[index];
    const local=!!(chapterTime&&chapters.length>1&&chapter?.seconds>0);
    const start=local?chapter.at:0;
    const length=local?chapter.seconds:duration;
    return {index,local,start,length,elapsed:Math.max(0,Math.min(length,pos-start))};
  }
  function chapterEstimate(range,rate,now=Date.now()){
    if(!range?.local||!Number.isFinite(rate)||rate<=0)return null;
    const seconds=Math.max(0,range.length-range.elapsed)/rate;
    if(!Number.isFinite(seconds))return null;
    return {seconds:Math.ceil(seconds),finish:now+seconds*1000};
  }
  function dayKey(date){
    return [date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');
  }
  function finishDate(activity,id){
    return Object.values(activity.completed[id]||{}).sort().at(-1)||'';
  }
  function changeFinishDate(activity,id,date,today=dayKey(new Date())){
    const before=finishDate(activity,id);
    if(before===date)return '';
    if(!/^\d{4}-\d\d-\d\d$/.test(date)||date<'1000-01-01'||date>today||
       dayKey(new Date(date+'T12:00:00'))!==date)return 'Choose a valid date up to today.';
    const year=date.slice(0,4),oldYear=before.slice(0,4);
    const history=activity.completed[id]||{};
    if(year!==oldYear&&history[year])return 'This book already has a finish in that year. Choose another year.';
    if(before)delete history[oldYear];
    history[year]=date;
    activity.completed[id]=history;
    if(activity.earlier)activity.earlier=activity.earlier.filter(key=>key!==id);
    return '';
  }
  function addListening(days,seconds,end){
    if(!Number.isFinite(seconds)||seconds<=0)return;
    let cursor=end-seconds*1000;
    while(cursor<end){
      const date=new Date(cursor),key=dayKey(date);
      const next=Math.min(end,new Date(date.getFullYear(),date.getMonth(),date.getDate()+1).getTime());
      days[key]=(days[key]||0)+(next-cursor)/1000;
      cursor=next;
    }
  }
  function streaks(days,today=new Date()){
    let current=0,longest=0,last;
    for(const [key,seconds] of Object.entries(days).sort(([a],[b])=>a.localeCompare(b))){
      if(seconds<1)continue;
      const number=Date.parse(key+'T00:00:00Z')/86400000;
      current=last===number-1?current+1:1;
      longest=Math.max(longest,current);
      last=number;
    }
    const now=Date.parse(dayKey(today)+'T00:00:00Z')/86400000;
    return {current:last>=now-1?current:0,longest};
  }
  function readingYear({days,completed,earlier=[]},year){
    const months=Array.from({length:12},(_,i)=>({
      seconds:0,active:0,finishes:[],days:Array.from({length:new Date(year,i+1,0).getDate()},(_,index)=>{
        const key=dayKey(new Date(year,i,index+1));
        return {key,seconds:days[key]||0,finishes:[]};
      })
    }));
    let seconds=0,active=0;
    for(const month of months){
      for(const day of month.days){
        month.seconds+=day.seconds;
        if(day.seconds>=1)month.active++;
      }
      seconds+=month.seconds;
      active+=month.active;
    }
    const distinct=new Set(earlier),finished=[];
    for(const [id,history] of Object.entries(completed)){
      if(Object.keys(history).length)distinct.add(id);
      const date=history[year];
      if(!date)continue;
      const month=months[+date.slice(5,7)-1],day=month?.days[+date.slice(8)-1];
      if(day?.key!==date)continue;
      const entry={id,date};
      finished.push(entry);
      month.finishes.push(entry);
      day.finishes.push(entry);
    }
    return {months,seconds,active,finished,distinct:distinct.size,total:Object.values(days).reduce((a,b)=>a+b,0)};
  }
  function listeningDelta(sample,position,time){
    if(!sample)return 0;
    const elapsed=(time-sample.time)/1000;
    const seconds=(position-sample.position)/sample.rate;
    return seconds>0&&seconds<=elapsed+.35?seconds:0;
  }
  // Inverse of the reader's estimated audio-to-text mapping, including manual offsets.
  function resumePosition(b,now,enabled){
    return enabled && !b.done && b.pausedAt && now-b.pausedAt>=300000?Math.max(0,b.pos-10):b.pos;
  }
  function timeForWord(doc,b,chapters,section,word){
    if(b.reader.points?.length>1){
      const timing=typeof module!=='undefined'?require('./timing'):Timing;
      return timing.interpolate(b.reader.points,'word',word,'at',doc.words,b.duration);
    }
    const time=estimatedTime(doc,b,chapters,section,word)-(b.reader.correction||0);
    return Math.max(0,Math.min(b.duration,time));
  }
  function estimatedTime(doc,b,chapters,section,word){
    const index=section-(b.reader.shift||0),part=doc.sections[section];
    if(chapters[index]&&(doc.sections.length===chapters.length||Number.isInteger(b.reader.shift))){
      const start=chapters[index].at,end=chapters[index+1]?.at??b.duration;
      return start+(word-part.start)/Math.max(1,part.end-part.start)*(end-start);
    }
    return word/Math.max(1,doc.words)*b.duration;
  }
  function* findPassages(doc,text){
    const phrase=text.trim().replace(/[.*+?^$()|[\]\\]/g,'\\$&').replace(/\s+/g,'\\s+');
    if(!phrase)return;
    const pattern=new RegExp(phrase,'gi');
    for(const [section,s] of doc.sections.entries()){
      for(const [index,p] of s.blocks.entries()){
        let last=0,word=p.at;
        for(const hit of p.text.matchAll(pattern)){
          const start=hit.index,end=start+hit[0].length;
          word+=(p.text.slice(last,start).match(/\S+\s+/g)||[]).length;
          last=start;
          yield {section,index,word,start,end};
        }
      }
    }
  }
  // The cutoff is a DOM text offset, before normalisation or matching. Even an
  // expanded result can only contain text from before the selected occurrence.
  function* earlierPassages(doc,{section,index,offset,name}){
    const selected=doc.sections[section]?.blocks[index];
    if(!selected||!Number.isInteger(offset)||offset<0||offset>selected.text.length)return;
    const term=name.trim().normalize('NFC');
    if(!term||term.length>100)return;
    const literal=term.replace(/[.*+?^$()|[\]\\]/g,'\\$&').replace(/\s+/g,'\\s+').replace(/['’]/g,"['’]");
    const word='[\\p{L}\\p{M}\\p{N}_]';
    const pattern=new RegExp('(?<!'+word+')'+literal+'(?!'+word+')','giu');
    for(let i=section;i>=0;i--){
      const blocks=doc.sections[i].blocks;
      for(let j=i===section?index:blocks.length-1;j>=0;j--){
        const clipped=i===section&&j===index;
        const text=(clipped?blocks[j].text.slice(0,offset):blocks[j].text).normalize('NFC').trimEnd();
        const matches=Array.from(text.matchAll(pattern),m=>({start:m.index,end:m.index+m[0].length}));
        if(matches.length)yield {section:i,text,matches,clipped};
      }
    }
  }
  // Wrap display items onto physical planks without changing the user's shelf groups.
  function packShelf(items,available,gap){
    const planks=[[]];
    let used=0;
    for(const item of items){
      if(used&&used+gap+item.width>available){
        planks.push([]);used=0;
      }
      planks.at(-1).push(item);
      used+=(used?gap:0)+item.width;
    }
    return planks;
  }
  function moveDisplayItem(rows,key,row,index){
    const source=rows.find(r=>r.items.some(i=>i.key===key)),target=rows[row];
    if(!source||!target)return;
    const from=source.items.findIndex(i=>i.key===key);
    const [item]=source.items.splice(from,1);
    if(source===target&&index>from)index--;
    target.items.splice(Math.max(0,index),0,item);
  }
  function sessionEnd(book,chapters,rate,minutes){
    const limit=book.pos+rate*minutes*60;
    const candidates=[...chapters.map(c=>c.at),book.duration].filter(t=>t>book.pos&&t<=limit);
    return candidates.length?{end:Math.max(...candidates),boundary:true}:{end:Math.min(limit,book.duration),boundary:false};
  }
  const ratingValues=Object.freeze(Array.from({length:24},(_,i)=>(i+1)/4));
  const validRating=value=>value===0||ratingValues.includes(value);
  return {ratingValues,validRating,sessionEnd,compare,group,locate,chapters,timeline,chapterEstimate,detectSeries,seriesGroups,seriesStacks,stackCovers,seriesOrder,inProgress,narrators,dayKey,finishDate,changeFinishDate,addListening,streaks,readingYear,listeningDelta,timeForWord,estimatedTime,resumePosition,findPassages,earlierPassages,packShelf,moveDisplayItem};
})();
if(typeof module!=='undefined') module.exports=Library;
