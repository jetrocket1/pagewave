'use strict';
const Celebrate=(()=>{
  const lib=typeof module!=='undefined'?require('./library'):Library;
  function badges(activity,books){
    let night=0,fast=0,longest=0,fantasy=0;
    const totals=new Map(),genres=new Set(),series=new Map();
    for(const row of Object.values(activity.records||{})){
      row.hours.forEach((n,h)=>{if(h>=21||h<6)night+=n;});
      fast+=row.fast;
      longest=Math.max(longest,row.max);
      for(const [id,n] of Object.entries(row.books))totals.set(id,(totals.get(id)||0)+n);
    }
    for(const b of books){
      const genre=b.genre?.trim().toLowerCase(),time=totals.get(b.id)||0;
      if(time&&genre){genres.add(genre);if(genre.includes('fantasy'))fantasy+=time;}
      if(b.series&&Object.keys(activity.completed?.[b.id]||{}).length){
        const key=b.series.trim().toLowerCase();
        series.set(key,(series.get(key)||0)+1);
      }
    }
    return [
      ['Night Owl','30 min after 9 pm or before 6 am',night/1800,'moon'],
      ['Fantasy Explorer','30 min of fantasy',fantasy/1800,'compass'],
      ['Speed Reader','30 min at 1.5× or faster',fast/1800,'beacon'],
      ['Series Devourer','Finish two books in one series',Math.max(0,...series.values())/2,'cup'],
      ['Marathon Listener','One hour in a single session',longest/3600,'beacon'],
      ['World Traveller','Listen to three genres',genres.size/3,'compass']
    ];
  }
  function collection(){
    const list=badges(state.activity,state.books);
    return '<h3>Reading personalities · '+list.filter(a=>a[2]>=1).length+' / 6</h3><div class="awardList">'+list.map(([name,desc,p,kind])=>
      '<div class="award '+(p>=1?'earned':'')+'">'+ornamentArt(kind)+'<div><b>'+name+'</b><small>'+desc+'</small><progress max="1" value="'+Math.min(1,p)+'"></progress><small>'+(p>=1?'Collected':Math.floor(p*100)+'%')+'</small></div></div>').join('')+'</div><h3>Achievements</h3>';
  }
  function next(b,books){
    const group=lib.seriesGroups(books).find(g=>g.books.includes(b));
    return group?.books.slice(group.books.indexOf(b)+1).find(x=>!x.done&&!x.dnf);
  }
  function finish(b){
    if(state.trackingPaused||state.dashboard?.tone==='Minimal'||dialog.open||!$('reader').hidden)return;
    const after=next(b,state.books);
    modal('Book finished','<section class="lastPage">'+ornamentArt('cup')+'<h2>'+esc(b.title)+'</h2><p>Another story in your passport.</p>'+
      ratingControls(b)+'<div>'+(after?'<button type="button" id="nextStory">Up next · '+esc(after.title)+'</button>':'')+
      '<button type="button" data-do="passport">View passport</button></div></section>');
    if(after)$('nextStory').onclick=()=>details(after);
  }
  return {badges,collection,next,finish};
})();
if(typeof module!=='undefined')module.exports=Celebrate;
