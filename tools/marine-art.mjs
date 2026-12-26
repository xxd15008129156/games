// All sprites face right in a vertically cropped 200-unit coordinate system.
const ink='#10254a', pearl='#fffce1', gold='#ffca38', sea='#48fff5';
const repeat=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('');
const path=(d,c='url(#body)',s=ink,w=2)=>`<path d="${d}" fill="${c}" stroke="${s}" stroke-width="${w}"/>`;
const line=(d,c=pearl,w=2)=>path(d,'none',c,w);
const oval=(x,y,r,h,c='url(#body)',s=ink,w=2)=>`<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${h}" fill="${c}" stroke="${s}" stroke-width="${w}"/>`;
const dot=(x,y,r,c=pearl)=>oval(x,y,r,r,c,'none');
const group=(t,a)=>`<g transform="${t}">${a}</g>`;
const eye=(x,y,r=10)=>oval(x,y,r,r*1.06,pearl)+dot(x+1,y,r*.8,ink)+dot(x+3,y-3,r*.3,'white');
const radial=(n,fn)=>repeat(n,i=>group('rotate('+360*i/n+' 100 100)',fn(i)));
const gem=(x,y,c=sea)=>path(`M${x} ${y-10}l7 10-7 10-7-10Z`,c,gold)+dot(x,y-3,2);
const tube=(d,w,c)=>line(d,ink,w+4)+line(d,c,w);
const spots=(n,x,y,c=pearl)=>repeat(n,i=>dot(x+i*11,y+Math.sin(i*2)*6,2+i%3,c));
const fin='url(#fin)';
function svg(height,back,belly,accent,art){
  const gradient=(id,colors)=>`<linearGradient id="${id}" x2="0" y2="1">${colors.map((c,i)=>`<stop offset="${i/(colors.length-1)}" stop-color="${c}"/>`).join('')}</linearGradient>`;
  const defs=gradient('body',[back,belly,back,pearl])+gradient('fin',[pearl,accent,accent,back]);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="${height*3}" viewBox="0 ${100-height/2} 200 ${height}" stroke-linejoin="round" stroke-linecap="round"><defs>${defs}</defs>${art}</svg>`;
}

function swimmer(h,back,belly,accent,shape,tail,dorsal,marks='',face='',wing='M131 107Q112 104 91 129Q123 129 131 107Z'){
  return svg(h,back,belly,accent,path(tails[tail],fin)+path(dorsal,fin)+path(shape)+
    '<clipPath id="skin">'+path(shape)+'</clipPath><g clip-path="url(#skin)">'+marks+
    line('M42 96Q99 65 158 84','#ffffff55',4)+'</g>'+path(wing,fin)+
    (face||line('M149 89Q137 108 151 116',ink)+eye(166,95)+line('M177 107q5 4 12 0',ink)));
}
const tails=[
 'M57 100Q30 97 4 61L21 100 4 139Q30 103 57 100Z',
 'M54 100Q32 72 7 75Q-1 100 7 125Q32 128 54 100Z',
 'M55 101Q17 100 3 49Q8 93 20 103L10 132Q30 108 55 101Z',
 'M56 99Q34 95 5 68Q10 92 27 101Q10 113 6 132Q34 108 56 99Z'
];
const school='M29 100C73 81 137 50 195 102Q151 148 29 100Z';
const tuna='M26 100Q117 41 195 103Q136 150 26 100Z';
const shark='M23 102C101 74 161 70 196 98Q182 145 23 102Z';
const gills=repeat(4,i=>line('M'+(130+5*i)+' 91q-5 9 0 18',ink,2));
const snout=eye(169,94,6)+line('M160 107q14 7 29-1',ink,3);
const stripes=(n,c,w=6)=>repeat(n,i=>line('M'+(48+i*14)+' 51l17 100',c,w));
const finlets=repeat(5,i=>path('M'+(41+8*i)+' '+(96-3*i)+'l-4-8 12 5Z',gold,ink,1));
const fluke='M119 109Q84 120 74 145Q120 138 132 109Z';
const seaLife={
 9:swimmer(90,'#146899','#b6fff6',gold,school,0,'M72 89L119 61 134 85Z',line('M30 100L165 99',gold,6)),
 10:swimmer(90,'#1435bf','#76dcff','#397cff','M32 100Q122 47 196 101Q126 149 32 100Z',3,'M61 90L82 77 102 81 114 63 134 84Z',spots(8,53,93)+line('M38 104Q92 121 143 107',sea,4)),
 11:swimmer(122,'#c12a45','#ffb495','#ff7044','M36 101C82 55 153 41 195 105Q138 169 36 101Z',1,'M54 89L66 61 77 68 88 51 97 62 114 47 122 58 137 55 154 80Z',spots(7,64,89,sea)+spots(6,74,103)),
 12:swimmer(154,'#5974a7','#ffffff','#b6eafa','M30 100Q115 1 194 103Q120 190 30 100Z',0,'M46 87Q91 65 89 29L133 64 125 146 82 171 94 137Z',line('M38 99Q105 85 140 95','#638cb8',4)),
 13:swimmer(110,'#302444','#ab9287','#fc9741','M31 100Q84 57 148 74L194 89 183 101 196 113Q127 152 31 100Z',1,'M44 96L54 66 73 68 91 51 99 65 117 55 150 82Z',stripes(7,'#221b3877',10)+spots(8,55,93,ink)+spots(7,62,112,gold),eye(165,89)+line('M159 108L186 100',ink,4)),
 14:swimmer(100,'#112b71','#64baff','#2067da',tuna,0,'M69 87L103 55 132 79ZM118 84L140 64 153 87Z',finlets+stripes(6,'#163e8777',3),snout),
 15:swimmer(122,'#007590','#99f0ff',gold,school,0,'M68 87Q96 75 97 47L126 79M112 78L136 54 142 78Z',finlets+line('M29 100Q91 110 147 99',gold,3),snout,'M139 105Q82 114 53 153Q135 127 139 105Z'),
 16:swimmer(92,'#324e78','#cef6ff','#65a6c8','M25 100Q88 64 139 94L198 88 141 102Q112 131 25 100Z',0,'M61 89Q68 84 75 58Q103 65 111 89Z',line('M29 100L106 99',pearl),eye(123,95,7),'M107 106L68 126 90 105Z'),
 17:swimmer(110,'#171eb2','#61dcff','#37b8ff','M24 102Q90 58 151 94L198 77 153 100 164 103Q100 135 24 102Z',2,'M38 99L105 69 115 48 134 91Z',stripes(6,sea,3),eye(140,94,7),'M122 109L76 136 104 108Z'),
 18:swimmer(74,'#285e5b','#c2eace','#90ce58','M22 100Q111 74 180 92L192 99 197 96 190 110Q122 122 22 100Z',3,'M52 97L65 80 78 94M112 90L121 74 140 90Z',spots(9,53,98,ink),eye(163,96,6)+line('M172 101l18 2',ink),'M138 104L119 117 132 104Z'),
 26:swimmer(126,'#16477c','#8ddafa','#2988b9',shark,2,'M77 89L98 50 123 87Z',gills,path('M154 108Q163 88 148 74Q153 59 189 62Q179 98 194 131L155 140Z')+eye(165,72,7)+eye(174,128,7),fluke),
 27:swimmer(112,'#526478','#b8cfd7','#7795a9','M23 100Q144 47 196 95Q196 151 23 100Z',2,'M73 86L97 49 128 80Z',gills,snout+path('M167 110l5 6 4-6 5 4 3-6',pearl,ink,1),fluke),
 28:swimmer(116,'#5c584e','#dcc9a7','#ac8d57',shark,2,'M61 96L107 47 120 88Z',repeat(7,i=>path('M'+(42+i*13)+' 71l10 0-1 34Z',ink,'none'))+gills,snout,fluke),
 29:swimmer(120,'#083f6c','#48aabe','#167698','M25 101C85 82 171 47 192 78Q208 121 172 130Q110 135 25 101Z',2,'M67 90L104 57 120 79Z',repeat(3,i=>spots(10,48+i*6,88+11*i))+gills,eye(173,86,5)+line('M183 91q-6 13 10 22',ink,7),fluke),
 30:swimmer(142,'#091331','#364f72',ink,'M28 100Q130 35 191 89C218 131 119 153 28 100Z',3,'M83 84Q101 57 97 33Q122 39 131 81Z',path('M30 97Q72 126 100 96Q143 136 197 105L171 149 34 116Z',pearl,'none')+oval(144,88,15,7,pearl,'none'),eye(169,93,6)+line('M159 110q18 5 34-5',ink), 'M136 111Q116 162 83 146Q81 119 136 111Z'),
 33:swimmer(100,'#354c46','#9ec1aa','#829174','M21 100Q99 66 160 90L198 106 159 107Q131 130 21 100Z',2,'M39 99L58 74 83 90Z',repeat(9,i=>gem(45+i*10,99,pearl)),eye(151,95,6)+line('M165 107l-3 11m9-11-2 10',pearl)),
 37:swimmer(100,'#0368a3','#7ee4fe','#309fd1','M24 100C75 98 121 43 169 88Q173 100 197 96Q199 107 171 110Q143 132 24 100Z',3,'M71 93Q103 78 97 55Q124 62 129 85Z',line('M33 102Q100 105 157 113',pearl,9),eye(153,92,8)+line('M159 102q4 7 30 1',ink),fluke),
};
const spiral='M108 106C121 89 86 82 85 106C83 140 135 138 140 103C148 48 64 40 56 103C51 166 157 183 168 103';
const shell=oval(99,101,66,61)+line(spiral,gold,8)+line(spiral,pearl,2);
const arms=(n,c,w)=>repeat(n,i=>tube('M108 100Q80 '+(20+i*160/n)+' 51 '+(40+i*120/n)+'T'+(12+i%3*9)+' '+(15+i*170/(n-1)),w,c));
const rings=repeat(9,i=>oval(117+i%3*19,72+Math.floor(i/3)*20+i%2*9,7,7,ink,sea,3));
const serpent='M8 130C43 169 55 28 91 81S127 141 151 87';
const horn=path('M140 76L89 25 127 47 121 23 157 68Z',fin);
const crest=repeat(6,i=>group('rotate('+(-45+i*14)+' 105 106)',path('M96 82Q90 47 113 14L114 86Z',fin)));
const bloom=radial(5,()=>path('M67 61L100 5 134 63 100 105Z')+repeat(4,i=>dot(100,26+i*14,3+i,gold)));
const dragonHead=path('M119 96Q118 45 163 63L177 83 196 85 191 108 151 107 125 133Z')+eye(153,81)+line('M170 99h21',ink)+dot(185,90,3,ink);
const waves=repeat(5,i=>line('M'+(50+i*14)+' 69q20 28 0 57',gold,3));
Object.assign(seaLife,{
 19:svg(122,'#41302a','#a7c85a',gold,path('M3 119C42 131 38 40 94 70S134 86 147 73Q175 55 197 84L162 96 194 106C151 141 119 116 84 97S41 164 3 119Z')+spots(7,62,84,ink)+eye(164,78,8)+path('M171 93l7 5 2-9 6 5 2-8Z',pearl)),
 20:svg(200,'#b14912','#ffdf43',gold,crest.replaceAll('105 106','105 94')+path('M79 75Q107 72 96 103L58 123 67 97 56 82Z',fin)+path('M190 79L140 72C99 178 115 111 131 160C148 199 52 207 50 159Q46 125 85 148Q49 171 98 168C96 144 44 140 88 77C63 3 153 20 151 53L190 61Z')+eye(132,49,12)+repeat(4,i=>line('M83 '+(85+i*12)+'l27 10',pearl,3))),
 21:svg(172,'#873ee4','#ff97f9',sea,arms(7,'#f6affc',5)+path('M92 37C191-12 238 169 99 167Q78 148 98 129Q75 115 95 96Q77 78 98 65Z')+repeat(3,i=>oval(125+i%2*22,69+i*26,14,17,'none','#fff8',4))+line('M111 45Q159 28 174 81',pearl,5)),
 22:svg(200,'#31096d','#bf61fd','#fa99fd',radial(32,i=>path('M90 64L100 '+(3+i%2*17)+' 110 64Z',fin))+oval(100,100,58,58)+radial(14,()=>dot(100,56,4,'#ffd1fd')+dot(100,72,3,sea))+eye(114,99)),
 23:svg(150,'#bf2818','#ff9742',gold,repeat(5,i=>line('M'+(45+i*14)+' 98l-18 31-25 8','#ff9a46',5))+path(tails[1],fin)+repeat(6,i=>oval(42+i*16,100-i,14,15+i*3))+line('M132 86Q140 31 194 31M139 90Q113 50 56 40',gold,3)+repeat(2,i=>group('translate(0 '+(i*63-31)+')',path('M114 100Q143 65 194 84L169 97 194 107Q163 128 114 100Z')))+eye(136,92)+spots(6,45,98)),
 24:svg(170,'#ab2947','#ff8552',gold,group('translate(-9 0) scale(.84)',shell)+repeat(4,i=>tube('M'+(78+i*16)+' 119l-20 29 14 19',8,'#ff7752'))+oval(132,118,36,29)+eye(124,86,13)+eye(150,90,12)+path('M150 146Q146 101 185 101L174 125 196 115Q197 157 150 146Z')),
 25:svg(200,'#082f69','#1586cd',sea,line('M91 101Q45 119 4 89',ink,5)+path('M58 101C114 88 85 28 146 4L144 71 188 80 172 100 188 120 144 129 146 196C84 172 109 114 58 101Z')+line('M139 25Q92 104 140 175',sea,5)+eye(156,83,7)+eye(156,117,7)),
 31:svg(180,'#9d1452','#ff8578','#fc4953',arms(8,'#ff8583',8)+path('M144 100Q126 41 194 61L183 100 194 139Q133 157 144 100Z',fin)+path('M88 100Q115 26 196 100Q116 174 88 100Z')+spots(5,125,97)+eye(104,98,16)),
 32:svg(188,'#bb4715','#ffcb39',gold,arms(8,'#ef8b26',13)+oval(135,95,56,59)+rings+eye(97,93,14)+eye(111,118,12)),
 34:svg(200,'#d11537','#ff8150',gold,bloom+oval(100,101,33,33)+eye(86,96)+eye(114,96)+line('M91 112q9 10 18 0',ink,4)),
 35:svg(174,'#8b3dd3','#ffaeff',gold,path('M4 100L135 31 142 54 167 41 165 74 196 64 174 111 192 148 143 146Z',fin)+shell+oval(162,111,23,43,'#6f225e','#ffeebc',7)+spots(5,72,60)),
 36:svg(144,'#11345a','#95fff6',gold,tube(serpent,21,'#183d59')+'<g stroke-dasharray="1 25">'+line(serpent,gold,21)+'</g>'+oval(165,78,30,18)+eye(168,73,7)+line('M177 87h16',ink)),
 38:swimmer(190,'#97194a','#ff9557','#ff5127',school,1,'M31 102L7 32 64 77 47 14 88 63 95 6 115 65 147 17 152 79 175 44 167 123 163 170 123 127 91 189 80 126 28 164Z',stripes(8,pearl,7),eye(163,93,12)+line('M176 107l17 7',ink),'M129 102L47 141 84 139 69 168 117 131Z'),
 39:swimmer(126,'#047585','#48ffc6','#f84994','M32 100Q155 14 190 94L195 117 181 112Q128 162 32 100Z',1,'M36 95Q89 27 151 65L148 81Z',waves+line('M127 65Q111 99 152 130','#ff58ab',8),eye(161,87)+path('M176 98Q198 86 196 113L178 108Z',gold)),
 40:swimmer(156,'#17188a','#2565ff',gold,'M35 100C55 17 159 28 196 113Q93 180 35 100Z',1,'M38 97L51 52 123 29 145 66 128 142 39 161 58 105Z',repeat(7,i=>line('M38 '+(54+13*i)+'q63 18 92-15',gold,6))+line('M142 53Q118 106 161 134',ink,17),eye(164,92)+line('M172 113h20',ink)),
 41:swimmer(128,'#13142a','#373651',gold,'M24 100Q122 21 196 108Q147 168 24 100Z',3,'M53 87L58 61 107 69 139 40 142 83 122 125 79 154 51 115Z',repeat(5,i=>dot(62+i*21,112+i%2*16,9))+spots(6,77,81,gold),eye(163,91)+oval(184,110,11,6,gold)),
 42:svg(100,'#737bae','#edffff','#ff2349',path('M5 118Q44 69 87 94T157 87L149 52 173 78 189 60 181 96Z',fin)+path('M4 118Q42 78 93 98T158 87Q182 77 196 106C141 138 79 86 4 118Z')+eye(175,98,7)+line('M163 111Q135 148 90 134','#ff5163',3)),
 43:svg(200,'#324965','#aee9ed','#799bb3',path('M84 79L70 5Q127 26 125 70L125 135Q123 175 75 195L81 125Z',fin)+path('M39 61Q159 12 192 102Q153 185 40 137L23 117 36 97 23 78Z')+spots(6,64,88)+spots(7,59,117)+eye(161,85,13)+oval(185,106,8,6,ink)+path('M141 103L111 116 118 97Z',fin)),
 44:svg(92,'#455293','#c6deff','#749aca',path(tails[0],fin)+path('M121 89L198 72 129 98Z',gold)+path('M21 100Q130 45 143 99Q127 148 21 100Z')+spots(6,54,91,ink)+eye(123,94,7)+path('M111 108L80 136 97 108Z',fin)),
 45:swimmer(116,'#1d3356','#719bb6','#8dcdeb','M30 99C69 108 102 53 193 83Q204 129 152 130Q87 132 30 99Z',3,'M64 93L67 76 88 87Z',path('M94 109Q160 116 199 92L194 134 110 133Z',pearl)+stripes(8,'#59759888',2),eye(134,99,6)+spots(4,151,86),'M136 106Q100 109 50 151Q108 144 136 106Z'),
});

const crown=path('M102 60L79 20 109 35 123 6 137 35 164 20 146 60Z',gold)+gem(123,39);
const plume=repeat(6,i=>group('rotate('+(-40+i*15)+' 124 100)',path('M128 100Q95 54 16 98Q77 120 128 100Z',fin)+line('M33 96Q79 82 120 99',pearl)+gem(47,94)));
Object.assign(seaLife,{
 46:svg(200,'#350c66','#cb46ff','#f94b8e',arms(8,'#9029bd',14)+oval(133,99,62,67)+crown+path('M83 74L119 94 91 102ZM172 74L136 94 162 102Z',gold)+path('M111 121Q129 103 146 121L128 154Z',fin)+spots(6,101,63,sea)),
 47:svg(188,'#062c63','#25fccc','#11b1fc',crest+tube(serpent,33,'#147daa')+line(serpent,sea,8)+horn+dragonHead+gem(128,83)+path('M152 104l8 22 6-21 11 14 1-14Z',pearl)),
 48:svg(174,'#052c36','#4abaa2',gold,tube('M58 94Q-19 26 68 25Q149 16 146 85',12,'#7cd364')+oval(154,64,24,13)+eye(163,61,6)+path('M35 102L9 158 63 142 118 147 165 180 152 116Z',fin)+oval(101,104,69,57)+radial(6,()=>path('M83 58L100 50 117 58 116 78 100 87 83 78Z','#0d6960',gold))+gem(100,100)+oval(170,115,27,20)+eye(177,110,8)),
 49:svg(200,'#222173','#3188fe','#47deff',plume+crest+path('M27 100Q143 21 192 76Q221 185 27 100Z')+line('M73 109Q145 150 194 103',sea,5)+spots(8,70,96)+eye(162,90)+path('M139 106Q69 128 28 193Q126 160 139 106Z',fin)+gem(142,76)),
 50:svg(200,'#3c0848','#fa4863',gold,repeat(9,i=>group('rotate('+(-80+i*20)+' 95 100)',tube('M61 100Q95 113 157 97',12,'#b22162')+oval(173,97,19,10)+eye(176,94,5)))+oval(82,100,33,29)+gem(82,100)),
 51:svg(200,'#117894','#aaffee',gold,plume+path('M52 111Q112 159 118 63L152 84Q159 183 52 111Z')+horn+path('M149 73L187 7 168 81Z',gold)+dragonHead+gem(135,66)+spots(5,80,131)),
 52:svg(200,'#5930bb','#fa76ff','#ff9239',plume+crest+group('rotate(180 110 100)',crest)+path('M37 99Q101 127 141 69Q177 54 178 89L198 103 166 104Q122 158 37 99Z')+eye(159,83,9)+path('M129 104L68 64 80 83 47 74 72 96 51 96 96 118Z',fin)+gem(123,105)),
});

export function marineAssets(){
  const entries=Object.entries(seaLife);
  if(entries.length!==44 || new Set(Object.values(seaLife)).size!==44) throw Error('海洋生物素材数量或唯一性错误');
  return Object.fromEntries(entries.map(([id,data])=>['f'+id,'data:image/svg+xml;base64,'+Buffer.from(data).toString('base64')]));
}

