'use strict';
// Scores travel as integer quarters. The last agreed score distinguishes a
// local edit from a device that simply hasn't seen the latest revision.
function ratingReplica({scope,items,read,write,send,notify}){
  let busy=false,again=false;
  async function sync(){
    const account=scope();
    if(!account)return;
    if(busy){again=true;return;}
    busy=true;
    try{
      const books=items();
      for(let i=0;i<books.length;i+=16){
        if(scope()!==account)return;
        const batch=books.slice(i,i+16);
        const rows=batch.map(b=>{
          const {id,score,base=0,rev=''}=read(b);
          return [id,score*4,base*4,rev];
        });
        const result=await send(rows);
        if(scope()!==account)return;
        if(!Array.isArray(result.rows)||result.rows.length!==rows.length)throw Error('Invalid rating reply');
        result.rows.forEach(([q,revision,conflict],j)=>{
          if(!Number.isInteger(q)||q<0||q>24||typeof revision!=='string'||!/^([a-f0-9]{16})?$/.test(revision)||
             typeof conflict!=='boolean'||(!revision&&(q||conflict)))throw Error('Invalid rating');
          const b=batch[j],current=read(b),[id,sent,base,rev]=rows[j];
          if(current.id!==id||rev!==(current.rev||'')||base!==(current.base||0)*4)return;
          const edited=current.score*4!==sent,remote=q/4;
          if(edited)again=true;
          if(conflict){
            if(current.other?.rev!==revision)write(b,{...current,other:{score:remote,rev:revision}});
          }else if(revision!==rev||current.other||remote*4!==sent){
            // Never discard a local edit made after this request left the device.
            const own=edited&&sent===q;
            if(!edited||own)write(b,{score:own?current.score:remote,base:remote,rev:revision});
            else if(current.score*4===base&&remote!==current.score)
              write(b,{...current,other:{score:remote,rev:revision}});
          }
        });
      }
      notify(true);
    }catch{if(account===scope())notify(false);}
    finally{busy=false;if(again){again=false;void sync();}}
  }
  function choose(b,local){
    const {score,other}=read(b);
    if(!other)return;
    write(b,{score:local?score:other.score,base:other.score,rev:other.rev});
    return sync();
  }
  return {sync,choose};
}
if(typeof module!=='undefined')module.exports=ratingReplica;

// Use the same hit regions for preview and selection. Include the empty
// margins at the edges of each star to make ¼ and a whole easy to target.
function starAt(button,x){
  const bounds=button.getBoundingClientRect();
  const part=Math.max(1,Math.min(4,Math.ceil(4*(x-bounds.left)/bounds.width)));
  return Number(button.dataset.value)-1+part/4;
}
