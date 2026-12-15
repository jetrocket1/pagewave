'use strict';
// Keep the original avatar IDs so existing listeners keep their choice on upgrade.
// The circular crop is applied in CSS, including to the sidebar's 42 px version.
const avatarChoices={
  library:'Reading fox',phones:'Bear with headphones',moon:'Midnight cat',heart:'Lovebird',
  star:'Stargazing owl',mountains:'Alpine sunrise',waves:'Blue whale',bookmark:'Penguin with a scarf'
};
const portraitArt=(()=>{
  const ink='#202539',paper='#fff4d9',gold='#ffbf50',red='#e84d43';
  const shape=(fill,d)=>'<path fill="'+fill+'" d="'+d+'"/>';
  const dot=(x,y,r,fill=ink)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+fill+'"/>';
  const pair=(x,y,r,c)=>dot(x,y,r,c)+dot(100-x,y,r,c);
  const star=(x,y,r,c=paper)=>'<path transform="translate('+x+' '+y+') scale('+r/10+')" fill="'+c+'" d="M0-10Q1-1 8 0Q1 1 0 10Q-1 1-8 0Q-1-1 0-10"/>';
  const scene=(bg,art)=>'<svg aria-hidden="true" viewBox="0 0 100 100"><rect width="100" height="100" fill="'+bg+'"/>'+art+'</svg>';
  const book=shape('#15514c','M8 66Q32 63 50 77Q68 63 92 66L86 104H14Z')+
    shape(paper,'M13 64Q36 61 50 74Q65 61 87 64L86 69Q66 67 50 79Q33 67 14 69Z')+
    shape('#347e68','M13 70Q31 67 47 79V101H16Z')+shape(gold,'M48 79H52V101H48ZM67 71L75 69V87L71 84L67 88Z');
  return {
    library:scene('#8bd2c3',
      shape('#f37834','M16 46Q11 21 16 11Q34 16 40 28Q50 25 60 28Q67 16 84 11Q89 21 84 46L94 62Q50 106 6 62Z')+
      shape('#813c33','M21 39L20 21L34 32ZM79 39L80 21L66 32Z')+
      shape(paper,'M7 62Q20 46 40 56L50 62L60 56Q80 46 93 62Q51 102 7 62')+
      pair(34,50,5)+pair(33,49,1.5,paper)+shape(ink,'M43 60Q50 57 57 60Q50 73 43 60')+
      book+star(50,14,7)),
    phones:scene('#ffc961',
      pair(26,31,13,'#804124')+pair(26,31,7,'#ef9870')+
      shape('#824429','M15 100Q16 79 33 74H67Q84 79 85 100Z')+dot(50,55,34,'#b96438')+
      shape(ink,'M6 56C6-8 94-8 94 56H86C86 2 14 2 14 56Z')+
      pair(33,51,4.6)+pair(32,50,1.4,paper)+dot(50,66,15,'#ffdcab')+
      shape(ink,'M42 60Q50 56 58 60Q57 67 52 68V72H48V68Q43 66 42 60')+
      shape('#18374a','M17 39H23V76H16Q5 75 5 58Q5 41 17 39M83 39H77V76H84Q95 75 95 58Q95 41 83 39')+
      shape('#38b9ac','M15 40H21V75H15ZM79 40H85V75H79Z')),
    moon:scene('#574996',dot(68,30,24,'#ffdb88')+dot(77,21,20,'#574996')+
      star(23,21,8)+star(38,10,3)+star(90,44,4)+
      shape('#172035','M11 100L17 65L18 32L40 47Q50 45 60 47L82 32L83 65L89 100Z')+
      shape('#cc888e','M24 53L23 42L33 49ZM76 53L77 42L67 49Z')+
      pair(34,64,7,'#acdca9')+pair(34,63,3)+shape('#ffa496','M45 72H55L50 77Z')+
      shape('#b0a2d7','M6 69L26 73L7 72ZM94 69L74 73L93 72ZM9 82L28 76L10 85ZM91 82L72 76L90 85Z')),
    heart:scene('#ffb9b0',
      shape(red,'M67 41C26 19 58 5 67 20C76 5 108 19 67 41')+
      shape('#126560','M11 95L22 45C30 12 69 26 66 51Q87 78 99 75L85 105Z')+
      dot(47,49,20,'#ffebe0')+shape('#ef7862','M27 51Q52 36 66 61L82 99H29Z')+
      dot(52,45,5)+dot(51,44,1.5,paper)+shape('#d58521','M64 47Q80 49 75 62L63 56Z')+
      shape('#33977a','M19 98Q6 62 35 60Q55 64 58 95L39 84L42 102Z')),
    star:scene('#294571',star(50,15,11,gold)+star(12,32,5)+star(88,32,5)+
      shape('#a35a39','M14 100Q9 57 21 43L15 20L40 33H60L85 20L79 43Q91 57 86 100Z')+
      dot(50,87,23,'#e99948')+pair(33,55,21,paper)+pair(33,55,13,ink)+pair(30,51,4,paper)+
      shape(gold,'M42 66L50 59L58 66L50 76Z')+shape('#a35a39','M36 82L43 86L50 82L43 91ZM50 82L57 86L64 82L57 91Z')),
    mountains:scene('#f8ab75',dot(55,33,22,'#ffedaf')+
      shape('#7080a1','M0 64L23 34L61 82H0ZM52 62L78 31L100 58V91H57Z')+
      shape('#2d5363','M0 92L43 22L96 96Z')+shape(paper,'M23 55L43 22L66 54L48 46L42 55L36 45Z')+
      shape('#368780','M0 57Q50 70 100 92V100H0Z')+
      shape('#153e45','M0 100Q54 64 100 65V100ZM66 79L80 42L94 79ZM9 90L19 58L30 90Z')+
      shape('#f3cd8a','M48 82L59 77Q37 75 56 70Q47 74 65 76L68 77Z')),
    waves:scene('#80d6ed',dot(32,30,19,'#fff0b6')+
      shape('#216b91','M0 91Q9 39 43 43Q60 45 69 62Q81 57 77 43Q65 41 64 28Q76 29 80 37Q82 26 97 25Q95 40 83 43Q88 82 57 87L18 99Z')+
      shape(paper,'M7 67Q32 80 53 63Q43 83 15 84Z')+dot(36,57,4)+dot(35,56,1.4,paper)+
      shape('#163e62','M0 77Q15 85 26 75Q40 87 53 77Q69 88 80 74L100 81V100H0Z')+
      shape('#237991','M26 40Q8 25 19 24Q25 23 26 40M29 40Q29 18 39 22Q44 26 29 40')+star(53,18,6)),
    bookmark:scene('#addce2',star(14,33,7)+star(80,18,6)+
      shape('#1f3042','M9 100L19 43C23 2 77 2 81 43L91 100Z')+
      pair(37,48,17,paper)+dot(50,70,26,paper)+pair(36,49,4.5)+pair(35,48,1.3,paper)+
      shape('#f89631','M40 58L50 52L60 58L50 65Z')+
      shape(red,'M13 66Q50 78 87 66L89 81L73 84L77 100H60L57 85Q31 86 11 81Z')+
      shape(gold,'M28 70L36 71L33 84L25 83ZM60 72L68 71L69 84L61 85ZM59 90L75 88L76 94L60 96Z'))
  };
})();

// Android builds compile these same illustrations into native vector drawables.
if(typeof module!=='undefined')module.exports=portraitArt;
