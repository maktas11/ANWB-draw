const $=s=>document.querySelector(s), el=(tag,cls,txt)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(txt!=null)n.textContent=txt;return n};
const tr=(a,b)=>lang==='en'?b:a, key='anwb-draw-v1';
let lang=localStorage.getItem('anwb-lang')||'nl', room=Number(new URLSearchParams(location.search).get('room')||0);if(![0,1,2].includes(room))room=0;
const departments=[['Marketing','Marketing'],['IT & Innovatie','IT & Innovation'],['Klantenservice','Customer Service']];
const motions=[['walk','Lopen','Walk'],['fly','Vliegen','Fly'],['jump','Springen','Jump'],['crawl','Kruipen','Crawl']];
let sound=false, state={characters:[],backgrounds:{},reports:[]}, actors=new Map(), selected=null, draft=null, stream=null, toastTimer, forceId=null, forceUntil=0, remote=null, owner=null;
try{state={...state,...JSON.parse(localStorage.getItem(key)||'{}')}}catch{}
const uid=()=>globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2);
let localOwner=localStorage.getItem('anwb-owner');if(!localOwner){localOwner=uid();localStorage.setItem('anwb-owner',localOwner)}
function save(){try{localStorage.setItem(key,JSON.stringify(state));return true}catch{toast(tr('Opslag is vol. Verwijder een oude tekening.','Storage is full. Delete an old drawing.'));return false}}
function toast(s){$('#toast').textContent=s;$('#toast').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').classList.remove('show'),2600)}
// Original, quiet background melody; starts only after a visitor enables sound.
let audio=null,musicGain=null,musicTimer=null,nextBeat=0,beatIndex=0;
const tune=[60,64,67,72,67,64,62,67,65,69,72,76,72,69,67,64,57,60,64,69,64,60,62,64,55,59,62,67,62,59,60,64];
const bass=[48,53,45,43];
function audioNote(midi,t,duration,volume,destination,type='sine'){
  const o=audio.createOscillator(),g=audio.createGain();o.type=type;o.frequency.value=440*2**((midi-69)/12);
  o.connect(g);g.connect(destination);g.gain.setValueAtTime(.0001,t);
  g.gain.exponentialRampToValueAtTime(volume,t+.035);
  g.gain.exponentialRampToValueAtTime(.0001,t+duration);o.start(t);o.stop(t+duration+.02);
  o.onended=()=>{o.disconnect();g.disconnect()};
}
function musicTick(){
  if(!sound||!audio||audio.state!=='running')return;
  if(nextBeat<audio.currentTime)nextBeat=audio.currentTime+.04;
  while(nextBeat<audio.currentTime+.22){
    audioNote(tune[beatIndex%tune.length],nextBeat,.43,.115,musicGain,'sine');
    if(beatIndex%4===0)audioNote(bass[Math.floor(beatIndex/8)%4],nextBeat,1.3,.085,musicGain,'triangle');
    if(beatIndex%8===4)audioNote(tune[beatIndex%tune.length]-12,nextBeat,.75,.035,musicGain,'sine');
    beatIndex++;nextBeat+=.39;
  }
}
async function toggleSound(){
  const button=$('#sound');button.disabled=true;
  try{
    if(sound){
      sound=false;clearInterval(musicTimer);musicTimer=null;
      musicGain.gain.cancelScheduledValues(audio.currentTime);musicGain.gain.setTargetAtTime(0,audio.currentTime,.025);
    }else{
      const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)throw Error('Audio unavailable');
      if(!audio){audio=new Audio();musicGain=audio.createGain();musicGain.gain.value=0;musicGain.connect(audio.destination)}
      await audio.resume();if(audio.state!=='running')throw Error('Audio suspended');
      sound=true;musicGain.gain.cancelScheduledValues(audio.currentTime);musicGain.gain.setTargetAtTime(.48,audio.currentTime,.05);
      nextBeat=audio.currentTime+.06;musicTick();musicTimer=setInterval(musicTick,100);
    }
  }catch(e){sound=false;clearInterval(musicTimer);console.error(e);toast(tr('Geluid niet beschikbaar.','Audio unavailable.'))}
  finally{$('#soundState').textContent=sound?'✓':'×';button.setAttribute('aria-pressed',String(sound));button.disabled=false}
}
function beep(){if(!sound||!audio||audio.state!=='running')return;audioNote(76,audio.currentTime+.01,.23,.09,musicGain,'sine')}
 // Display-only transparent-margin removal. The stored canvas and edit image stay untouched.
