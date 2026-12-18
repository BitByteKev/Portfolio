// Original layered illustration for the dashboard header.
import {writeFileSync} from "node:fs";
let seed=4345
function random(){seed=(seed*16807)%2147483647;return seed/2147483647}
let art=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1400 228" preserveAspectRatio="none">
<defs>
<linearGradient id="sky" x2=".08" y2="1"><stop stop-color="#aeeadf"/><stop offset=".66" stop-color="#f5f8d8"/><stop offset="1" stop-color="#fff6cf"/></linearGradient>
<linearGradient id="sea" x2=".15" y2="1"><stop stop-color="#9edecd"/><stop offset="1" stop-color="#60c6b3"/></linearGradient>
<linearGradient id="mist"><stop stop-color="#dcf6eb"/><stop offset=".301" stop-color="#dcf6eb"/><stop offset=".50" stop-color="#dcf6eb" stop-opacity=".32"/><stop offset=".70" stop-color="#dcf6eb" stop-opacity="0"/></linearGradient>
<radialGradient id="haze"><stop stop-color="#fff7ad" stop-opacity=".9"/><stop offset="1" stop-color="#fff8d3" stop-opacity="0"/></radialGradient>
<filter id="grain"><feTurbulence type="fractalNoise" baseFrequency=".74" numOctaves="3" stitchTiles="stitch"/></filter>
</defs><path fill="url(#sky)" d="M0 0h1400v228H0z"/>
<ellipse fill="url(#haze)" cx="802" cy="94" rx="210" ry="132"/>
<circle cx="802" cy="94" r="59" fill="#fffde2"/>
<g fill="#fffef0" opacity=".79">
<path d="M364 78q44-5 58-3 11-10 29-6 18-27 53-11 12-1 18 7 25-3 33 7l85 6Z"/>
<path d="M662 43l47-4q14-10 24-7 18-19 41-1 17-3 25 7l39 5Z"/>
<path d="M1048 43l39-5q8-9 27-8 14-17 41-8 11-1 15 6 19-3 29 5l68 10Z"/>
<path d="M823 79l34-5q7-7 25-5 10-13 25-6 19-2 26 9l52 7Z"/>
</g>`
function path(d,f,opacity=1){art+='<path d="'+d+'" fill="'+f+'" opacity="'+opacity+'"/>'}
function rect(x,y,w,h,f,o=1){path(`M${x} ${y}h${w}v${h}h-${w}z`,f,o)}
function mountain(pts,c){
 let d='M'+pts[0].join(' ')
 for(let i=1;i<pts.length;i++){
 let [a,b]=pts[i-1], [x,y]=pts[i]
 for(let j=1;j<=11;j++)d+='L'+Math.round(a+(x-a)*j/11)+' '+Math.round(b+(y-b)*j/11+random()*3)
 }
 path(d+'V195H290Z',c)
}
mountain([[290,98],[430,115],[495,95],[554,119],[616,100],[661,112],[704,105],[780,135],[817,126],[850,131],[912,97],[953,110],[1026,88],[1070,102],[1140,75],[1182,87],[1275,61],[1400,105]],'#a9deca')
mountain([[290,80],[473,113],[530,107],[624,133],[699,122],[790,145],[856,132],[887,137],[1013,117],[1125,131],[1199,107],[1244,122],[1335,90],[1400,103]],'#7fc8b6')
function tower(x,w,h,c,s,kind){
 let y=154-h;
 rect(x,y,w,h,c)
 rect(x+w*.65,y,w*.35,h,s)
 if(kind===1){rect(x+3,y-6,w-6,6,c);rect(x+w-7,y-14,1,10,s)}
 if(kind===2){path(`M${x} ${y}l${w} -15v16h-${w}z`,s);rect(x+w-2,y-22,2,24,s)}
 if(kind===3){rect(x+4,y-5,w-8,6,s);rect(x+6,y-8,w-12,5,c)}
 if(h>24){
 if(kind%2===0) for(let i=4;i<w*.65;i+=4) rect(x+i,y+1,1.8,h-1,'#ddf9dc',.34)
 else for(let i=3;i<h-5;i+=5)rect(x,y+i,w*.64,1.2,'#edfbce',.35)
 }
}
for(let x=750;x<1330;x+=13)tower(x,15,Math.round(6+random()*Math.max(20,(75-Math.abs(1050-x)/3))),'#75bdb1','#63ada4',0)
for(const [x,w,h,k] of [[844,20,27,0],[877,22,43,1],[909,18,51,0],[928,21,70,3],[950,30,49,1],[972,19,78,0],[996,31,90,2],[1032,17,54,0],[1054,23,76,3],[1082,20,59,1],[1105,34,38,2],[1148,26,50,3],[1181,21,40,1],[1220,22,31,3]])tower(x,w,h,'#36958e','#247c7b',k)
for(let x=790;x<1280;x+=16)tower(x,18,Math.round(9+random()*31),'#509f93','#277c75',1)
for(let x=795;x<1390;x+=19)tower(x,23,Math.round(5+random()*15),'#207970','#146866',0)
rect(760,152,640,5,'#1c7169')
rect(280,157,1120,71,'url(#sea)')
for(let i=0;i<245;i++){
 rect(Math.round(336+1050*random()),Math.round(158+random()*70),Math.round(6+39*random()),1+i%2,i%3===0?'#298e89':'#e6ffeb',.43)
}
for(let i=0;i<44;i++)rect(Math.round(758+random()*76),Math.round(158+random()*66),Math.round(random()*42+3),1.9,'#fff8ce',.8)
path('M252 82C590 70 663 140 957 153L957 156C645 147 590 86 252 98Z','#287570')
for(const x of [412,526,626,706,771,824,865,899,925]){
 let y= Math.round(85+68*(1-Math.pow((957-x)/545,1.5))-6*Math.sin((x-412)/545*Math.PI))
 let w=(975-x)/27
 let end=158+Math.round(w*1.65)
 path(`M${x-w} ${y-2}h${w*1.65}l-${w*.5} ${w*.9}V${end}h-${w*.55}V${y+w*.9}Z`,'#286c6a')
}
path('M248 82C585 69 680 143 957 153L957 156C681 147 585 84 248 97Z','#236865')
function boat(x,y,s){
 art+=`<g transform="translate(${x} ${y}) scale(${s})"><path d="M-17 0h38l-6 5h-26Z" fill="#15524f"/><path d="M0 -3V-39L-15 -3ZM3 -34L17 -3H3Z" fill="#fffef2"/><path d="M1 0v-41" stroke="#096661"/><path d="M-11 8H13L4 10H-8" fill="#167e72"/></g>`
}
boat(898,189,.82);boat(734,173,.5);boat(1134,172,.43)
for(let [x,y,s] of [[677,70,.79],[707,52,1.05],[737,61,.72],[875,24,.73],[893,37,.54],[1058,43,.79]]){
 art+=`<path d="M-11 -3Q-3 -4 0 1Q4 -4 11 -4Q3 -2 0 4Q-4 -1 -11 -3" transform="translate(${x} ${y}) scale(${s})" fill="#155453"/>`
}
path('M1050 221Q1143 203 1188 179T1284 150L1400 98V228H1050Z','#238773')
path('M942 228Q1002 202 1082 205T1239 184L1400 147V228Z','#106352')
function palm(x,y,s,angle,c){
 art+=`<g transform="translate(${x} ${y}) scale(${s}) rotate(${angle})" fill="${c}"><path d="M-6 222Q13 80 0 0Q18 46 9 222Z"/>`
 for(let a of [-141,-115,-88,-70,-47,-22,7,34,53,78,93,115,141]){
 let len=Math.round(46+random()*32)
 art+=`<g transform="rotate(${a}) scale(${len/68} ${.7+random()*.4})"><path d="M0 3Q23 -36 68 -11 Q53 -16 45 -13L37 -16 L41 -12L35 -12L27 -17L32 -11Q16 -10 0 3"/>`
 for(let i=10;i<63;i+=3){let j=-3-13*Math.sin((i/75)*Math.PI);art+=`<path d="M${i} ${j-3}q5 1 ${7+random()*4} ${(72-i)*.19+4}l-8 -4Z"/>`}
 art+='</g>'
 }
 art+='</g>'
}
palm(1203,104,.65,-8,'#17685b');palm(1336,80,.84,5,'#0c564e')
palm(1267,48,1.05,-6,'#094e47');palm(1389,29,1.36,9,'#063e3b')
path('M1060 228Q1201 200 1232 196T1400 165V228Z','#074b41')
for(let i=0;i<85;i++){let x=Math.round(1080+random()*334);let y=Math.round(228-(x-1080)*.16+random()*10);let l=(x-1040)/6*random()+9
 for(let a of [-80,-51,-12,22,57,79]) art+=`<path d="M0 0Q-7 -10 1 -${l}Q9 -12 0 0" transform="translate(${x} ${y}) rotate(${a})" fill="${i%3?'#06463c':'#09594b'}"/>`
}
rect(0,0,1400,228,'url(#mist)')
art+='<rect width="100%" height="100%" filter="url(#grain)" opacity=".095" style="mix-blend-mode:multiply"/></svg>'
const scene=art.replace(/\d+\.\d{3,}/g,n=>Number(n).toFixed(1))
writeFileSync('dist/panel/bay.svg',scene)

// Reuse the same skyline, bridge and palms for a moonlit bay.
const night={
 '#aeeadf':'#10223f','#f5f8d8':'#326180','#fff6cf':'#7fa5ad','#dcf6eb':'#113234',
 '#9edecd':'#1a5665','#60c6b3':'#0d2d40','#fff7ad':'#84c4c8','#fff8d3':'#7fb6cf',
 '#fffde2':'#e2f6eb','#fffef0':'#456582','#a9deca':'#2e566d','#7fc8b6':'#25435c',
 '#75bdb1':'#173649','#63ada4':'#173140','#36958e':'#112838','#247c7b':'#0c1c2a',
 '#509f93':'#163140','#277c75':'#112736','#207970':'#0e2432','#146866':'#102534',
 '#1c7169':'#0d2634','#ddf9dc':'#9fddd9','#edfbce':'#ffca7b','#298e89':'#236886',
 '#e6ffeb':'#569eaa','#fff8ce':'#9bdcd6','#287570':'#172e3d','#286c6a':'#0d2330',
 '#236865':'#4b717e','#15524f':'#0b212b','#fffef2':'#8eb7c0','#096661':'#183944',
 '#167e72':'#0e3542','#155453':'#0e2732','#238773':'#123946','#106352':'#0e2b34',
 '#17685b':'#0c2832','#0c564e':'#0a202a','#094e47':'#091d27','#063e3b':'#071b24',
 '#074b41':'#081d24','#06463c':'#061920','#09594b':'#0c2630'
}
let stars=''
for(let i=0;i<90;i++){
 const x=Math.round(450+random()*950),y=Math.round(random()*84)
 stars+='<circle cx="'+x+'" cy="'+y+'" r="'+(i%6?'.75':'1.25')+'" fill="#dafff3" opacity=".65"/>'
}
const moonlit=scene.replace('preserveAspectRatio="none"','preserveAspectRatio="xMidYMid slice"').replace(/#[0-9a-f]{6}/g,color=>night[color]||color)
 .replace('<ellipse',stars+'<ellipse').replace('cy="94" r="59"','cy="75" r="32"')
writeFileSync('dist/panel/bay-night.svg',moonlit)
