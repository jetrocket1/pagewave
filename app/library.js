'use strict';
const Library = (() => {
  const collator = new Intl.Collator('en', { numeric:true, sensitivity:'base' });
  const compare = (a,b) => collator.compare(a,b);
  const number = n => parseInt(n,10) || 0;
  const sum = tracks => tracks.reduce((n,t) => n + t.seconds,0);
  function group(tracks,mode) {
    const groups = new Map();
    for (const t of tracks) {
      const match = t.name.match(/^(.*?)(?:\b(?:chapter|ch|track|part|disc|cd|book)\s*[-._ ]*)?(\d{1,4})(?:\b|[_ -])/i);
      const prefix = match?.[1].replace(/[- _.]+$/,'').trim();
      const key = mode==='combine' ? 'all' :
        mode==='separate' || t.ext==='.m4b' ? t.src :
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
      return {title,author:t.author||'',cover:parts.find(p=>p.cover)?.cover,tracks:parts,
        duration:sum(parts),pos:0,played:0,done:false,fav:false,shelves:[]};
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
      const parts=t.chapters.filter(c=>c.start<t.seconds);
      if (!parts.length || parts[0].start>0.2)
        result.push({at:offset,title:t.title || t.name});
      for (const c of parts)
        result.push({at:offset+c.start,title:c.title || 'Chapter '+(result.length+1)});
      offset+=t.seconds;
    }
    return result;
  }
  return {compare, group, locate, chapters};
})();
if(typeof module!=='undefined') module.exports=Library;