const fittedImages=new Map();
function fittedImage(src){
  if(!src||!src.startsWith('data:image/png'))return Promise.resolve(src);
  if(fittedImages.has(src))return fittedImages.get(src);
  const promise=new Promise(resolve=>{
    const im=new Image();
    im.onload=()=>{
      try{
        const cv=document.createElement('canvas');cv.width=im.naturalWidth;cv.height=im.naturalHeight;
        const ctx=cv.getContext('2d',{willReadFrequently:true});ctx.drawImage(im,0,0);
        const w=cv.width,h=cv.height,p=ctx.getImageData(0,0,w,h).data;
        let left=w,right=-1,top=h,bottom=-1;
        for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(p[(y*w+x)*4+3]>0){left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y)}
        if(right<left){resolve(src);return}
        const dw=right-left+1,dh=bottom-top+1,pad=Math.max(2,Math.ceil(Math.max(dw,dh)*.045));
        const out=document.createElement('canvas');out.width=dw+pad*2;out.height=dh+pad*2;
        out.getContext('2d').drawImage(cv,left,top,dw,dh,pad,pad,dw,dh);resolve(out.toDataURL('image/png'));
      }catch{resolve(src)}
    };im.onerror=()=>resolve(src);im.src=src;
  });
  fittedImages.set(src,promise);if(fittedImages.size>100)fittedImages.delete(fittedImages.keys().next().value);return promise;
}
function showDrawing(img,src){
  img.dataset.source=src||'';img.src=src||'';
  fittedImage(src).then(fitted=>{if(img.dataset.source===src&&fitted)img.src=fitted});
}
const svg=(body)=>'data:image/svg+xml;charset=utf-8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 160"><g stroke="#243449" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round">'+body+'</g></svg>');
const art=[
'<path fill="#ffce55" d="M25 94 Q14 70 48 73 L72 79 L78 24 Q83 10 105 18 L126 28 Q132 44 106 45 L103 92 Q99 119 50 113Z"/><path fill="none" d="M32 111 L29 143 L39 141 M50 115 L52 147 L64 145 M87 111 L91 142 L103 141 M82 19 L77 7 M96 17 L104 6 M25 85 L9 68"/><circle fill="#e09242" cx="47" cy="90" r="8"/><circle fill="#e09242" cx="89" cy="60" r="7"/><circle fill="#e09242" cx="76" cy="101" r="8"/><circle cx="113" cy="29" r="2"/><path fill="none" d="M110 39 Q119 43 125 36"/>',
'<path fill="#8ad2f4" d="M23 95 Q11 62 47 50 Q67 43 89 59 Q94 29 118 36 Q145 48 126 78 Q119 116 71 119 Q40 116 23 95Z"/><path fill="#ffce00" d="M135 50 L154 59 L133 67Z"/><path fill="#0096da" d="M73 87 Q26 81 27 31 Q66 39 73 87Z"/><circle cx="122" cy="49" r="3"/><path fill="none" d="M74 119 L72 135 M88 118 L91 133"/>',
'<path fill="#c4d7ec" d="M42 22 L119 26 L123 81 L39 82Z"/><path fill="#0096da" d="M50 88 L112 86 L116 132 L48 134Z"/><path fill="none" d="M78 22 L75 8 M47 92 L25 116 M112 94 L139 78 M64 133 L57 150 M100 133 L111 150"/><circle fill="#ffce00" cx="75" cy="8" r="5"/><circle cx="63" cy="49" r="4"/><circle cx="99" cy="48" r="4"/><path fill="none" d="M65 66 L98 67"/><circle fill="#ffce00" cx="82" cy="109" r="8"/>',
'<path fill="#f3a5ab" d="M24 96 Q9 75 29 57 Q35 22 58 45 Q74 15 90 44 Q119 29 122 67 Q150 90 119 119 Q84 144 42 122Z"/><circle cx="52" cy="77" r="3"/><circle cx="91" cy="75" r="3"/><path fill="none" d="M55 95 Q72 111 92 94 M35 123 L21 139 M102 126 L113 142"/>',
'<path fill="#b9dca2" d="M15 102 Q19 68 42 72 Q32 42 57 34 Q80 19 95 47 Q124 44 134 76 Q153 110 114 128 L37 127Z"/><circle cx="55" cy="66" r="3"/><circle cx="91" cy="64" r="3"/><path fill="none" d="M56 82 Q75 100 92 82 M40 127 L35 142 M102 128 L110 142"/><path fill="#ffce00" d="M72 37 L65 16 L83 23 L96 10 L97 38Z"/>',
'<path fill="#fff" d="M27 107 Q12 76 41 59 L32 17 Q55 4 65 52 L91 51 Q93 5 113 15 L118 65 Q148 89 122 118 Q78 141 27 107Z"/><path fill="#f4b7c8" d="M43 25 L56 50 M104 24 L103 49"/><circle cx="55" cy="81" r="3"/><circle cx="96" cy="79" r="3"/><path fill="none" d="M70 94 L76 101 L83 94 M76 101 Q65 111 56 103 M76 101 Q89 111 97 103"/>',
'<path fill="#f28200" d="M23 87 Q20 49 67 46 L92 17 L103 49 L132 26 L131 77 Q155 119 110 131 Q55 143 23 87Z"/><path fill="#fff" d="M38 85 Q75 96 112 71 Q133 111 105 124 Q66 135 38 85Z"/><circle cx="67" cy="70" r="3"/><circle cx="107" cy="65" r="3"/><path fill="none" d="M88 89 L96 95 L103 87 M27 101 Q4 120 18 143"/>',
'<path fill="#caa5e2" d="M25 109 Q10 67 51 39 Q86 5 125 46 Q150 72 135 117Z"/><path fill="none" d="M38 112 Q22 141 51 134 Q71 152 85 128 Q110 151 126 119"/><circle cx="59" cy="77" r="4"/><circle cx="104" cy="72" r="4"/><path fill="none" d="M65 96 Q82 108 99 92"/>'
];
const people=['Lisa','Sam','Noor','Alex','Robin','Jules','Kim','Bo','Mila','Dani','Charlie','Jo','Tess','Nikki','Max','Jamie','Eli','Romy','Lou','Sasha','Isa','Mika','Finn','Ari'];
const hobbies=[['Ik word blij van nieuwe ideeën en een goede kop koffie.','I love new ideas and a good cup of coffee.'],['Ik ontdek graag nieuwe routes op de fiets.','I love discovering new cycling routes.'],['Ik help collega’s graag met creatieve oplossingen.','I love helping colleagues find creative solutions.'],['In mijn vrije tijd teken ik graag.','I enjoy drawing in my spare time.'],['Ik houd van natuur, wandelen en verrassingen.','I love nature, walking and surprises.'],['Ik vind het leuk om mensen met elkaar te verbinden.','I enjoy connecting people.']];
const seeds=people.map((name,i)=>({id:'demo-'+i,name,characterName:['Giraffie','Fladder','Bleep','Krabbel','Kroontje','Snuf','Vosje','Wolk'][i%8],department:i%3,intro:hobbies[i%6][0],introEn:hobbies[i%6][1],fact:'',project:'',photo:'',image:svg(art[i%8]),motion:motions[i%4][0],created:0,startRoom:i%3,offset:Math.floor(i/3)*8,owner:'demo',mock:true}));
function all(){return [...state.characters,...seeds.filter(s=>!state.hidden?.includes(s.id))]}
// A shared wall-clock route keeps departures before arrivals, even across devices.
const EXIT_WINDOW=5000, ENTRY_MS=3600;
function route(c,t=Date.now()){
  const interval=60000+(hash(c.id)%30000);
  const elapsed=Math.max(0,t-(c.journeyStart??c.created??0)+(c.offset||0)*1000);
  const lap=Math.floor(elapsed/interval),phase=elapsed%interval;
  return {room:((c.startRoom||0)+lap)%3,phase,remaining:interval-phase};
}
function roomOf(c,t=Date.now()){return route(c,t).room}
function hash(s){let h=0;for(let i=0;i<s.length;i++)h=(Math.imul(31,h)+s.charCodeAt(i))|0;return h>>>0}
function visible(){
  const t=Date.now(),recent=x=>x.created&&t-x.created<90000?1:0,priority=x=>Number(x.id===forceId&&t<forceUntil);
  return all().filter(c=>{const r=route(c,t);return r.room===room&&r.remaining>EXIT_WINDOW})
    .sort((a,b)=>priority(b)-priority(a)||recent(b)-recent(a)||(recent(a)?b.created-a.created:hash(a.id+Math.floor(t/70000))-hash(b.id+Math.floor(t/70000)))).slice(0,8);
}
// Keep movement state even when a character is not rendered in the selected room.
const journeys=new Map();
const reduceMotion=matchMedia('(prefers-reduced-motion: reduce)');
function bounce(position,velocity,seconds){
  const u=position+velocity*seconds, m=((u%2)+2)%2;
  if(m===0)return [0,Math.abs(velocity)];
  if(m===1)return [1,-Math.abs(velocity)];
  return [m<1?m:2-m,m<1?velocity:-velocity];
}
function advance(a,seconds){
  if(reduceMotion.matches||seconds<=0)return;
  [a.x,a.dx]=bounce(a.x,a.dx,seconds);
  [a.y,a.dy]=bounce(a.y,a.dy,seconds);
}
function getJourney(c,i,now){
  let a=journeys.get(c.id);
  if(!a){
    const h=hash(c.id), h2=hash(c.id+'-position');
    a={x:.06+(h2%89)/100,y:c.motion==='fly'?.08+(h%37)/100:.30+(h%65)/100,
      dx:(h%2?1:-1)*(.025+(h%9)*.002),dy:(h2%2?1:-1)*(c.motion==='fly'?.018:.009),stamp:now};
    // A deterministic time phase also avoids restarting at the same spot after a refresh.
    advance(a,((now-(c.created||0))/1000)%180);
    journeys.set(c.id,a);
  }else{
    advance(a,Math.max(0,(now-a.stamp)/1000));
    a.stamp=now;
  }
  return a;
}
function park(id,a,now=Date.now()){
  a.path.stamp=now;
  a.node.remove();
  actors.delete(id);
}
// Movement is continuous; screen edges are the portals between rooms.
function ease(t){return t*t*(3-2*t)}
function paintActor(a,now=Date.now()){
  const stage=$('#stage'),w=stage.clientWidth,h=stage.clientHeight,p=a.path,aw=a.node.offsetWidth,ah=a.node.offsetHeight;
  const margin=Math.min(w*.09,58),normal=margin+p.x*Math.max(0,w-aw-2*margin);
  let x=normal;
  if(a.crossing&&!reduceMotion.matches){
    const c=a.crossing,t=Math.max(0,Math.min(1,(now-c.start)/c.duration)),k=ease(t);
    if(c.kind==='in')x=(-aw-32)*(1-k)+normal*k;
    else x=c.from*(1-k)+(w+32)*k;
  }
  a.displayX=x;
  a.node.style.transform='translate('+x+'px,'+Math.max(0,p.y*(h-ah-15))+'px)';
}
function beginExit(a,now,quick=false){
  if(a.crossing?.kind==='out')return;
  a.visit=null;
  const r=route(a.c,now),scheduled=r.room===room&&r.remaining<=EXIT_WINDOW;
  const duration=scheduled?Math.max(300,Math.min(4500,r.remaining-100)):quick?1250:3200;
  a.crossing={kind:'out',start:now,duration,from:a.displayX??0};
  a.node.disabled=true;
}
let firstWorld=true;
function syncActors(instant=false){
  const items=visible(),ids=new Set(items.map(c=>c.id)),now=Date.now(),reduced=reduceMotion.matches;
  const quick=items.some(c=>c.id===forceId&&now<forceUntil&&!actors.has(c.id));
  const immediate=instant||firstWorld||reduced;firstWorld=false;
  for(const [id,a] of actors){
    if(!ids.has(id)){
      if(immediate)park(id,a,now);
      else beginExit(a,now,quick);
    }
  }
  items.forEach((c,i)=>{
    if(actors.has(c.id)){
      const a=actors.get(c.id);
      if(a.c.image!==c.image)showDrawing(a.img,c.image);
      if(a.c.motion!==c.motion)a.img.className=c.motion;
      a.node.querySelector('.name').textContent=c.characterName||c.name;
      a.node.setAttribute('aria-label',c.name);a.c=c;return;
    }
    // A departing actor occupies its slot until fully outside the screen.
    if(actors.size>=8)return;
    const node=el('button','actor');node.setAttribute('aria-label',c.name);
    const img=el('img',c.motion);img.alt='';showDrawing(img,c.image);
    const label=el('span','name',c.characterName||c.name);node.append(img,label);
    node.onclick=()=>openProfile(actors.get(c.id).c);
    const path=getJourney(c,i,now),a={c,node,img,path,visit:null,crossing:null};
    const phase=route(c,now).phase;
    // Normal room navigation shows ongoing positions, not a fresh entrance parade.
    // If a character is already entering, resume that particular entrance.
    if(!reduced&&(!immediate||phase<ENTRY_MS)){
      a.crossing={kind:'in',start:immediate?now-phase:now,duration:ENTRY_MS};
    }
    $('#stage').append(node);actors.set(c.id,a);paintActor(a,now);
  });
  const known=new Set(all().map(c=>c.id));
  for(const id of journeys.keys())if(!known.has(id)&&!actors.has(id))journeys.delete(id);
  $('#count').textContent=actors.size+' '+tr('characters op pad','characters on the move');
}
let last=performance.now(),lastDance=0;
function frame(now){
  const dt=Math.max(0,(now-last)/1000);last=now;
  const wall=Date.now(),reduced=reduceMotion.matches;
  for(const [id,a] of actors){
    const p=a.path;
    if(!reduced){
      if(!a.crossing&&a.visit&&actors.has(a.visit)&&!actors.get(a.visit).crossing&&dt<1){
        const b=actors.get(a.visit),q=b.path,k=Math.min(1,dt*.8);
        p.x+=(q.x-p.x)*k;p.y+=(q.y-p.y)*k;
        if(Math.hypot(q.x-p.x,q.y-p.y)<.13){reaction(a.c.id,'👋');reaction(b.c.id,'👋');a.visit=null}
      }else advance(p,dt);
    }
    p.stamp=wall;paintActor(a,wall);
    if(a.crossing&&(reduced||wall-a.crossing.start>=a.crossing.duration)){
      if(a.crossing.kind==='out'){park(id,a,wall);continue}
      a.crossing=null;
    }
  }
  if(now-lastDance>24000&&actors.size>1&&!reduced){
    lastDance=now;const arr=[...actors.values()].filter(a=>!a.crossing);
    if(arr.length>1){const a=arr[Math.floor(Math.random()*arr.length)],b=arr[(arr.indexOf(a)+1)%arr.length];a.visit=b.c.id;reaction(a.c.id,'♪');
      a.img.animate([{rotate:'0deg'},{rotate:'-14deg'},{rotate:'14deg'},{rotate:'0deg'}],{duration:900,iterations:2});}
  }
  requestAnimationFrame(frame);
}
function reaction(id,emoji){const a=actors.get(id);if(!a)return;const s=el('span','reaction',emoji);a.node.append(s);setTimeout(()=>s.remove(),1700)}
function paper(){
  const c=$('#paper'),w=c.clientWidth,h=c.clientHeight,d=Math.min(devicePixelRatio||1,2);
  if(!w||!h)return;
  c.width=Math.round(w*d);c.height=Math.round(h*d);
  const x=c.getContext('2d');x.scale(d,d);
  x.fillStyle='#fffefa';x.fillRect(0,0,w,h);
  let seed=room+210;const rand=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296};
  // Large hand-drawn shapes, with a different composition and dominant brand color per room.
  const layouts=[
    [{cx:.13,cy:.76,rx:.43,ry:.36,col:'#FFCE00',fill:.24,ink:.55,tilt:-.36},{cx:.84,cy:.59,rx:.39,ry:.43,col:'#0096DA',fill:.13,ink:.37,tilt:.28},{cx:.50,cy:1.04,rx:.45,ry:.24,col:'#FFCE00',fill:.17,ink:.40,tilt:.14},{cx:.91,cy:.02,rx:.22,ry:.22,col:'#FFCE00',fill:.21,ink:.52,tilt:-.3}],
    [{cx:.76,cy:.70,rx:.52,ry:.44,col:'#0096DA',fill:.23,ink:.49,tilt:.29},{cx:.04,cy:.72,rx:.28,ry:.40,col:'#FFCE00',fill:.21,ink:.52,tilt:-.32},{cx:.42,cy:1.05,rx:.44,ry:.22,col:'#003D86',fill:.10,ink:.32,tilt:-.36},{cx:.91,cy:.02,rx:.24,ry:.19,col:'#0096DA',fill:.17,ink:.45,tilt:.31}],
    [{cx:.18,cy:.80,rx:.42,ry:.37,col:'#0096DA',fill:.19,ink:.45,tilt:-.31},{cx:.78,cy:.70,rx:.43,ry:.43,col:'#FFCE00',fill:.28,ink:.58,tilt:.36},{cx:.48,cy:1.04,rx:.33,ry:.22,col:'#003D86',fill:.08,ink:.29,tilt:.15},{cx:.91,cy:.03,rx:.23,ry:.21,col:'#FFCE00',fill:.22,ink:.53,tilt:-.28}]
  ];
  for(const p of layouts[room]){
    const cx=p.cx*w,cy=p.cy*h,rx=p.rx*w,ry=p.ry*h;
    x.save();x.translate(cx,cy);x.rotate(p.tilt);
    const shape=new Path2D();
    // Irregular soft-edged shape, like a broad patch colored with pencil.
    shape.moveTo(-rx*.99,-ry*.13);
    shape.bezierCurveTo(-rx*.87,-ry*.83,-rx*.32,-ry*1.10,rx*.15,-ry*.91);
    shape.bezierCurveTo(rx*.74,-ry*1.02,rx*1.08,-ry*.46,rx*.98,ry*.12);
    shape.bezierCurveTo(rx*.98,ry*.72,rx*.26,ry*1.06,-rx*.28,ry*.91);
    shape.bezierCurveTo(-rx*.79,ry*.91,-rx*1.10,ry*.51,-rx*.99,-ry*.13);shape.closePath();
    x.fillStyle=p.col;x.globalAlpha=p.fill;x.fill(shape);
    x.save();x.clip(shape);
    x.strokeStyle=p.col;x.lineCap='round';x.lineJoin='round';
    const spacing=Math.max(8,Math.min(w,h)*.019),len=ry*2.7;
    // Long, overlapping, imperfect pencil strokes instead of tiny scattered marks.
    for(let i=-rx-ry;i<rx+ry;i+=spacing){
      const offset=(rand()-.5)*spacing*1.2;
      x.globalAlpha=p.ink*(.55+rand()*.45);x.lineWidth=1.5+rand()*2.2;
      x.beginPath();x.moveTo(i+offset-len*.38,-len*.52);
      x.bezierCurveTo(i-len*.16+(rand()-.5)*20,-len*.19,i+len*.14+(rand()-.5)*25,len*.16,i+len*.38+offset,len*.52);
      x.stroke();
      x.globalAlpha=p.ink*.18;x.lineWidth=.75;
      x.beginPath();x.moveTo(i+offset+3-len*.38,-len*.52);x.lineTo(i+offset+5+len*.38,len*.52);x.stroke();
    }
    x.restore();
    x.globalAlpha=p.ink*.40;x.strokeStyle=p.col;x.lineWidth=2;x.stroke(shape);x.restore();
  }
  // Oversized freehand loops and travel marks reinforce the abstract drawing style.
  x.save();x.lineCap='round';x.lineJoin='round';x.strokeStyle='#003D86';x.globalAlpha=.27;x.lineWidth=2.2;
  x.setLineDash([9,13]);x.beginPath();x.moveTo(-20,h*.76);x.bezierCurveTo(w*.22,h*.51,w*.44,h*.96,w*.69,h*.65);x.bezierCurveTo(w*.83,h*.49,w*.92,h*.72,w+20,h*.48);x.stroke();x.setLineDash([]);
  x.strokeStyle=room===1?'#0096DA':'#F28200';x.globalAlpha=.50;x.lineWidth=2.8;
  const sx=w*.87,sy=h*.30,sz=Math.min(w,h)*.065;
  for(let i=0;i<5;i++){const a=i*Math.PI*2/5;x.beginPath();x.moveTo(sx+Math.cos(a)*sz*.60,sy+Math.sin(a)*sz*.60);x.lineTo(sx+Math.cos(a+.13)*sz,sy+Math.sin(a+.13)*sz);x.stroke()}
  x.restore();
}
let roomTransition=null;
function setRoom(n){
  const next=((n%3)+3)%3,changed=next!==room;
  if(!changed){renderPlaces();paper();const bg=state.backgrounds[room];$('#customBackground').style.backgroundImage=bg?'url("'+bg+'")':'none';syncActors();return}
  if(roomTransition)roomTransition();
  const world=$('#world'),stage=$('#stage'),paperCanvas=$('#paper'),custom=$('#customBackground');
  const direction=next===(room+1)%3?1:-1,duration=540;
  let overlay=null;
  if(!reduceMotion.matches&&world.animate){
    overlay=el('div','room-slide-old');overlay.setAttribute('aria-hidden','true');overlay.inert=true;
    const copy=el('canvas');copy.width=paperCanvas.width;copy.height=paperCanvas.height;copy.getContext('2d').drawImage(paperCanvas,0,0);copy.className='slide-paper';
    const oldBg=custom.cloneNode(false);oldBg.removeAttribute('id');oldBg.className='slide-custom';
    const oldStage=stage.cloneNode(true);oldStage.removeAttribute('id');oldStage.className='stage slide-stage';
    const box=stage.getBoundingClientRect(),outer=world.getBoundingClientRect();
    Object.assign(oldStage.style,{left:(box.left-outer.left)+'px',top:(box.top-outer.top)+'px',width:box.width+'px',height:box.height+'px',margin:'0'});
    overlay.append(copy,oldBg,oldStage);world.append(overlay);
  }
  for(const [id,a] of actors)park(id,a);room=next;
  const url=new URL(location.href);url.searchParams.set('room',room);history.replaceState(null,'',url);
  renderPlaces();paper();const bg=state.backgrounds[room];custom.style.backgroundImage=bg?'url("'+bg+'")':'none';syncActors(true);
  if(overlay){
    const options={duration,easing:'cubic-bezier(.25,.7,.25,1)',fill:'both'},incoming=[paperCanvas,custom,stage];
    const distance=world.clientWidth*direction;
    const animations=incoming.map(node=>node.animate([{transform:'translateX('+distance+'px)'},{transform:'translateX(0px)'}],options));
    const outgoing=overlay.animate([{transform:'translateX(0px)'},{transform:'translateX('+(-distance)+'px)'}],options);
    const cleanup=()=>{animations.forEach(a=>a.cancel());outgoing.cancel();overlay.remove();if(roomTransition===cleanup)roomTransition=null};
    roomTransition=cleanup;outgoing.finished.then(cleanup,()=>{});
  }
}
function renderPlaces(){const n=$('#places');n.replaceChildren();departments.forEach((d,i)=>{const b=el('button','',d[lang==='en'?1:0]);b.setAttribute('aria-current',String(i===room));b.onclick=()=>setRoom(i);n.append(b)})}
function applyLanguage(){document.documentElement.lang=lang;document.querySelectorAll('[data-nl]').forEach(n=>n.textContent=n.dataset[lang]);$('#language').textContent=lang==='nl'?'EN':'NL';$('#prev').ariaLabel=tr('Vorige omgeving','Previous world');$('#next').ariaLabel=tr('Volgende omgeving','Next world');renderPlaces();syncActors();syncLabel()}
function syncLabel(){$('#sync').textContent=remote?tr('Online wereld','Online world'):tr('Lokale demo · dit apparaat','Local demo · this device')}
function closeModal(){if(stream){stream.getTracks().forEach(t=>t.stop());stream=null}if($('#modal').open)$('#modal').close();draft=null}
$('#modal').addEventListener('close',()=>{if(stream){stream.getTracks().forEach(t=>t.stop());stream=null}draft=null});
function shell(title,step){const n=el('section','sheet'),h=el('header'),left=el('div');if(step){left.append(el('div','step',tr('Stap ','Step ')+step+' / 4'))}left.append(el('h2','',title));const b=el('button','close','×');b.ariaLabel=tr('Sluiten','Close');b.onclick=closeModal;h.append(left,b);n.append(h);if(step){const p=el('div','progress');for(let i=1;i<=4;i++)p.append(el('i',i<=step?'active':''));n.append(p)}$('#modalBody').replaceChildren(n);if(!$('#modal').open)$('#modal').showModal();return n}
function button(label,fn,primary=false){const b=el('button','sketch'+(primary?' primary':''),label);b.type='button';b.onclick=fn;return b}
function actions(n,...buttons){const a=el('div','actions');a.append(...buttons);n.append(a);return a}
function startDraw(background=false,existing=null){draft={background,existing,image:existing?.image||'',motion:existing?.motion||'walk',name:existing?.name||'',characterName:existing?.characterName||'',department:existing?.department??room,intro:existing?.intro||'',fact:existing?.fact||'',project:existing?.project||'',photo:existing?.photo||''};drawStep()}
function drawStep(){const d=draft,n=shell(d.background?tr('Teken de achtergrond','Draw the background'):tr('Teken jouw character!','Draw your character!'),d.background?0:1);n.append(el('p','muted',tr('Alles mag. Jouw tekening blijft precies zoals jij hem maakt.','Anything goes. Your drawing stays exactly as you make it.')));const wrap=el('div','drawing-wrap'),c=el('canvas');c.width=d.background?1200:800;c.height=d.background?650:480;wrap.append(c);n.append(wrap);const ctx=c.getContext('2d',{willReadFrequently:true});let tool='pencil',color='#003D86',size=7,active=false,history=[],redo=[],lastPoint=null,ready=false;
const snapshot=()=>ctx.getImageData(0,0,c.width,c.height);function remember(){history.push(snapshot());if(history.length>18)history.shift();redo=[]}
function load(src){if(!src){ready=true;return}const im=new Image();im.onload=()=>{ctx.drawImage(im,0,0,c.width,c.height);ready=true};im.onerror=()=>{ready=true};im.src=src}load(d.image||(d.background?state.backgrounds[room]:''));
const pos=e=>{const r=c.getBoundingClientRect(),scale=Math.min(r.width/c.width,r.height/c.height);return {x:(e.clientX-r.left-(r.width-c.width*scale)/2)/scale,y:(e.clientY-r.top-(r.height-c.height*scale)/2)/scale}};
function stroke(a,b,e){ctx.globalCompositeOperation=tool==='eraser'?'destination-out':'source-over';ctx.strokeStyle=color;ctx.fillStyle=color;ctx.globalAlpha=tool==='pencil'?.76:1;ctx.lineWidth=(tool==='brush'?size*2:tool==='eraser'?size*3:size)*(e.pointerType==='pen'&&e.pressure?Math.max(.35,e.pressure):1);ctx.lineCap='round';ctx.lineJoin='round';ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x+.01,b.y+.01);ctx.stroke();ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over'}
c.onpointerdown=e=>{if(!ready||e.button>0)return;e.preventDefault();c.setPointerCapture(e.pointerId);remember();active=true;lastPoint=pos(e);stroke(lastPoint,lastPoint,e)};c.onpointermove=e=>{if(!active)return;const p=pos(e);stroke(lastPoint,p,e);lastPoint=p};c.onpointerup=c.onpointercancel=()=>{active=false;lastPoint=null};
const bar=el('div','toolbar'),tools=[];for(const [v,a,b] of [['pencil','✎ Potlood','✎ Pencil'],['brush','Brush','Brush'],['eraser','Gum','Eraser']]){const k=el('button','tool'+(tool===v?' selected':''),tr(a,b));k.onclick=()=>{tool=v;tools.forEach(t=>t.classList.remove('selected'));k.classList.add('selected')};tools.push(k);bar.append(k)}
const colors=['#003D86','#FFCE00','#0096DA','#F28200','#CC2C26','#007000','#6E0078','#222222','#FFFFFF'],swatches=[];const cp=el('input');cp.type='color';cp.value=color;cp.ariaLabel=tr('Eigen kleur','Custom color');for(const col of colors){const k=el('button','swatch'+(col===color?' selected':''));k.style.background=col;k.title=col;k.ariaLabel=col;k.onclick=()=>{color=col;cp.value=col;swatches.forEach(t=>t.classList.remove('selected'));k.classList.add('selected')};swatches.push(k);bar.append(k)}cp.oninput=()=>{color=cp.value;swatches.forEach(t=>t.classList.remove('selected'))};bar.append(cp);const range=el('input');range.type='range';range.min='2';range.max='35';range.value=size;range.ariaLabel=tr('Lijndikte','Stroke width');range.oninput=()=>size=Number(range.value);bar.append(range);
for(const [label,fn] of [['↶',()=>{if(history.length){redo.push(snapshot());ctx.putImageData(history.pop(),0,0)}}],['↷',()=>{if(redo.length){history.push(snapshot());ctx.putImageData(redo.pop(),0,0)}}],[tr('Wissen','Clear'),()=>{remember();ctx.clearRect(0,0,c.width,c.height)}]]){const b=el('button','tool',label);b.onclick=fn;bar.append(b)}n.append(bar);
actions(n,button(tr('Annuleren','Cancel'),closeModal),button(d.background?tr('Opslaan','Save'):tr('Verder! →','Next! →'),async()=>{if(!ready)return;const pixels=snapshot().data;let has=false;for(let i=3;i<pixels.length;i+=4){if(pixels[i]){has=true;break}}if(!has&&!d.background){toast(tr('Teken eerst iets!','Draw something first!'));return}d.image=c.toDataURL('image/png');if(d.background){state.backgrounds[room]=has?d.image:'';save();await publishBackground(room,state.backgrounds[room]);closeModal();setRoom(room);toast(tr('Achtergrond opgeslagen!','Background saved!'))}else motionStep()},true))}
function motionStep(){const d=draft,n=shell(tr('Hoe ga jij op pad?','How will you travel?'),2);n.append(el('p','muted',tr('Kies een beweging. We veranderen niets aan jouw tekening.','Choose a movement. We never change your drawing.')));const grid=el('div','motion-grid'),opts=[];for(const [v,a,b] of motions){const k=el('button','motion-option'+(d.motion===v?' selected':''));const im=el('img',v);showDrawing(im,d.image);im.alt='';k.append(im,el('span','',tr(a,b)));k.onclick=()=>{d.motion=v;opts.forEach(o=>o.classList.remove('selected'));k.classList.add('selected')};opts.push(k);grid.append(k)}n.append(grid);actions(n,button(tr('← Terug','← Back'),drawStep),button(tr('Verder! →','Next! →'),profileStep,true))}
function profileStep(){const d=draft,n=shell(tr('Vertel iets over jezelf','Tell us about yourself'),3);const f=el('form','formgrid');const add=(label,k,required=false,multi=false,full=false)=>{const l=el('label','field'+(full?' full':''),label+(required?' *':'')),v=el(multi?'textarea':'input');v.required=required;v.maxLength=multi?450:80;v.value=d[k];v.oninput=()=>d[k]=v.value;l.append(v);f.append(l);return v};add(tr('Jouw naam','Your name'),'name',true);add(tr('Naam character','Character name'),'characterName');const l=el('label','field',tr('Afdeling','Department')+' *'),s=el('select');departments.forEach((a,i)=>{const o=el('option','',tr(...a));o.value=i;s.append(o)});s.value=d.department;s.onchange=()=>d.department=Number(s.value);l.append(s);f.append(l);add(tr('Korte introductie','Short introduction'),'intro',true,true,true);add(tr('Leuk feitje of hobby','Fun fact or hobby'),'fact');add(tr('Project of boodschap','Project or message'),'project',false,true,true);
const pl=el('div','field full',tr('Foto (optioneel)','Photo (optional)')),area=el('div','camera'),preview=el('img','photo-preview');preview.alt=tr('Voorbeeld foto','Photo preview');preview.hidden=!d.photo;if(d.photo)preview.src=d.photo;const upload=el('input');upload.type='file';upload.accept='image/*';upload.ariaLabel=tr('Foto uploaden','Upload photo');upload.onchange=async()=>{if(!upload.files[0])return;try{const bitmap=await createImageBitmap(upload.files[0]);const cv=el('canvas');const ratio=Math.min(1,360/Math.max(bitmap.width,bitmap.height));cv.width=bitmap.width*ratio;cv.height=bitmap.height*ratio;cv.getContext('2d').drawImage(bitmap,0,0,cv.width,cv.height);bitmap.close();d.photo=cv.toDataURL('image/jpeg',.8);preview.src=d.photo;preview.hidden=false}catch{toast(tr('Foto kon niet worden geopend.','Could not open photo.'))}};
const camera=button(tr('📷 Maak foto','📷 Take photo'),async()=>{if(stream)return;try{stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:'user'},audio:false});const v=el('video');v.autoplay=true;v.playsInline=true;v.muted=true;v.srcObject=stream;const capture=button(tr('Maak foto!','Capture!'),()=>{if(!v.videoWidth)return;const cv=el('canvas');cv.width=320;cv.height=320*v.videoHeight/v.videoWidth;cv.getContext('2d').drawImage(v,0,0,cv.width,cv.height);d.photo=cv.toDataURL('image/jpeg',.85);preview.src=d.photo;preview.hidden=false;stream.getTracks().forEach(t=>t.stop());stream=null;v.remove();capture.remove()});area.append(v,capture)}catch{toast(tr('Camera niet beschikbaar. Upload een foto.','Camera unavailable. Upload a photo.'))}});
area.append(preview,camera,upload,button(tr('Verwijder foto','Remove photo'),()=>{d.photo='';preview.hidden=true;upload.value=''}));pl.append(area);f.append(pl);
const notice=el('div','notice',tr('Openbare prototype-demo. Gebruik fictieve gegevens en alleen foto’s die je mag delen.','Public prototype demo. Use fictional information and only photos you may share.'));notice.classList.add('full');f.append(notice);const ck=el('label','check field full'),checkbox=el('input');checkbox.type='checkbox';checkbox.required=true;ck.append(checkbox,el('span','',tr('Ik begrijp dat mijn character en informatie zichtbaar worden voor andere bezoekers.','I understand my character and information will be visible to other visitors.')));f.append(ck);n.append(f);const next=button(tr('Op pad! →','Let’s go! →'),()=>{if(!f.reportValidity())return;if(!d.name.trim()||!d.intro.trim()){toast(tr('Vul naam en introductie in.','Enter your name and introduction.'));return}launchStep()},true);actions(n,button(tr('← Terug','← Back'),()=>{if(stream){stream.getTracks().forEach(t=>t.stop());stream=null}motionStep()}),next);f.onsubmit=e=>{e.preventDefault();next.click()}}
async function launchStep(){const d=draft;if(stream){stream.getTracks().forEach(t=>t.stop());stream=null}const old=d.existing,c={id:old?.id||uid(),owner:owner||localOwner,name:d.name.trim(),characterName:d.characterName.trim(),department:d.department,intro:d.intro.trim(),fact:d.fact.trim(),project:d.project.trim(),photo:d.photo,image:d.image,motion:d.motion,created:old?.created||Date.now(),journeyStart:Date.now(),startRoom:room,offset:0,mock:false};const before=state.characters;state.characters=[c,...before.filter(x=>x.id!==c.id)];if(!save()){state.characters=before;return}await publish(c);forceId=c.id;forceUntil=Date.now()+90000;const n=shell(tr('Jouw character is onderweg!','Your character is on the road!'),4);n.classList.add('launch');const im=el('img');showDrawing(im,c.image);im.alt='';n.append(im,el('p','',tr('Vanaf nu maakt jouw krabbel deel uit van de wereld.','Your doodle is now part of the world.')));actions(n,button(tr('Bekijk de wereld!','See the world!'),()=>{closeModal();setRoom(room);reaction(c.id,'✨')},true));beep();syncActors()}
const reactionTypes=[['👋','Zeg hallo','Say hello'],['❤️','Compliment','Compliment'],['🙌','High five','High five']];
const localCount=(id,emoji)=>Number(state.reactionCounts?.[id]?.[emoji]||0);
let profileCounterRefresh=null;
function openProfile(c){
  selected=c;const n=shell(tr('Hoi, ik ben ','Hi, I’m ')+c.name+'!'),profile=el('div','profile'),art=el('div','profile-art'),im=el('img');showDrawing(im,c.image);im.alt=c.characterName||c.name;art.append(im);
  const info=el('div');if(c.photo){const p=el('img','profile-photo');p.src=c.photo;p.alt=c.name;info.append(p)}
  info.append(el('div','muted',tr(...departments[c.department]||departments[0])+(c.mock?' · '+tr('Voorbeeldprofiel','Example profile'):'')),el('p','',lang==='en'&&c.introEn?c.introEn:c.intro));
  if(c.fact)info.append(el('h3','',tr('Leuk feitje','Fun fact')),el('p','',c.fact));
  if(c.project)info.append(el('h3','',tr('Project / boodschap','Project / message')),el('p','',c.project));
  const r=el('div','reacts'),counters=new Map();
  function updateCounts(){
    for(const [emoji,badge] of counters)badge.textContent='+'+localCount(c.id,emoji);
  }
  async function refreshCounts(){
    if(!remote){updateCounts();return}
    const counts=await Promise.all(reactionTypes.map(async ([emoji])=>{
      const {count,error}=await remote.from('reactions').select('*',{count:'exact',head:true}).eq('character_id',c.id).eq('emoji',emoji);
      return [emoji,error?null:count];
    }));
    if(!n.isConnected)return;
    for(const [emoji,count] of counts)if(count!==null)counters.get(emoji).textContent='+'+count;
  }
  for(const [emoji,a,b] of reactionTypes){
    const k=el('button','vote-button'),badge=el('span','vote-count','+'+localCount(c.id,emoji));
    badge.setAttribute('aria-live','polite');k.append(el('span','',emoji+' '+tr(a,b)),badge);counters.set(emoji,badge);
    k.onclick=async()=>{
      k.disabled=true;
      try{
        const ok=await sendReaction(c.id,emoji);
        if(!ok){toast(tr('Reactie niet opgeslagen.','Reaction not saved.'));return}
        if(remote){const previous=Number(badge.textContent.slice(1))||0;badge.textContent='+'+(previous+1);await refreshCounts()}
        else updateCounts();
        badge.animate?.([{transform:'scale(1.25)'},{transform:'scale(1)'}],{duration:240});
        reaction(c.id,emoji);beep();toast(tr('Reactie toegevoegd!','Reaction added!'));
      }finally{k.disabled=false}
    };r.append(k);
  }
  profileCounterRefresh=id=>{if(id===c.id&&n.isConnected)refreshCounts()};
  info.append(r);profile.append(art,info);n.append(profile);refreshCounts();
  const report=button(tr('Rapporteer','Report'),async()=>{const reason=prompt(tr('Waarom wil je dit character rapporteren?','Why report this character?'));if(!reason?.trim())return;const entry={character_id:c.id,reason:reason.slice(0,500),created:Date.now()};state.reports.push(entry);save();await publishReport(entry);toast(tr('Rapport ontvangen.','Report received.'));closeModal()});
  report.classList.add('danger');actions(n,report,button(tr('Verder kijken','Keep exploring'),closeModal,true))
}
function isMine(c){return c.owner===localOwner||c.owner===owner}
function mine(){const n=shell(tr('Mijn characters','My characters'));const items=state.characters.filter(isMine);if(!items.length)n.append(el('p','',tr('Je hebt nog geen characters gemaakt.','You haven’t made any characters yet.')));for(const c of items){const row=el('div','mine-row'),im=el('img');showDrawing(im,c.image);im.alt='';row.append(im,el('strong','',c.characterName||c.name),button(tr('Bewerk','Edit'),()=>startDraw(false,c)),button(tr('Verwijder','Delete'),async()=>{if(!confirm(tr('Dit character verwijderen?','Delete this character?')))return;if(await removeRemote(c)){state.characters=state.characters.filter(x=>x.id!==c.id);save();syncActors();mine()}}));n.append(row)}actions(n,button(tr('Nieuw character','New character'),()=>startDraw(),true))}
async function initRemote(){const cfg=window.ANWB_CONFIG;if(!cfg?.supabaseUrl||!cfg?.supabaseKey)return;try{const {createClient}=await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm');const client=createClient(cfg.supabaseUrl,cfg.supabaseKey);let {data:{session}}=await client.auth.getSession();if(!session){const r=await client.auth.signInAnonymously();if(r.error)throw r.error;session=r.data.session}owner=session.user.id;remote=client;await refreshRemote();client.channel('draw-world').on('postgres_changes',{event:'*',schema:'public',table:'characters'},refreshRemote).on('postgres_changes',{event:'*',schema:'public',table:'backgrounds'},refreshRemote).on('postgres_changes',{event:'INSERT',schema:'public',table:'reactions'},p=>{reaction(p.new.character_id,p.new.emoji);profileCounterRefresh?.(p.new.character_id)}).subscribe();syncLabel()}catch(e){remote=null;console.error(e);syncLabel();toast(tr('Online opslag niet beschikbaar; lokale demo actief.','Online storage unavailable; local demo active.'))}}
async function refreshRemote(){if(!remote)return;const [a,b]=await Promise.all([remote.from('characters').select('*'),remote.from('backgrounds').select('*')]);if(a.error||b.error){console.error(a.error||b.error);return}state.characters=[...state.characters.filter(c=>c.owner===localOwner),...a.data.map(r=>({...r.payload,id:r.id,owner:r.owner}))];for(const row of b.data)state.backgrounds[row.room]=row.image;save();syncActors();$('#customBackground').style.backgroundImage=state.backgrounds[room]?'url("'+state.backgrounds[room]+'")':'none'}
async function publish(c){if(!remote)return;const {error}=await remote.from('characters').upsert({id:c.id,owner,payload:c});if(error){console.error(error);toast(tr('Niet online opgeslagen.','Not saved online.'))}}
async function removeRemote(c){if(remote&&c.owner===owner){const {error}=await remote.from('characters').delete().eq('id',c.id);if(error){toast(tr('Verwijderen mislukt.','Delete failed.'));return false}}return true}
async function publishBackground(room,image){if(!remote)return;const {error}=await remote.from('backgrounds').upsert({room,image,owner});if(error)toast(tr('Achtergrond alleen lokaal opgeslagen.','Background saved locally only.'))}
async function publishReport(r){if(remote){const {error}=await remote.from('reports').insert({character_id:r.character_id,reason:r.reason,owner});if(error)toast(tr('Rapport alleen lokaal opgeslagen.','Report saved locally only.'))}}
async function sendReaction(id,emoji){
  if(remote){const {error}=await remote.from('reactions').insert({character_id:id,emoji,owner});if(error){console.error(error);return false}return true}
  state.reactionCounts??={};state.reactionCounts[id]??={};
  const before=localCount(id,emoji);state.reactionCounts[id][emoji]=before+1;
  if(!save()){state.reactionCounts[id][emoji]=before;return false}return true;
}
$('#language').onclick=()=>{lang=lang==='nl'?'en':'nl';localStorage.setItem('anwb-lang',lang);applyLanguage()};$('#sound').onclick=toggleSound;$('#sound').setAttribute('aria-pressed','false');$('#draw').onclick=()=>startDraw();$('#background').onclick=()=>startDraw(true);$('#mine').onclick=mine;$('#prev').onclick=()=>setRoom(room-1);$('#next').onclick=()=>setRoom(room+1);
addEventListener('storage',e=>{if(e.key===key&&!remote){try{state={...state,...JSON.parse(e.newValue)};syncActors();if(selected)profileCounterRefresh?.(selected.id)}catch{}}});
new ResizeObserver(paper).observe($('#world'));applyLanguage();setRoom(room);setInterval(syncActors,250);requestAnimationFrame(frame);initRemote();
