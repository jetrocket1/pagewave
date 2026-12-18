'use strict';
const JourneyData=(()=>{
  const lib=typeof module==='undefined'?Library:require('./library');
  const total=(xs,f=x=>x)=>xs.reduce((n,x)=>n+f(x),0);
  const span=(a,b)=>Math.round((Date.parse(b)-Date.parse(a))/86400000);
  const average=xs=>xs.length?total(xs)/xs.length:null;
  function rank(entries){
    const groups=new Map();
    for(const [name,weight,b] of entries){
      if(!name||!weight)continue;
      if(!groups.has(name))groups.set(name,{name,value:0,books:new Set()});
      const g=groups.get(name);g.value+=weight;if(b)g.books.add(b);
    }
    return [...groups.values()].sort((a,b)=>b.value-a.value);
  }
  function report(activity,books,year,now=new Date()){
    const prefix=year+'-',includes=date=>date?.startsWith(prefix);
    const yearData=lib.readingYear(activity,year);
    const weekdays=Array(7).fill(0),hours=Array(24).fill(0),logs=new Map();
    const entries=books.map(b=>{
      const finish=activity.completed[b.id]?.[year];
      const row={b,finish,visits:[],days:[],seconds:0};
      logs.set(b.id,row);
      return row;
    });
    for(const [date,n] of Object.entries(activity.days))if(includes(date))weekdays[(new Date(date+'T12:00:00').getDay()+6)%7]+=n;
    for(const [date,row] of Object.entries(activity.records||{})){
      if(includes(date))row.hours.forEach((n,i)=>hours[i]+=n);
      for(const [id,n] of Object.entries(row.books)){
        const log=logs.get(id);if(!log||n<=0)continue;
        if(!log.first||date<log.first)log.first=date;
        if(includes(date)){log.days.push(date);log.seconds+=n;}
      }
    }
    const visits=(activity.visits||[]).filter(v=>includes(v.date));
    for(const v of visits)logs.get(v.book)?.visits.push(v);
    const listened=total(visits,v=>v.seconds),media=total(visits,v=>v.media);
    const linked=entries.filter(r=>r.seconds||r.finish);
    const genres=rank(linked.map(r=>[r.b.genre||'Uncategorised',r.seconds,r.b]));
    const devices=rank(visits.map(v=>[v.device,v.seconds,logs.get(v.book)?.b]));
    const narrators=rank(linked.flatMap(r=>lib.narrators(r.b).map(n=>[n,r.seconds,r.b])));
    const series=rank(linked.map(r=>[r.b.series,r.seconds,r.b]));
    const ratings=lib.ratingValues.map(value=>linked.filter(r=>r.b.rating===value));
    const elapsed=linked.filter(r=>r.finish&&r.first&&r.finish>=r.first).map(r=>span(r.first,r.finish)+1);
    const today=lib.dayKey(now),yearDays=span(year+'-01-01',(year+1)+'-01-01');
    const passed=Math.max(1,Math.min(yearDays,span(year+'-01-01',today)+1));
    const remain=yearDays-passed+1;
    const goal=activity.goals[year]||{};
    const forecast={hours:yearData.seconds/3600*yearDays/passed,books:yearData.finished.length*yearDays/passed,
      daily:goal.hours?Math.max(0,goal.hours*3600-yearData.seconds)/remain:null,
      perMonth:yearData.finished.length*yearDays/passed/12};
    return {...yearData,year,weekdays,hours,entries,linked,genres,devices,narrators,series,ratings,visits,listened,
      speed:listened?media/listened:null,saved:media-listened,session:average(visits.map(v=>v.seconds)),
      meanDays:average(elapsed),forecast,previous:lib.readingYear(activity,year-1).months};
  }
  function outlook(books,activity,rate,now=new Date()){
    const remaining=b=>b.done||b.dnf?0:Math.max(0,b.duration-(b.pos||0))/(b.speed||rate||1);
    const days=Array.from({length:28},(_,i)=>lib.dayKey(new Date(now.getFullYear(),now.getMonth(),now.getDate()-i)));
    const pace=total(days,d=>activity.days[d]||0)/28;
    const eta=seconds=>pace&&seconds>0?Math.ceil(seconds/pace):null;
    const totals=new Map();
    for(const row of Object.values(activity.records||{}))for(const [id,n] of Object.entries(row.books))totals.set(id,(totals.get(id)||0)+n);
    const groups=lib.seriesGroups(books).map(g=>{
      const items=g.books,rated=items.filter(b=>b.rating).sort((a,b)=>b.rating-a.rating);
      const seconds=total(items,remaining),invested=total(items,b=>totals.get(b.id)||0);
      const gaps=[];
      for(let i=1;i<items.length;i++){
        const date=lib.finishDate(activity,items[i-1].id);
        if(!date)continue;
        const first=Object.keys(activity.records||{}).filter(k=>activity.records[k].books[items[i].id]>0).sort()[0];
        if(first&&first>=date)gaps.push(span(date,first));
      }
      return {...g,seconds,invested,rated,average:average(rated.map(b=>b.rating)),eta:eta(seconds),
        gap:average(gaps),done:items.filter(b=>b.done).length};
    });
    return {groups,pace,eta,remaining,backlog:total(books,remaining)};
  }
  function milestones(activity,books){
    const finished=books.filter(b=>Object.keys(activity.completed[b.id]||{}).length);
    const series=lib.seriesGroups(books).filter(g=>g.books.length>1&&g.books.every(b=>finished.includes(b)));
    const days=Object.values(activity.days);
    return [
      ['Marathon','5 hours in one day',Math.max(0,...days)/18000,'mountain'],
      ['Completionist','Finish every owned book in a series of two or more',series.length,'laurel'],
      ['The Century','Finish 100 different books',finished.length/100,''],
      ['After midnight','50 hours between midnight and 6 am',total(Object.values(activity.records||{}),r=>total(r.hours.slice(0,6)))/180000,''],
      ['World traveller','Finish books in 20 series',new Set(finished.map(b=>b.series).filter(Boolean)).size/20,''],
      ['The Epic','Finish a 40-hour book',Math.max(0,...finished.map(b=>b.duration))/144000,'crown'],
      ['The Devoted','Reach a 100-day streak',lib.streaks(activity.days).longest/100,''],
      ['Collector','Collect 100 recordings',books.length/100,''],
      ['Immortal','Listen for 1,000 hours',total(days)/3600000,'']
    ];
  }
  return {report,outlook,rank,span,average,milestones};
})();
if(typeof module!=='undefined')module.exports=JourneyData;
