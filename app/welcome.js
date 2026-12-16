'use strict';
const Welcome=(()=>{
  const tones=['Cosy','Adventurous','Playful','Minimal'];
  const period=h=>h<12?'morning':h<18?'afternoon':'evening';
  function greeting(name,h=new Date().getHours()){
    return 'Good '+period(h)+(name?', '+name:'');
  }
  function line(tone,b,now=Date.now()){
    if(tone==='Minimal')return b?.pos?'Continue listening':'Ready to start';
    const days=Math.floor((now-(b?.played||now))/86400000);
    if(b?.pos&&days>=2)return 'Welcome back. It’s been '+days+' days since your last listen.';
    const tail=b?.pos>=b?.duration*.9;
    if(tone==='Adventurous')return tail?'The end is in sight.':b?.pos?'Ready to pick up the trail?':'Where shall we go today?';
    if(tone==='Playful')return tail?'So close! One last stretch?':b?.pos?'Just one more chapter?':'First chapter, here we come.';
    return tail?'Almost there. Enjoy the last few pages.':b?.pos?'Settle in. Your place is saved.':'Make yourself comfortable.';
  }
  function profile(p,name){
    return {nickname:String(p?.name||name||'').slice(0,48),tone:tones.includes(p?.tone)?p.tone:tones[0],night:!!p?.night,room:['season','aurora','rain','fire','cover','plain'].includes(p?.room)?p.room:'day'};
  }
  function handoff(b,device='',now=Date.now()){
    if(!b||b.done||b.dnf||b.progressHidden||b.absConflict||b.absUnavailable||!b.played||b.pos<=0||b.pos>=b.duration)return '';
    const age=now-b.played;
    if(age< -300000||age>7*86400000)return '';
    if(!b.handoff)return device?'Windows':'';
    if(b.handoff.device===device&&device)return '';
    return ['Fire TV','Android','iPhone','browser','Audiobookshelf','Pagewave Connect'].includes(b.handoff.from)?b.handoff.from:'';
  }
  return {tones,greeting,line,profile,period,handoff};
})();
if(typeof module!=='undefined')module.exports=Welcome;
