'use strict';
// Each piece of shelf art has its own footprint, expressed in units of one hardcover.
const ornaments={
  plant:['Rubber plant',.72,.88],lamp:['Brass lamp',.66,1.05],cat:['Sleeping cat',.88,.46],
  print:['Mountain print',.95,.78],globe:['Desk globe',.74,.94],space:['Empty space',.38,.30],
  photo:['Framed photo',.88,.74],
  mountain:['Mountain medal',.85,.77],laurel:['Laurel wreath',.75,.8],crown:['Story crown',.8,.62],
  cup:['Golden cup',.65,.76],moon:['Crescent moon',.67,.70],beacon:['Lighthouse',.60,1.02],compass:['Compass',.69,.75]
};
const ornamentArt=(kind)=>'<svg class="caseArt" aria-hidden="true"><use href="#orn-'+kind+'"/></svg>';
const leafShapes=[
  [74,110,-55,42,20],[73,89,-127,45,24],[73,66,-45,48,25],[74,46,-115,39,20],
  [72,28,-70,27,17],[72,122,-157,42,21],[49,119,-133,50,27],[37,99,-80,30,20],
  [34,91,-151,32,18],[106,109,-31,42,24],[109,99,-79,48,22],[110,101,9,39,22],
  [83,128,-46,38,26],[64,126,-124,39,20]
].map(([x,y,r,w,h],i)=>'<g transform="translate('+x+' '+y+') rotate('+r+') scale('+w/45+' '+h/24+')">'+
  '<path fill="url(#leaf'+(i%2)+')" d="M0 0Q11 -22 35 -9Q44 -4 45 0C36 15 9 17 0 0Z"/>'+
  '<path d="M2 0Q17 -2 41 0" fill="none" stroke="#b3bc76" stroke-opacity=".5" stroke-width="1.3"/></g>').join('');
