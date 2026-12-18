'use strict';
// Serialize only the audio anchor and the user's note. Never copy a reader object,
// an EPUB path, section, word offset, chapter title or excerpt into a request.
function journalEdit(op,mark,nonce){
  if(op==='initial'||op==='dnf')return {op,nonce,value:!!mark};
  const result={op,nonce,id:mark.id};
  if(op!=='delete')Object.assign(result,{at:Math.max(0,Math.round(mark.at*1000)),
    created:Math.round(mark.created||0),note:mark.note||''});
  return result;
}
function journalClient({scope,items,id,read,store,apply,send,status}){
  let busy=false,again=false;
  async function sync(){
    const owner=scope();
    if(!owner)return;
    if(busy){again=true;return;}
    busy=true;
    try{
      const books=items();
      for(const b of books){
        if(owner!==scope())return;
        // Commit one mutation at a time. After a dropped response, resubmit
        // that exact nonce, never a new edit of a stale copy.
        for(let i=0;i<20;i++){
          const log=read(b),edit=log.pending?.[0];
          if(!edit)break;
          const key=id(b);
          const result=await send({action:'journal',books:[[key,log.rev||'']],edit});
          if(owner!==scope()||key!==id(b))return;
          const latest=read(b),row=result.journals?.[0];
          if(!row||latest.pending?.[0]?.nonce!==edit.nonce)throw Error('Missing bookmark receipt');
          const pending=latest.pending.slice(1);
          if(!pending.length)apply(b,row);
          store(b,{rev:row.rev,pending});
        }
        if(read(b).pending?.length)again=true;
      }
      for(let i=0;i<books.length;i+=16){
        if(scope()!==owner)return;
        const batch=books.slice(i,i+16).filter(b=>!read(b).pending?.length);
        if(!batch.length)continue;
        const request=batch.map(b=>[id(b),read(b).rev||'']);
        const {journals}=await send({action:'journal',books:request});
        if(scope()!==owner)return;
        if(journals?.length!==batch.length)throw Error('Invalid bookmark reply');
        journals.forEach((row,j)=>{
          const b=batch[j];
          if(!row||id(b)!==request[j][0]||read(b).pending?.length)return;
          apply(b,row);store(b,{rev:row.rev,pending:[]});
        });
      }
      status(true);
    }catch{if(scope()===owner)status(false);}
    finally{busy=false;if(again){again=false;setTimeout(sync,250);}}
  }
  function change(b,edit){
    const log=read(b);
    store(b,{...log,pending:[...(log.pending||[]),edit]});
    sync();
  }
  return {sync,change};
}
if(typeof module!=='undefined')module.exports={journalClient,journalEdit};
