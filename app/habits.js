'use strict';
const habitLibrary=typeof module!=='undefined'?require('./library'):Library;
const Habits=(()=>{
  function note(activity,b,seconds,end,speed=1,device='Windows'){
    if(!b||!Number.isFinite(seconds)||seconds<=0||seconds>15)return;
    const day=new Date(end),key=habitLibrary.dayKey(day);
    const records=activity.records??={};
    const row=records[key]??={books:{},hours:Array(24).fill(0),fast:0,max:0};
    row.books[b.id]=(row.books[b.id]||0)+seconds;
    row.hours[day.getHours()]+=seconds;
    if(speed>=1.5)row.fast+=seconds;
    // A gap of five minutes, a book change or a device change starts a new visit.
    const visits=activity.visits??=[];
    const prev=visits.at(-1);
    let visit=prev;
    if(!prev||prev.book!==b.id||prev.device!==device||end<prev.end||end-prev.end>=300000||prev.date!==key){
      visit={id:crypto.randomUUID(),book:b.id,device,date:key,start:Math.round(end-seconds*1000),seconds:0,media:0};
      visits.push(visit);
    }
    visit.end=end;visit.seconds+=seconds;visit.media+=speed*seconds;
    const session=activity.run;
    const length=(session&&session.id===b.id&&end>=session.end&&end-session.end<300000?session.length:0)+seconds;
    activity.run={id:b.id,length,end};
    row.max=Math.max(row.max,length);
  }
  function winner(values){
    return Object.entries(values).filter(([,s])=>s>0).sort((a,b)=>b[1]-a[1])[0]?.[0];
  }
  function typical(activity){
    const hours=Array(24).fill(0);
    for(const row of Object.values(activity.records||{}))row.hours.forEach((s,i)=>hours[i]+=s);
    return Number(winner(hours));
  }
  function fit(books,minutes,rate){
    const limit=minutes*60;
    return books.filter(b=>!b.done&&!b.dnf&&b.duration>b.pos).map(b=>{
      const end=habitLibrary.chapters(b).find(c=>c.at>b.pos+.01)?.at||b.duration;
      const speed=b.speed||rate||1,rest=(b.duration-b.pos)/speed;
      const full=rest<=limit;
      return {b,full,seconds:full?rest:(end-b.pos)/speed};
    }).filter(p=>p.seconds>0&&p.seconds<=limit).sort((a,b)=>Number(b.full)-Number(a.full)||b.seconds-a.seconds)[0];
  }
  function learnTimer(activity,minutes){
    if(!Number.isSafeInteger(minutes)||minutes<1||minutes>180)return;
    const timers=activity.timers??={};
    timers[minutes]=(timers[minutes]||0)+1;
  }
  function usual(activity){
    const n=winner(activity.timers||{});
    return n&&activity.timers[n]>=2?Number(n):0;
  }
  function suggestions(area){
    if(!state.books.length||state.dashboard?.suggest===false)return;
    const panel=document.createElement('section');panel.className='routine';
    const hour=typical(state.activity);
    panel.innerHTML='<label>Time to listen <select id="fitMinutes">'+[10,15,30,45,60,90].map(n=>'<option value="'+n+'">'+n+' min</option>').join('')+'</select></label><div id="fitPick"></div>';
    const first=area.querySelector('.homeLead');
    if(first)first.after(panel);else area.prepend(panel);
    const select=$('fitMinutes');
    select.value=String(state.freeMinutes||30);
    function pick(){
      const result=fit(state.books,+select.value,state.defaultRate);
      const hint=Number.isInteger(hour)&&!state.trackingPaused?' · You often listen around '+hour+':00':'';
      $('fitPick').innerHTML=result?'<button data-id="'+esc(result.b.id)+'" data-do="details">'+esc(result.b.title)+'</button><small>'+(result.full?'Finish this book':'Next chapter break')+' in '+duration(result.seconds)+hint+'</small>':'No chapter fits yet. Try a longer slot.';
    }
    select.onchange=()=>{state.freeMinutes=+select.value;saved();pick();};
    pick();
  }
  return {note,winner,typical,fit,usual,learnTimer,suggestions};
})();
if(typeof module!=='undefined')module.exports=Habits;
