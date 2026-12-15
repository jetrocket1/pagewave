'use strict';
// Each print is painted once at the target resolution. Only the moving details
// are drawn on subsequent frames. Coordinates are in a 1280 x 720 landscape.
const storyScenes={
  spires:'Tempest spires',vale:'The elder valley',pack:'Winter pack',
  neon:'Neon harbour',station:'Skyport Nine',orbit:'The outer rings',sands:'Amber crossing'
};
function storyLandscape(canvas,kind){
  const still=document.createElement('canvas');
  still.width=canvas.width;still.height=canvas.height;
  const scale=canvas.width/1280,pi=Math.PI;
  let c=still.getContext('2d',{alpha:false}),seed=637;
  c.scale(scale,canvas.height/720);
  const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  const dots=Array.from({length:260},()=>[rand()*1280,rand()*720,rand(),rand()]);
  function rect(color,x,y,w,h){c.fillStyle=color;c.fillRect(x,y,w,h);}
  function path(color,d){c.fillStyle=color;c.fill(new Path2D(d));}
  function stroke(color,width,d){
    c.strokeStyle=color;c.lineWidth=width;c.stroke(new Path2D(d));
  }
  function ellipse(color,x,y,r,b=r,angle=0){
    c.fillStyle=color;c.beginPath();c.ellipse(x,y,r,b,angle,0,pi*2);c.fill();
  }
  function stops(gradient,colors){
    colors.forEach((color,i)=>gradient.addColorStop(i/(colors.length-1),color));
    return gradient;
  }
  const linear=(y,end,...colors)=>stops(c.createLinearGradient(0,y,0,end),colors);
  const radial=(x,y,r,...colors)=>stops(c.createRadialGradient(x,y,0,x,y,r),colors);
  const sky=(...colors)=>rect(linear(0,720,...colors),0,0,1280,720);
  const halo=(x,y,r,color)=>ellipse(radial(x,y,r,color,'transparent'),x,y,r);
  function at(x,y,size,draw,angle=0){
    c.save();c.translate(x,y);c.scale(size,size);c.rotate(angle);draw();c.restore();
  }
  function stars(n){
    for(let i=0;i<n;i++){
      const x=rand()*1280,y=rand()*600,r=rand()**5*1.3+.22;
      ellipse(i%3?'#e1f6ffb5':'#ffdfb8',x,y,r);
      if(i%53===0){
        halo(x,y,17,'#7bd6ff90');
        rect('#dcfbff',x-5,y,10,.7);rect('#fff',x,y-5,.7,10);
      }
    }
  }
  function peak(x,y,size,shadow,light){
    at(x,y,size,()=>{
      path(shadow,'M-224 235L-119 116L-83 103L-48 43L-33 45L0 0L30 26L68 88L89 83L171 183L234 235Z');
      path(light,'M-224 235L-119 116L-83 103L-48 43L-33 45L0 0L-18 52L-6 49L-84 145L-63 104L-104 133L-98 123Z');
      path(light,'M90 84L71 131L70 109L35 139L68 88ZM-1 0L29 27L29 52Z');
    });
  }
  function tree(x,y,h,col){
    rect(col,x-h*.016,y-h,h*.032,h);
    for(let k=0;k<13;k++){
      const v=y-h+h*k/15,w=h*(.034+.011*k);
      c.beginPath();c.moveTo(x,v-h*.09);
      for(let j=-6;j<=6;j++)c.lineTo(x+j*w/6,v+h*(.026+rand()*.05+.008*Math.abs(j)));
      c.fill();
    }
  }
  function forest(y,amp,color,size){
    for(let x=-4;x<=1300;x+=Math.max(3,size*.08)){
      const level=y+amp*Math.sin(x/149)+Math.sin(x/51)*15;
      rect(color,x-3,level,18,720-level);
      tree(x,level+8,size*(.3+rand()*.86),color);
    }
  }
  function birds(t,color,n){
    for(let i=0;i<n;i++){
      const [x,y,r]=dots[i],wing=Math.sin(t*3+x)*4;
      at((x+t*9)%1320-20,120+y*.32+Math.sin(t*.6+x)*5,.26+r*.8,()=>{
        stroke(color,1.8,'M-9 '+wing+'Q-4 -2 0 2Q4 -2 9 '+wing);
      });
    }
  }
  let motion;

  if(kind==='spires'){
    sky('#100e31','#422b77','#ea96c8','#76c2ef','#231744');
    stars(920);halo(854,196,310,'#94ecff8a');
    ellipse(linear(54,290,'#fffce3','#f9d9ff44'),829,171,109);
    ellipse('#a6ebff',976,81,22);
    // Long wind-cut clouds break around the moons.
    for(let j=0;j<8;j++){
      const side=j%2?-40:1280;
      for(let i=0;i<23;i++){
        const dx=rand()*530;
        ellipse(j<4?'#2e245cd0':'#5339828a',side+(j%2?dx:-dx),j*36+rand()*45-dx*.04,40+rand()*240,5+rand()*23,j%2?-.1:.1);
      }
    }
    const vein='M390 116L418 185L402 198L457 253L435 248L481 325L475 360L526 437M405 197L356 229L330 291M454 283L507 302L559 367';
    stroke('#91cfff32',14,vein);stroke('#c3eaff80',4,vein);stroke('#fff6ff',1.8,vein);
    function shard(x,y,s,shade,edge,a){
      at(x,y,s,()=>{
        path(shade,'M-40 361L-29 54L0 0L31 64L46 361Z');
        path(edge,'M0 0L-29 54L-4 68L31 64L4 53ZM-4 68L-29 54L-40 361Z');
        path('#acfbff69','M-5 63L-2 67L-27 350Z');
      },a);
    }
    for(let i=0;i<32;i++)shard(i*43,305+rand()*124,rand()*.44+.44,'#7652a0','#b199e6',rand()*.23-.11);
    rect(linear(441,720,'#776ccc','#29133d'),0,441,1280,300);
    for(let i=0;i<1800;i++)rect('#ecddff35',rand()*1280,445+rand()*200,rand()*29,rand()*2);
    for(const [x,y,s,a] of [[94,184,1.48,.09],[219,283,1,-.08],[686,241,.73,-.04],[982,113,1.34,.08],[1053,218,1,.03],[1140,304,.96,-.12]]){
      shard(x,y,s,'#251d56','#746bd1',a);halo(x,y,42,'#79faffbb');
    }
    path('#160f33','M0 403L164 476L255 471L388 579L487 614L636 627L754 601L751 585L825 578L850 504L937 472L1081 465L1280 389V720H0Z');
    for(let i=0;i<20;i++)shard(i%2?rand()*320:990+rand()*300,440+rand()*135,rand()*.78+.45,'#151331','#392b6d',rand()*.52-.26);
    motion=t=>{
      halo(448,241,165,'rgba(164,206,255,'+(.25+.18*Math.cos(t*1.5))+')');
      for(const [x,y,r,v] of dots){
        const a=(x+t*(8+v*33))%1320-20,b=y+Math.sin(t*.8+x)*12;
        if(r>.93)halo(a,b,14,'#89efff88');
        ellipse('#b2faff',a,b,r*1.5,r*2.3,.7);
      }
    };
  }

  if(kind==='vale'){
    sky('#376a80','#a4cbb5','#ffe9a2','#a3a953','#303f34');
    halo(381,235,310,'#fff8c5');ellipse('#fff7ce',381,235,45);
    for(let i=0;i<90;i++)ellipse('#fcf3cf38',rand()*1280,82+rand()*172,40+rand()*161,rand()*13,-.045);
    for(let x=0;x<1300;x+=119)peak(x,135+rand()*120,.95,'#648f8c','#dce2be');
    forest(378,26,'#547d66',26);
    path('#90a469','M0 440Q280 307 660 488Q910 310 1280 425V720H0Z');
    path('#507863','M0 314Q248 370 441 496Q598 581 845 374Q1134 332 1280 240V720H0Z');
    path('#295951','M568 595L707 456L744 478L774 368L868 337L983 354L1000 422L1280 480V720H500Z');
    // Tiered riverside citadel with tapering slate roofs and arched galleries.
    function tower(x,y,s){
      at(x,y,s,()=>{
        path('#ffebbc','M-18 0H18L21 118H-23Z');
        path('#ada887','M0 0H18L21 118H0Z');
        path('#244957','M-27 1Q-8 -23 0 -81Q9 -23 27 1Z');
        path('#659193','M-27 1Q-8 -23 0 -81L-8 1Z');
        rect('#fff0be',-1,-96,2,26);
        path('#963e25','M0 -95L29 -89L0 -83Z');
        for(let j=0;j<3;j++)for(const dx of [-11,-3,6]){
          rect('#506259',dx,11+j*30,4,12);ellipse('#506259',dx+2,11+j*30,2);
        }
        rect('#f9d796',-22,31,44,4);
      });
    }
    tower(844,191,1.43);tower(908,231,1.14);tower(799,259,.88);
    rect('#dbcb9a',766,300,201,66);rect('#f8e5af',751,297,217,8);
    for(let x=773;x<970;x+=19){rect('#455c52',x,327,11,39);ellipse('#455c52',x+5.5,327,5.5);}
    tower(763,308,.65);tower(949,267,.9);tower(874,271,.93);
    for(let i=0;i<203;i++){
      const x=676+rand()*440;
      ellipse(i%3?'#345f46':'#6d9049',x,365+Math.abs(x-866)*.47+rand()*36,rand()*18+4);
    }
    path(linear(380,602,'#ffeac2','#90cdbe'),'M794 382L810 384L803 467L821 588H749L787 490Z');
    path('#d7e3b1','M0 701Q515 587 776 571Q563 613 551 720H0Z');
    path('#8baf8b','M0 715Q435 616 716 581Q392 658 375 720H0Z');
    path('#435547','M202 451Q465 482 740 427L732 583H690C690 390 504 442 482 604H440C443 448 291 431 278 538H202Z');
    stroke('#d9bd80',6,'M202 451Q465 482 740 427');
    path('#344b40','M391 606L426 590L475 589L515 599L487 606ZM627 585L677 565L729 568L755 576Z');
    stroke('#939958',3,'M419 593L449 589L479 590M660 572L690 565L729 568');
    path('#253f39','M0 354Q182 381 394 557L0 684ZM1280 309Q1010 433 853 557L572 720H1280Z');
    for(let i=0;i<125;i++){
      const x=rand()*340;
      tree(i%2?x:1280-x,442+x*.44+rand()*200,45+rand()*124,i%3?'#234339':'#163736');
    }
    for(let i=0;i<410;i++){
      const x=rand()*540;
      ellipse(i%4?'#152f2a':'#426340',i%2?x:1280-x,505+x*.49+rand()*145,8+rand()*27);
    }
    for(let i=0;i<70;i++)ellipse('#122f2c',rand()*264,rand()*125-61,18+rand()*48);
    motion=t=>{
      birds(t,'#33494c',11);
      for(const [x,y,r,v] of dots){
        const a=(x+t*13)%1280,b=y+Math.sin(x+t)*9;
        if(y>460)ellipse('#ffec97ba',a,b,r*2.6);
        if(r>.55)rect('#fff8d94d',790+v*12,389+(y+t*65)%173,.8,10*r);
      }
    };
  }

  if(kind==='pack'){
    sky('#141d36','#5b526a','#ef826c','#cbd8df','#405e77');
    stars(470);
    halo(797,243,320,'#ff774484');
    ellipse(linear(74,393,'#fff1bc','#ff9d71'),797,243,167);
    for(let i=0;i<60;i++)ellipse('#33274432',rand()*1280,110+rand()*260,20+rand()*243,rand()*7,-.02);
    for(let i=0;i<9;i++)peak(i*173,180+rand()*122+Math.sin(i*.88)*55,1.32,'#414765','#ba9ba3');
    forest(446,29,'#384360',65);
    forest(518,32,'#222f50',110);
    forest(592,28,'#17263d',120);
    for(let i=0;i<53;i++){
      const x=rand()*244;
      tree(i%2?x:1280-x,570+rand()*155,530-x*1.35+rand()*132,'#101b30');
    }
    path('#0c172a','M0 534L216 511L411 592L530 516L614 496L741 469L716 420L814 386L982 408L1114 473L1280 438V720H0Z');
    path('#a9b7cb','M716 420L814 386L982 408L1114 473L968 426L931 434L843 411L813 427L809 408Z');
    function wolf(x,y,size){
      at(x,y,size,()=>{
        path('#101725','M0 0L-25 -8L-35 -8L-32 -2L-9 16L-28 10L-16 20L0 27L7 46L2 41L10 66L7 62L20 85L24 149L15 154L12 161H35L42 107L49 100L58 147L50 153L49 158H70L68 112L72 94Q103 105 125 88L138 110L130 153L120 158V162H143L155 116L154 107L177 122L189 151L181 158H204L195 111L175 87L170 67Q202 100 238 119L228 107L249 115Q217 54 171 44Q135 32 102 39L65 35L42 10L32 7L36 -14L21 -6L19 -19L12 -9Z');
        path('#635469','M0 0L-25 -8L-6 2L15 -2L12 -9ZM11 64L22 85L25 122L29 93L29 72ZM45 19L66 45L97 43L67 35Z');
        ellipse('#ffb052',8,2,1.7);
      });
    }
    path('#0c172a','M813 390L879 381L975 388L1032 415L955 427L843 406Z');
    wolf(807,213,1.11);wolf(602,418,.49);wolf(1022,378,.58);
    for(let i=0;i<32;i++)tree(rand()*365,742,105+rand()*218,'#080e21');
    motion=t=>{
      for(const [x,y,r,v] of dots){
        ellipse('#ffefdc9c',(x+1440-(t*38*(v+.45))%1440+Math.cos(t+x)*9)%1440-60,(y+t*(11+v*33))%720,r*2,r*1.4,-.6);
      }
    };
  }

  if(kind==='neon'){
    sky('#10082c','#2a1b60','#ec408d','#ff9670','#231542');
    halo(605,261,338,'#ff207e99');
    ellipse('#ffafb0',601,254,109);
    for(let y=247;y<370;y+=13)rect('#d72b71',474,y,241,3+(y-246)/24);
    for(let layer=0;layer<4;layer++){
      for(let x=-12;x<1280;){
        const z=rand()*56+16+layer*7;
        const y=360+layer*32-rand()*(118+layer*60)-Math.pow(Math.abs(x-620)/620,2)*219;
        const color=['#752d6d','#4f246b','#25164b','#0d1231'][layer];
        rect(color,x,y,z,544-y);rect(color,x+z*.21,y-19,z*.64,20);
        const hue=rand()>.53?'#50ebff':'#ff4c9b';
        rect(color,x+z*.72,y-80,2,80);ellipse(hue,x+z*.72,y-80,1.8);
        for(let row=y+10;row<535;row+=11){
          if(rand()>.91)rect(hue,x+2,row,z-4,1.5);
          else for(let dx=4;dx<z-6;dx+=8)if(rand()>.56)rect(rand()>.42?hue+'78':'#ffdc9078',x+dx,row,4,4);
        }
        if(layer>1&&rand()>.5){
          rect(hue,x,y,3,525-y);
          halo(x,y,44,hue+'55');
        }
        x+=z-1;
      }
    }
    // Low rail bridge above the waterline.
    stroke('#121434',18,'M0 439Q616 534 1280 439');
    stroke('#46ebff',2,'M0 433Q616 528 1280 433');
    for(let i=0;i<12;i++)rect('#131329',i*116,492-(i-5.5)**2*1.42,10,90);
    rect(linear(528,720,'#24204c','#131331','#070c24'),0,528,1280,192);
    for(let i=0;i<4900;i++){
      const x=rand()*1280,y=rand()*186;
      rect(Math.sin(x/32)>.24?'#36ecff55':'#ff488b66',x+rand()*y*.11,528+y,rand()*(4+y*.14),rand()*2.3);
    }
    function sign(x,y,s,hue){
      at(x,y,s,()=>{
        rect('#161234',-42,-14,84,284);rect(hue,-40,-10,3,275);rect(hue,37,-10,3,275);
        halo(0,138,161,hue+'55');
        stroke(hue,6,'M-22 14H21L-9 55H21M-23 89L0 72L23 89L0 106ZM-20 130H22V149H-20V170H22M-22 193L0 218L22 193M0 219V247');
        stroke('#fff5ef',1.8,'M-22 14H21L-9 55H21M-23 89L0 72L23 89L0 106ZM-20 130H22V149H-20V170H22M-22 193L0 218L22 193M0 219V247');
      });
    }
    rect('#080b23',0,0,91,720);rect('#0a0924',1181,0,110,720);
    sign(110,93,1.38,'#ff3684');sign(1165,158,1.22,'#42f3ff');
    for(let i=0;i<6;i++)stroke('#0b0c23',2+rand()*3,'M0 '+(i*25)+'Q750 '+(128+i*54)+' 1280 '+(i*16-60));
    path('#080c21','M0 553L258 624L331 720H0ZM1280 539L1067 607L995 720H1280Z');
    motion=t=>{
      for(const [x,y,r,v] of dots){
        const z=(y+t*(170+v*260))%750;
        rect(r>.6?'#ff42995e':'#7fceff65',x,z,.8,6+r*15);
        if(r>.45)rect('#ceefff52',x+Math.sin(x+t)*14,529+y*.26,6+v*22,1);
      }
      for(let i=0;i<7;i++){
        const x=(i*442+t*(23+4*i))%927+173,y=199+i*34;
        halo(x,y,16,'#ff6aa9c2');rect('#ffe3ce',x-14,y,19,1.4);
      }
    };
  }

  if(kind==='station'||kind==='orbit'){
    const port=kind==='station';
    sky('#060b1e',port?'#164263':'#182054','#090a20');
    c.globalCompositeOperation='lighter';
    for(let i=0;i<480;i++){
      const x=rand()*1360-40,y=(port?580:490)-x*.32+Math.sin(x/170)*68+(rand()-.5)*rand()*400;
      halo(x,y,18+rand()*155,port?'#136ca009':i%2?'#bd56990a':'#466ddf0d');
    }
    c.globalCompositeOperation='source-over';stars(1820);
    function planet(x,y,r,base,shadow,lit){
      at(x,y,r/100,()=>{
        ellipse(base,0,0,100);
        c.save();c.beginPath();c.arc(0,0,100,0,pi*2);c.clip();
        // Bands of cloud with turbulence at the edge of the visible hemisphere.
        for(let j=0;j<860;j++){
          const a=rand()*220-110,b=rand()*210-105;
          ellipse(j%3?'#fff3d620':'#30294b24',a,b+a*a*.001,rand()*34,1+rand()*3.4,.002*a);
        }
        ellipse(radial(-63,-73,190,lit,'#1b214838',shadow,shadow),0,0,102);
        c.restore();
        c.strokeStyle=lit;c.lineWidth=.6;c.beginPath();c.arc(0,0,99.6,3,5.6);c.stroke();
      },-.28);
    }
    if(!port){
      halo(856,294,355,'#b784fd8a');
      function rings(front){
        at(827,294,1,()=>{
          for(let i=254;i<459;i+=1.3){
            if(i>363&&i<382||i>412&&i<420)continue;
            c.lineWidth=rand()*2.6+.5;c.strokeStyle=i<320?'#ab9cde6b':i<390?'#f2bbb999':'#aacdff61';
            c.beginPath();c.ellipse(0,0,i,i*.161,0,front?0:pi,front?pi:pi*2);c.stroke();
          }
        },-.36);
      }
      rings(false);planet(827,294,204,'#c57986','#110f34','#fff0b7');rings(true);
      planet(336,394,52,'#4479be','#0c1433','#abe7ff');
      planet(1087,63,27,'#9f83c7','#12102c','#fff0d2');
      halo(108,221,108,'#ffe4da80');
      path('#070d20','M0 520L76 487L97 510L188 538L236 543L294 609L429 638L621 620L894 691L1178 530L1280 512V720H0Z');
      for(let i=0;i<70;i++){
        const x=rand()*250;
        ellipse('#090d24',i%2?x:1280-x,539+rand()*133+x*.47,rand()*43,rand()*35);
      }
    }else{
      halo(267,436,470,'#b3fff58e');
      planet(275,520,367,'#3885a6','#0b2337','#dbfff2');
      halo(473,198,125,'#e5ffed');ellipse('#fffadf',473,198,14);
      rect('#ebfff9ab',312,197,330,1);
      // A suspended transport hub, seen through the observatory window.
      at(862,302,1,()=>{
        for(const r of [198,147]){
          for(let i=0;i<72;i++){
            const start=i*pi/36;
            c.beginPath();c.ellipse(0,0,r,r*.67,0,start,start+.084);
            c.lineWidth=r===198?24:10;c.strokeStyle=i%6?'#14263c':'#9db5b8';c.stroke();
            c.lineWidth=2;c.strokeStyle=i%7?'#8fcfdf':'#ffc273';c.stroke();
            if(i%9===0)stroke('#203e52',8,'M0 0L'+(r*Math.cos(start))+' '+(.67*r*Math.sin(start)));
          }
        }
        rect('#173247',-11,-230,22,448);rect('#fff3c9',-11,-220,4,388);
        for(let i=0;i<35;i++){
          const y=rand()*296-148,s=rand()*27+12;
          rect(i%3?'#0e1a2d':'#c9cdc1',-s,y,s*2,9);
          rect('#6aafb4',-s+4,y+3,7,2);
        }
        ellipse('#18233b',0,0,52);ellipse('#308b99',0,0,34);ellipse('#c9fbf3',0,0,18);
        halo(0,0,77,'#96ffffc9');
      },.36);
      path('#081321','M0 0H1280V720H0ZM90 58L46 102V495L178 554H1098L1234 468V100L1135 58Z');
      stroke('#627885',8,'M0 493L171 560H1104L1280 450M0 106L85 55H1140L1280 120');
      for(let i=0;i<15;i++){
        rect('#20354c',79+i*82,599,60,19);rect(i%3?'#64d4ec':'#ffc186',79+i*82,599,46,3);
      }
      path('#152438','M0 560L228 639H1060L1280 549V585L1058 665H217L0 610Z');
    }
    motion=t=>{
      for(let i=0;i<110;i++){
        const [x,y,r,v]=dots[i];
        if(y>464||port&&(x<566||y<73)||!port&&Math.hypot(x-827,y-294)<215)continue;
        c.globalAlpha=.4+.35*Math.sin(t*1.6+x);
        ellipse('#fff',x,y,1+r*.9);
      }
      c.globalAlpha=1;
      if(port)for(let i=0;i<5;i++){
        const x=48+(t*21+i*264)%1176,y=265+i*54-x*.08;
        rect('#17233b',x-14,y,33,4);rect('#afffff',x-26,y,14,2);halo(x-13,y,14,'#3cfaff');
      }
      else{
        const u=t%16/4;
        if(u<1)at(80+u*510,48+u*232,1,()=>{
          c.globalAlpha=Math.sin(pi*u);rect(stops(c.createLinearGradient(-98,0,0,0),['transparent','#eaffff']),-98,0,98,1.3);
          halo(0,0,10,'#fff');ellipse('#fff',0,0,1.6);
        },.42);
      }
    };
  }

  if(kind==='sands'){
    sky('#6b3340','#d35e38','#ffb65a','#ffd084','#e47238');
    halo(801,275,410,'#ffdd70');
    ellipse(linear(104,442,'#fffad0','#ffd485'),801,275,169);
    ellipse('#ffde98',542,183,41);
    for(let i=0;i<160;i++)ellipse('#ffdf8421',rand()*1280,226+rand()*230,rand()*260,rand()*5,-.04);
    function mesa(x,y,s){
      at(x,y,s,()=>{
        path('#934435','M-155 212L-95 149L-92 104L-70 93L-46 0L43 3L54 40L84 59L105 163L165 212Z');
        path('#ef9049','M-46 0L43 3L54 40L84 59L105 163L165 212L72 164L69 77L36 48L22 13Z');
        for(let i=0;i<12;i++)rect('#7c333337',-44,rand()*144,89,rand()*6);
      });
    }
    mesa(107,202,1.5);mesa(289,294,.72);mesa(1144,219,1.3);mesa(1031,298,.8);
    path('#d6753a','M0 362Q206 339 458 410Q676 455 849 399Q1067 329 1280 379V720H0Z');
    path('#ffb851','M0 424Q349 349 667 449Q927 497 1280 392V720H0Z');
    path('#ae4a2e','M0 424Q349 349 667 449Q517 426 338 521H0Z');
    path('#e47832','M0 484Q188 556 520 476Q853 359 1280 525V720H0Z');
    path('#b34423','M520 476Q853 359 1280 525V720H0V678Q629 533 801 439Q703 424 520 476');
    path('#fa9d43','M0 433Q275 454 612 608Q974 706 1280 472V720H0Z');
    path('#853022','M0 433Q270 458 612 608L0 541Z');
    path('#6e2830','M0 479Q189 476 357 537Q568 628 951 561Q1169 536 1280 480V720H0Z');
    stroke('#ffcc6c',3,'M0 479Q189 476 357 537Q568 628 951 561Q1169 536 1280 480');
    for(let i=0;i<62;i++)stroke('#ef79332b',1.2,'M0 '+(501+i*4)+'Q164 '+(475+i*5)+' 329 '+(550+i*4));
    // A line of travellers ascending the nearest sunlit ridge.
    for(let i=0;i<7;i++){
      const x=839+i*41,y=578-i*6;
      at(x,y,1-i*.045,()=>{
        ellipse('#411b25',0,-34,5);
        path('#421b23','M-4 -31L4 -31L8 -7L3 -6L5 0H1L-3 -7L-8 0H-12L-8 -9H-18Z');
        stroke('#461923',1.3,'M10 0L14 -37');
        if(i===6)path('#932d21','M14 -36L16 -72L-37 -65L14 -59Z');
      });
    }
    motion=t=>{
      for(const [x,y,r,v] of dots){
        const a=(x+t*(34+65*v))%1400-110,b=365+y*.38+Math.sin(t+x)*7;
        ellipse('#ffe8a242',a,b,1+14*r,r*.95,-.08);
      }
    };
  }

  // Printed grain binds the layers without adding any work to animation frames.
  const n=canvas.width>400?34000:2400;
  for(let i=0;i<n;i++)rect(i%2?'#ffffff11':'#05021713',rand()*1280,rand()*720,1+rand()*2,1);
  rect(radial(640,320,790,'transparent','transparent','#08071d72'),0,0,1280,720);
  c=canvas.getContext('2d',{alpha:false});
  c.setTransform(scale,0,0,canvas.height/720,0,0);
  return t=>{
    c.drawImage(still,0,0,1280,720);
    c.save();motion(t);c.restore();
  };
}
