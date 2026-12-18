'use strict';
const Insights=(()=>{
  const lib=typeof module!=='undefined'?require('./library'):Library;
  const norm=s=>String(s||'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
  const tags=s=>[...new Set(String(s||'').split(/[,;|]/).map(v=>v.trim()).filter(Boolean))];
  const graphic=b=>/graphic\s*audio|dramati[sz]ed adaptation/i.test([b.title,b.series,b.narrator,b.editionLabel].join(' '));
  function title(b){
    return (b.title||'').replace(/\s*[(\[]?(?:unabridged|dramati[sz]ed adaptation|graphic\s*audio|(?<![./])\b(?:part\s*)?\d{1,2}\s*(?:of|\/)\s*\d{1,2}(?![./]\d))\b.*$/i,'')
      .replace(/\s*:\s*[^:]+,\s*book\s*\d+.*$/i,'').trim()||b.title||'';
  }
  function key(b){
    if(b.workId)return 'custom:'+b.workId;
    if(!norm(b.author)||/^unknown\b/.test(norm(b.author))||!norm(title(b)))return 'only:'+b.id;
    return 'match:'+norm(b.author)+'|'+norm(title(b));
  }
  function edition(b){
    const part=b.title.match(/(?<![./])\b(?:part\s*)?(\d{1,2})\s*(?:of|\/)\s*(\d{1,2})\b(?![./]\d)/i);
    return b.editionLabel||((graphic(b)?'GraphicAudio':/abridged/i.test(b.title)&&!/unabridged/i.test(b.title)?'Abridged':'Audiobook')+
      (part?' · Part '+part[1]+' of '+part[2]:''));
  }
  function works(books){
    const grouped=new Map();
    for(const b of books){
      const k=key(b);
      if(!grouped.has(k))grouped.set(k,[]);
      grouped.get(k).push(b);
    }
    return [...grouped.values()];
  }
  const presets={epic:'Epic fantasy',short:'Short listens',series:'Unfinished series',read:'Read along',six:'Six-star favourites',cast:'Dramatised editions'};
  function inCollection(b,preset){
    switch(preset){
      case 'epic':return /\bfantasy\b/i.test([b.genre,b.themes].join(' '))&&(/\bepic\b/i.test([b.genre,b.themes].join(' '))||b.duration>=12*3600);
      case 'short':return b.duration>0&&b.duration<=6*3600;
      case 'series':return !!b.series&&!b.done&&!b.dnf;
      case 'read':return !!(b.reader?.epub||b.absEpub);
      case 'six':return b.rating===6;
      case 'cast':return graphic(b);
      default:return false;
    }
  }
  const themes=[
    ['Magic',/\b(magic|witch|wizard|sorcerer|mage|magical)\w*/i],
    ['Space travel',/\b(space|galax|planet|interstellar|starship)\w*/i],
    ['Survival',/\b(surviv|apocalyp|wilderness|dystopi)\w*/i],
    ['Mystery',/\b(mystery|detective|crime|investigat)\w*/i],
    ['Power & politics',/\b(kingdom|throne|empire|politic|dynast)\w*/i],
    ['Adventure',/\b(quest|adventure|expedition|journey)\w*/i]
  ];
  function dna(books,activity){
    const time=new Map(),hours=Array(24).fill(0),week=Array(7).fill(0);
    for(const [day,row] of Object.entries(activity?.records||{})){
      for(const [id,n] of Object.entries(row.books||{}))time.set(id,(time.get(id)||0)+n);
      (row.hours||[]).forEach((n,i)=>{hours[i]+=n;});
      week[new Date(day+'T12:00:00').getDay()]+=Object.values(row.books||{}).reduce((s,v)=>s+v,0);
    }
    function ranked(values){
      const list=new Map();
      for(const b of books){
        const seconds=time.get(b.id)||0;
        if(b.dnf||!(seconds||b.rating||b.done||b.fav||b.pos>0))continue;
        const score=(b.rating||0)+(b.fav?3:0)+(b.done?2:0)+Math.min(seconds/3600,3)+(!b.done&&b.pos>0?1:0);
        for(const [id,name] of new Map(values(b).map(v=>[norm(v),v]))){
          if(!id||/^unknown\b/.test(id))continue;
          if(!list.has(id))list.set(id,{name,books:[],score:0,seconds:0});
          const group=list.get(id);
          group.books.push(b);group.score+=score;group.seconds+=seconds;
        }
      }
      return [...list.values()].sort((a,b)=>b.score-a.score||lib.compare(a.name,b.name));
    }
    return {hours,week,genres:ranked(b=>tags(b.genre)),narrators:ranked(lib.narrators),authors:ranked(b=>tags(b.author)),
      themes:ranked(b=>tags(b.themes).length?tags(b.themes):themes.filter(([,re])=>re.test([b.title,b.genre,b.series].join(' '))).map(([v])=>v))};
  }
  function path(books,name,plan={},order='recommended',published={}){
    const extra=new Set(plan.extra||[]);
    const list=books.filter(b=>b.series?.toLowerCase().trim().replace(/\s+/g,' ')===name.toLowerCase().trim().replace(/\s+/g,' ')||extra.has(b.id)).sort(lib.seriesOrder);
    const rank=new Map((plan.ids||[]).map((id,i)=>[id,i]));
    const value=b=>order==='publication'?(b.publication||published[b.id]||'9999-99-99'):
      order==='chronology'?(plan.chrono?.[b.id]??Infinity):(rank.get(b.id)??Infinity);
    return list.sort((a,b)=>order==='publication'?value(a).localeCompare(value(b)):value(a)-value(b));
  }
  function validDate(s){
    return /^\d{4}-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
  }
  function calendar(entries,prefs,today,past=false){
    const authors=new Set((prefs.authors||[]).map(norm)),series=new Set((prefs.series||[]).map(norm));
    const seen=new Set(),result=[];
    for(const e of [...(prefs.manual||[]),...entries]){
      if(!validDate(e.date)||(e.date<today)!==past)continue;
      if(!e.manual&&!authors.has(norm(e.author))&&!tags(e.author).some(a=>authors.has(norm(a)))&&!series.has(norm(e.series)))continue;
      const k=[norm(e.title),norm(e.author),e.date].join('|');
      if(seen.has(k))continue;
      seen.add(k);result.push({...e,days:(Date.parse(e.date)-Date.parse(today))/86400000});
    }
    return result.sort((a,b)=>(past?-1:1)*a.date.localeCompare(b.date)||lib.compare(a.title,b.title));
  }
  function diagnose(books){
    const issues=[],tracks=new Map(),numbers=new Map(),copies=new Map();
    function flag(b,kind,reason){issues.push({b,kind,reason});}
    for(const b of books){
      if(!b.title?.trim()||!b.author?.trim()||/^unknown\b/i.test(b.author))flag(b,'Metadata','Check the title and author');
      if(!b.narrator?.trim())flag(b,'Metadata','Narrator missing');
      if(b.series&&b.volume==null)flag(b,'Metadata','Series volume missing');
      if(b.absUnavailable)flag(b,'Audio','Unavailable on Audiobookshelf');
      if(!b.tracks?.length||!Number.isFinite(b.duration)||b.duration<=0)flag(b,'Audio','No playable duration');
      const num=norm(b.series)+'|'+b.volume;
      if(b.series&&b.volume!=null){
        const prev=numbers.get(num);
        if(prev&&key(prev)!==key(b))flag(b,'Metadata','Volume '+b.volume+' also used by '+prev.title);
        numbers.set(num,b);
      }
      const signature=key(b)+'|'+norm(edition(b))+'|'+norm(b.narrator)+'|'+Math.round(b.duration);
      const prev=copies.get(signature);
      if(prev)flag(b,'Duplicates','Same edition and runtime as '+prev.title);
      copies.set(signature,b);
      if(b.tracks?.length===1&&b.duration>=3600&&!b.tracks[0].chapters?.length)
        flag(b,'Chapters','No chapter markers in this long recording');
      let last=0;
      for(const t of b.tracks||[]){
        if(!t.src||!(t.seconds>0))flag(b,'Audio','Missing source or invalid track length');
        if(t.src){
          const first=tracks.get(t.src);
          if(first)flag(b,'Duplicates','Shares a track with '+first.title);
          else tracks.set(t.src,b);
        }
        let start=-1;
        for(const c of t.chapters?.length?t.chapters:[{title:t.title||t.name,start:0}]){
          if(!Number.isFinite(c.start)||c.start<0||c.start>=t.seconds||c.start<=start)flag(b,'Chapters','Check chapter timing in '+(t.name||'audio track'));
          start=c.start;
          const n=Number(String(c.title||'').match(/^\s*(?:chapter|ch\.?|track)\s*(\d+)\b/i)?.[1]);
          if(n&&last&&n>last+1)flag(b,'Chapters','Numbering jumps from '+last+' to '+n);
          if(n)last=n;
        }
      }
    }
    return issues;
  }
  return {hasEpub:b=>!!(b.reader?.epub||b.absEpub),norm,tags,edition,title,key,works,presets,inCollection,dna,path,validDate,calendar,diagnose};
})();
if(typeof module!=='undefined')module.exports=Insights;
