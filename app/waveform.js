'use strict';

const Waveform=(()=>{
  // Match Audio.Waveform. Each decoded tile is at most 12 KB.
  const span=600,hz=20;
  function windowAt(duration,pos,previous){
    const length=Math.min(60,Math.max(1,Math.floor(duration/3)),duration);
    let start=previous?.start;
    if(previous?.length!==length||pos<start||pos>=start+length||start+length>duration)
      start=Math.max(0,Math.min(Math.floor(pos-length/2),duration-length));
    return {start,length,elapsed:pos-start};
  }
  function segments(tracks,start,length){
    const parts=[];
    let offset=0;
    for(const track of tracks){
      if(offset>=start+length)break;
      if(offset+track.seconds<=start){offset+=track.seconds;continue;}
      const end=Math.min(track.seconds,start+length-offset);
      for(let tile=Math.max(0,Math.floor((start-offset)/span));tile*span<end;tile++){
        parts.push({src:track.src,tile,at:offset+tile*span,until:offset+Math.min(track.seconds,(tile+1)*span)});
      }
      offset+=track.seconds;
    }
    return parts;
  }
  // Reduce decoded samples to screen columns. Missing regions keep the ordinary
  // line. RMS reveals quiet passages without letting one transient fill a bar.
  function columns(parts,start,length,n){
    const sum=new Float64Array(n),count=new Uint32Array(n);
    for(const {at,until,levels} of parts){
      if(!levels)continue;
      const from=Math.max(0,Math.floor((start-at)*hz));
      const to=Math.min(levels.length,Math.ceil((Math.min(until,start+length)-at)*hz));
      for(let i=from;i<to;i++){
        const col=Math.max(0,Math.min(n-1,Math.floor((at-start+i/hz)*n/length)));
        count[col]++;sum[col]+=levels[i]*levels[i];
      }
    }
    for(let i=0;i<n;i++)sum[i]=count[i]?Math.sqrt(sum[i]/count[i]):-1;
    return sum;
  }
  function timestamp(text){
    const match=/^(?:(\d+):)?(\d+):([0-5]\d)(?:\.(\d))?$/.exec(text.trim());
    if(!match||match[1]&&Number(match[2])>=60)return null;
    return Number(match[1]||0)*3600+Number(match[2])*60+Number(match[3])+Number(match[4]||0)/10;
  }
  return {windowAt,segments,columns,timestamp};
})();
if(typeof module!=='undefined')module.exports=Waveform;