const shadePleats=Array.from({length:15},(_,i)=>'<path d="M'+(34+i*5.2)+' 24L'+(10+i*8.6)+' 95" stroke="#8a4b17" stroke-opacity=".24" stroke-width="2"/>').join('');
document.body.insertAdjacentHTML('beforeend','<svg aria-hidden="true" width="0" height="0" style="position:absolute;pointer-events:none"><defs>'+
  '<linearGradient id="brass"><stop stop-color="#77431d"/><stop offset=".16" stop-color="#c58e49"/><stop offset=".38" stop-color="#fff2ac"/><stop offset=".63" stop-color="#c78b3a"/><stop offset=".82" stop-color="#70421c"/><stop offset="1" stop-color="#d9a361"/></linearGradient>'+
  '<linearGradient id="ceramic"><stop stop-color="#763e28"/><stop offset=".2" stop-color="#ad5232"/><stop offset=".48" stop-color="#d17650"/><stop offset=".85" stop-color="#ad4d31"/><stop offset="1" stop-color="#813f25"/></linearGradient>'+
  '<linearGradient id="leaf0" x2="0" y2="1"><stop stop-color="#8da05a"/><stop offset=".5" stop-color="#53753c"/><stop offset=".52" stop-color="#315f3d"/><stop offset="1" stop-color="#183e2a"/></linearGradient>'+
  '<linearGradient id="leaf1" x2="0" y2="1"><stop stop-color="#588149"/><stop offset=".5" stop-color="#31563c"/><stop offset=".52" stop-color="#244333"/><stop offset="1" stop-color="#14352b"/></linearGradient>'+
  '<radialGradient id="silk" cy=".8" r=".7"><stop stop-color="#fffde0"/><stop offset=".54" stop-color="#ffda80"/><stop offset="1" stop-color="#d69848"/></radialGradient>'+
  '<radialGradient id="planet" cx=".32" cy=".22" r=".8"><stop stop-color="#6baba6"/><stop offset=".62" stop-color="#316674"/><stop offset="1" stop-color="#152f3e"/></radialGradient>'+
  '<linearGradient id="nightMount" x2="0" y2="1"><stop stop-color="#235067"/><stop offset=".5" stop-color="#eea86e"/><stop offset="1" stop-color="#f8d194"/></linearGradient>'+
  '<linearGradient id="tabby" x2="0" y2="1"><stop stop-color="#e09247"/><stop offset=".7" stop-color="#af542c"/><stop offset="1" stop-color="#713821"/></linearGradient>'+
  '</defs>'+
  '<symbol id="orn-mountain" viewBox="0 0 150 155"><circle cx="75" cy="73" r="60" fill="#1c4b51" stroke="url(#brass)" stroke-width="10"/><path d="M20 99L60 38 85 76 102 57 131 99Z" fill="#bbe2d8"/><path d="M26 137H124V151H26Z" fill="url(#brass)"/></symbol>'+
  '<symbol id="orn-laurel" viewBox="0 0 150 150"><circle cx="75" cy="75" r="57" fill="#235048" stroke="url(#brass)" stroke-width="15" stroke-dasharray="9 4"/><path fill="url(#brass)" d="M75 29L85 62 120 63 92 85 103 119 75 98 47 119 58 85 30 63 65 62Z"/></symbol>'+
  '<symbol id="orn-crown" viewBox="0 0 150 105"><path d="M8 18L46 46 75 4 104 46 142 18 128 80H22Z M22 87H128V100H22Z" fill="url(#brass)"/><circle cx="75" cy="57" r="11" fill="#a02f41"/></symbol>'+
  '<symbol id="orn-cup" viewBox="0 0 150 175">'+
  '<path d="M41 27H8Q7 88 58 84M109 27H142Q143 88 92 84" stroke="#da9c42" fill="none" stroke-width="10"/>'+
  '<path fill="url(#brass)" d="M29 13H121Q121 92 83 103V126L109 140H41L67 126V103Q29 92 29 13Z"/>'+
  '<rect x="23" y="7" width="104" height="11" fill="#f5ce74" rx="4"/><path d="M75 32L83 48 101 50 88 63 91 81 75 72 59 81 62 63 49 50 67 48Z" fill="#844a21"/>'+
  '<rect x="31" y="139" width="88" height="35" fill="#3e271b" rx="6"/><path fill="url(#brass)" d="M47 147H103V165H47Z"/></symbol>'+
  '<symbol id="orn-moon" viewBox="0 0 156 163"><path d="M106 11A68 68 0 1 0 145 104A58 58 0 0 1 106 11" fill="#ffcf81" stroke="#dfa246" stroke-width="4"/>'+
  '<path d="M110 25L117 48 139 55 117 62 110 85 103 62 81 55 103 48Z" fill="#fff1aa"/><rect x="25" y="141" width="106" height="22" fill="url(#brass)" rx="6"/></symbol>'+
  '<symbol id="orn-beacon" viewBox="0 0 124 212"><path fill="#fbebce" d="M40 68H84L104 194H20Z"/><path fill="#b84936" d="M40 68H84L89 99H35ZM30 130H94L99 161H25Z"/>'+
  '<path fill="#263e50" d="M16 60H108V73H16ZM10 189H114V212H10ZM49 189V171Q62 155 75 171V189ZM21 31L62 2 103 31Z"/><rect x="39" y="31" width="46" height="29" fill="#ffdf87" stroke="#363639" stroke-width="6"/></symbol>'+
  '<symbol id="orn-compass" viewBox="0 0 156 170"><circle cx="78" cy="76" r="69" fill="#203e48" stroke="url(#brass)" stroke-width="13"/><circle cx="78" cy="76" r="54" fill="none" stroke="#ffedb8" stroke-width="6" stroke-dasharray="2 8"/>'+
  '<path fill="#e5794f" d="M50 119L63 61 107 31 93 91Z"/><path fill="#ffedb8" d="M50 119L63 61 93 91Z"/><circle cx="78" cy="76" r="10" fill="url(#brass)"/><rect x="21" y="144" width="114" height="26" fill="url(#brass)" rx="8"/></symbol>'+
  '<symbol id="orn-plant" viewBox="0 0 150 185">'+
  '<path fill="none" stroke="#38512c" stroke-width="3" d="M74 131Q71 78 74 21M62 132Q42 117 32 86M81 132Q111 112 110 84"/>'+leafShapes+
  '<path fill="url(#ceramic)" d="M33 127H117L107 181Q75 189 43 181Z"/><ellipse fill="#4a2e1b" cx="75" cy="127" rx="43" ry="5"/>'+
  '<path fill="url(#ceramic)" d="M28 126Q74 134 122 126V141Q75 150 28 141Z"/><path d="M37 145Q75 152 113 145" stroke="#62341f" opacity=".45" stroke-width="3" fill="none"/>'+
  '<path stroke="#fdc07d" stroke-width="1.4" opacity=".5" d="M40 156Q75 163 110 156M41 160Q75 167 109 160" fill="none"/></symbol>'+
  '<symbol id="orn-lamp" viewBox="0 0 140 220">'+
  '<path d="M63 25H77V162L91 190L110 203V212H30V203L49 190L63 162Z" fill="url(#brass)"/>'+
  '<rect x="23" y="207" width="94" height="12" rx="5" fill="url(#brass)"/><rect x="30" y="204" width="80" height="4" rx="2" fill="#6e401a"/>'+
  '<ellipse cx="70" cy="150" rx="15" ry="28" fill="url(#brass)"/><path d="M105 83V143" stroke="#d2a657" stroke-width="2"/><circle cx="105" cy="144" r="4" fill="url(#brass)"/>'+
  '<circle cx="70" cy="12" r="8" fill="url(#brass)"/><path d="M32 22Q70 14 108 22L136 97Q70 111 4 97Z" fill="url(#silk)"/>'+shadePleats+
  '<path d="M5 95Q70 108 135 95M32 22Q70 14 108 22" stroke="#a26327" stroke-width="3" fill="none"/><ellipse fill="#ffefb6" cx="70" cy="99" rx="62" ry="4"/></symbol>'+
  '<symbol id="orn-cat" viewBox="0 0 190 100">'+
  '<path fill="url(#tabby)" d="M37 78Q39 9 105 12Q183 8 185 66Q184 95 121 96H45Z"/>'+
  '<path fill="#843924" opacity=".77" d="M104 12Q106 30 117 39L117 12M132 14Q128 30 140 42L146 18M158 23Q151 45 164 51L170 32"/>'+
  '<path fill="url(#tabby)" d="M9 34L9 7L31 22Q43 17 57 23L80 8L78 39Q93 83 47 90Q-4 90 9 34Z"/>'+
  '<path fill="#85402a" d="M13 32L13 15L26 25M63 24L75 15L74 32M33 21L41 38L43 20L49 38L54 22"/>'+
  '<path fill="#ffe0ad" d="M14 67Q24 44 44 56Q62 42 74 68Q42 99 14 67"/>'+
  '<path d="M19 47Q26 54 34 47M53 47Q60 54 67 47M44 61V66M35 68Q41 71 44 66Q47 71 53 68" stroke="#432620" stroke-linecap="round" fill="none" stroke-width="2.5"/>'+
  '<path d="M38 57H50L44 63Z" fill="#814233"/><path d="M26 59L0 55M26 64L0 67M63 59L93 55M63 64L94 68" stroke="#fff5da"/>'+
  '<ellipse fill="#f5c48b" cx="53" cy="86" rx="32" ry="11"/><path d="M171 58Q165 90 91 85" stroke="#a54c25" stroke-linecap="round" fill="none" stroke-width="24"/>'+
  '<path d="M144 82Q118 88 90 85" stroke="#ffcd93" stroke-linecap="round" fill="none" stroke-width="19"/></symbol>'+
  '<symbol id="orn-globe" viewBox="0 0 160 202">'+
  '<path fill="url(#brass)" d="M72 131H88V173L121 191V200H39V191L72 173Z"/>'+
  '<path d="M51 6Q-46 62 53 146Q79 166 120 144M49 3L116 148" fill="none" stroke="#d8a04d" stroke-width="6"/>'+
  '<circle fill="url(#planet)" stroke="#9d713a" stroke-width="2" cx="82" cy="75" r="67"/>'+
  '<g fill="#d7bd79"><path d="M24 45L46 23L67 16L78 28L68 30L62 45L50 49L57 65L44 63L53 82L30 68Z"/>'+
  '<path d="M55 82L79 82L87 95L71 105L69 128L60 117L59 102L47 95Z"/>'+
  '<path d="M91 42L108 29L119 31L129 25L144 51L135 73L125 60L116 68L111 54L93 59L84 53Z"/>'+
  '<path d="M96 62L110 65L122 84L113 88L110 109L100 110L95 90L84 86L81 72Z"/></g>'+
  '<g transform="rotate(-23 82 75)" fill="none" stroke="#ffe2a4" opacity=".45"><ellipse cx="82" cy="75" rx="31" ry="67"/><path d="M15 75H149M25 42Q82 51 139 42M25 108Q82 99 139 108M82 9V141"/></g></symbol>'+
  '<symbol id="orn-print" viewBox="0 0 210 170">'+
  '<rect x="1" y="1" width="208" height="168" fill="#40251a"/><rect x="5" y="5" width="200" height="160" fill="#ede2c3" stroke="url(#brass)" stroke-width="6"/>'+
  '<rect x="23" y="23" width="164" height="124" fill="url(#nightMount)"/><circle cx="126" cy="66" r="25" fill="#ffe099"/>'+
  '<path fill="#996759" d="M23 112L73 59L113 101L144 74L187 111V147H23Z"/><path fill="#ffecc4" d="M51 82L73 59L96 83L74 71L71 79L66 73Z"/>'+
  '<path fill="#33565d" d="M23 95L73 112L91 103L110 108L187 78V147H23Z"/><path fill="#7daa9c" d="M59 117H156L135 126H81L155 147H51L94 131Z"/>'+
  '<path fill="#173d3b" d="M23 93L41 102L51 77L60 106L55 104L66 128L90 147H23ZM187 80L173 112L166 97L159 124L111 147H187Z"/></symbol></svg>');
