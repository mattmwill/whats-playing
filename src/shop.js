const $=i=>document.getElementById(i), DATA=JSON.parse($('shop-data').textContent), ART=JSON.parse($('shop-art').textContent);
const R=new Map(DATA.records.map(r=>[r.id,r])), CARDS=new Map(DATA.sections.flatMap(w=>w.cards.map(c=>[c.id,c])));
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const day=s=>{const[y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'})};
const calm=()=>matchMedia('(prefers-reduced-motion:reduce)').matches;
const box={get(k){try{return localStorage.getItem(k)}catch{return null}},set(k,v){try{localStorage.setItem(k,v)}catch{}}};
let view=''; // which part of the shop you're standing in
const body=document.body, WALL={room:'#cdd3cf',ink:'#19211f'};
document.documentElement.style.setProperty('--grain',`url("data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="140" height="140"><filter id="n"><feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="2" seed="4"/><feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 .55 -.22"/></filter><rect width="140" height="140" filter="url(#n)" opacity=".55"/></svg>')}")`);
const paintRoom=l=>{const s=body.style;s.setProperty('--room',l.room);s.setProperty('--ink',l.ink);s.setProperty('--obi',l.obi||l.ink);s.setProperty('--obiInk',l.obiInk||l.room)};
const drawn=id=>`<svg viewBox="0 0 400 400" aria-hidden="true">${ART[id]||''}</svg>`;
// The real cover, live from where it lives. If it can't load, the shop's own drawing stands in.
const svg=(id,size=200)=>`<img src="${esc(R.get(id).cover.replaceAll('{s}',/coverart/.test(R.get(id).cover)?(size>250?500:250):size))}" alt="" data-art="${id}" draggable="false" decoding="async">`;
document.addEventListener('load',e=>{if(e.target.dataset?.art)e.target.classList.add('in')},true);
document.addEventListener('error',e=>{const id=e.target.dataset?.art;if(id)e.target.outerHTML=drawn(id)},true);

/* ---------- What you've kept. Each record remembers when it was last kept or let go, and the newest wins on every device. ---------- */
const shelf={all:{},kept:new Map(),where:'starting',key:box.get('shelf-key')||''};
try{shelf.all=JSON.parse(box.get('shelf')||'{}')||{}}catch{}
const settleShelf=()=>{shelf.kept=new Map(Object.entries(shelf.all).filter(([,v])=>v.on).map(([k,v])=>[k,{at:v.at}]));box.set('shelf',JSON.stringify(shelf.all))};settleShelf();
const joinKey=(location.hash.match(/^#join-([a-z0-9-]{32,40})$/)||[])[1];
if(joinKey){shelf.key=joinKey;box.set('shelf-key',joinKey);try{history.replaceState(null,'','#shelf')}catch{}}
let syncing=false,again=false;
async function sync(create){
  if(syncing){again=again||create||true;return}syncing=true;const sent=JSON.stringify(shelf.all);
  try{
    const r=await fetch('/api/shelf',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({key:shelf.key,create:!!create||!!shelf.kept.size,shelf:shelf.all})});
    if(!r.ok)throw 0;const j=await r.json();
    for(const[k,v]of Object.entries(j.shelf||{}))if(v&&typeof v.at==='string'&&(!shelf.all[k]||v.at>shelf.all[k].at))shelf.all[k]={at:v.at,on:!!v.on};
    if(j.key){shelf.key=j.key;box.set('shelf-key',j.key)}
    shelf.where='synced';if(JSON.stringify(shelf.all)!==sent)settleShelf();
  }catch{shelf.where=/^http/.test(location.protocol)&&shelf.key?'stuck':'device'}
  syncing=false;shelfChanged();if(again){const c=again;again=false;sync(c)}
}
const toggleKeep=id=>{
  const on=!shelf.kept.has(id);shelf.all[id]={at:new Date().toISOString(),on};settleShelf();shelfChanged();sync(on);
  if(on){const t=document.querySelector('.tabs [data-v=shelf]');t.classList.remove('bob');void t.offsetWidth;t.classList.add('bob')}
  $('live').textContent=on?R.get(id).title+' is on your shelf.':R.get(id).title+' is off your shelf.';
};
const keptList=()=>[...shelf.kept].filter(([id])=>R.has(id)).sort((a,b)=>String(a[1].at)<String(b[1].at)?-1:1).map(([id])=>R.get(id));
const shelfWords=()=>({synced:shelf.kept.size?'Saved.':'',starting:'Fetching your shelf…',device:'Saved on this device only.',stuck:'Your last change hasn’t reached your other devices yet. It’s safe here, and I’ll try again.'})[shelf.where];
async function shareShelf(b){
  const url=location.origin+'/#join-'+shelf.key;
  try{if(navigator.share&&matchMedia('(pointer:coarse)').matches)await navigator.share({title:'My record shelf',url});else{await navigator.clipboard.writeText(url);b.textContent='Link copied. Open it on the other device.'}}
  catch(e){if(e?.name!=='AbortError'){const n=$('shelf-link');n.hidden=false;n.value=url;n.select()}}
}
function shelfChanged(){
  document.querySelectorAll('.keep').forEach(b=>setKeep(b,b.dataset.id));
  if(view==='shelf')drawShelf();if(view==='at-a-shop')drawAtShop();
}
setTimeout(()=>sync(false),0);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)sync(false)});

/* ---------- The crate ---------- */
const stage=$('stage'),deck=$('deck'),driver=$('driver'),said=$('said'),room=$('v-room'),crate=$('crate'),jacket=$('jacket'),spread=$('spread'),book=$('book'),lid=$('lid'),inner=$('inner'),leaf=$('leaf');
let list=[],at=0,ctx='',cameBy=null,els=new Map(),disc=null,settleT=0,shown=-1;
const FRONT=()=>[...DATA.order.map(id=>({id})),{card:{name:'That’s the front crate',note:'Flip back through, try another crate, or look in the back room.',paper:'#f7f7f2',end:1}}];
const sectionList=c=>[{card:c},...c.ids.map(id=>({id}))];
const lookOf=it=>it.id?R.get(it.id).look:WALL;
const strip=r=>`<div class="obi"><div><b>${esc(r.title)}</b><span>${esc(r.strip||r.artist)}</span></div><div style="flex-direction:column;align-items:center">${r.native?`<em lang="ja">${esc(r.native)}</em>`:''}<em${r.year.length>4?' class="span"':''}>${esc(r.year)}</em></div></div>`;
const front=r=>`<div class="face" style="background:${r.look.obi}">${svg(r.id,800)}</div>${strip(r)}`;
function make(i){
  const it=list[i],d=document.createElement('div');d.className='sleeve';
  if(it.id){const r=R.get(it.id),l=r.look;d.style.setProperty('--o',l.obi);d.style.setProperty('--oi',l.obiInk);
    d.innerHTML=`<div class="back"></div><div class="edge o"></div><div class="edge">${svg(it.id,800)}</div>${front(r)}`}
  else{d.style.setProperty('--o',it.card.paper);d.innerHTML=`<div class="back" style="left:0"></div><div class="edge"></div><div class="face divider" style="background:${esc(it.card.paper)}"><b>${esc(it.card.name)}</b><span>${esc(it.card.note)}</span></div>`}
  deck.append(d);els.set(i,d);return d;
}
let geo={S:300,L:22};
const measure=()=>{const d=els.get(at);if(d)geo={S:d.offsetWidth,L:d.offsetLeft};const tight=!open()&&document.documentElement.scrollHeight-innerHeight>10;room.classList.toggle('tight',tight);driver.style.bottom=innerWidth<960&&!tight?-said.offsetHeight+'px':''};
const THICK=.032,DOWN=3; // how thick a sleeve is, and how many you've flipped stay in sight
function pose(p){
  const{S}=geo,flat=calm(),step=Math.max(10,S*.03);
  for(const[i,d]of els)if(i<p-DOWN-.6||i>p+4.3){d.remove();els.delete(i)}
  for(let i=Math.max(0,Math.ceil(p-DOWN-.5));i<=Math.min(list.length-1,p+4.2);i++){
    const d=els.get(i)||make(i),k=i-p;let t='',o=1,dark=0,z=100-i;
    if(flat){const n=Math.round(k);o=k>-.5?1:0;const s=n>0?1-Math.min(3,n)*.045:1;t=`translateY(${n>0?-Math.min(3,n)*step-S*(1-s):0}px) scale(${s})`}
    else if(k<0){ // tipped toward you, hinged on the bottom edge, until it's lying on the ones you've already flipped, edge toward you
      const u=Math.min(1,-k),under=clamp(-k-1,0,DOWN-1);t=`translateY(${(under*S*THICK*1.12).toFixed(1)}px) rotateX(${(-79.5*Math.sin(u*Math.PI/2)).toFixed(2)}deg)`;dark=u*.4;z=300+i}
    else{const n=Math.min(k,3.4),s=1-n*.045;t=`translateY(${(-n*step-S*(1-s)).toFixed(1)}px) scale(${s.toFixed(4)})`;dark=Math.min(1,k)*.3;if(k>3)o=Math.max(0,1-(k-3))}
    d.style.transform=t;d.style.opacity=o;d.style.zIndex=z;d.style.setProperty('--shade',dark.toFixed(3));d.classList.toggle('front',i===Math.round(p));
  }
}
function putDisc(){
  const it=list[at];if(disc&&disc.parentNode===els.get(at)&&it?.id){stage.classList.add('playing');return}
  disc?.remove();disc=null;if(!it?.id)return;
  disc=document.createElement('div');disc.className='disc';disc.innerHTML='<u></u>';
  els.get(at)?.querySelector('.back').after(disc);
  void disc.offsetWidth;stage.classList.add('playing');
}
let pos=0,vel=0,anim=0,aim=0,drag=null,dragged=false;
const last=()=>list.length-1,clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),open=()=>body.classList.contains('opened');
function onFlip(){
  if(view!=='room')return;
  const n=clamp(Math.round(pos),0,last()),off=pos-n;pose(pos);
  if(Math.abs(pos-shown)>.03&&!room.classList.contains('moving')){room.classList.add('moving');stage.classList.remove('playing','handed');shut(1)}
  if(n!==at){at=n;paintRoom(lookOf(list[at]));speak()}
  said.style.setProperty('--fade',Math.max(0,1-Math.abs(off)*2.4).toFixed(3));said.style.setProperty('--drift',(calm()?0:off*44).toFixed(1)+'px');
}
function settle(){
  if(view!=='room'||drag)return;
  if(at!==shown){if(shown>=0&&cameBy&&list[at].id!==cameBy.to)cameBy=null;shown=at;
    const id=list[at].id;if(ctx==='front')try{history.replaceState(null,'','#'+(id||''))}catch{}}
  aim=at;said.style.removeProperty('--fade');said.style.removeProperty('--drift');
  room.classList.remove('moving');if(!open())putDisc();measure();
}
function glide(to){
  aim=to=clamp(to,0,last());cancelAnimationFrame(anim);
  if(calm()){pos=to;vel=0;onFlip();settle();return}
  let then=performance.now();
  const step=now=>{let dt=Math.min(.04,(now-then)/1000);then=now;
    for(;dt>0;dt-=.008){const h=Math.min(.008,dt);vel+=(-105*(pos-to)-20*vel)*h;pos+=vel*h}
    if(Math.abs(pos-to)<.0015&&Math.abs(vel)<.02){pos=to;vel=0;onFlip();settle();return}
    onFlip();anim=requestAnimationFrame(step)};
  anim=requestAnimationFrame(step);
}
const flipTo=glide;
function openCrate(l,i,c,handed){
  list=l;ctx=c;at=aim=i;shown=-1;for(const d of els.values())d.remove();els.clear();disc?.remove();disc=null;shut(1);
  stage.classList.remove('playing','handed');cancelAnimationFrame(anim);pos=i;vel=0;drag=null;room.classList.remove('moving');
  paintRoom(lookOf(l[i]));make(i);said.removeAttribute('style');shown=at;speak();measure();pose(i);
  if(handed&&!calm()){stage.classList.add('handed');setTimeout(()=>stage.classList.remove('handed'),900)}
  clearTimeout(settleT);settleT=setTimeout(settle,handed?700:350);
}
// Your hand on the crate. Down tips the front record toward you, up stands the last one back. Left opens the jacket, with the cover under your finger.
const down=e=>{
  if(e.button||drag||open())return;
  cancelAnimationFrame(anim);dragged=false;
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,p:pos,ly:e.clientY,lt:e.timeStamp,v:0,mode:''};
  try{driver.setPointerCapture(e.pointerId)}catch{}
};
const move=e=>{const h=drag;if(!h||e.pointerId!==h.id)return;const dx=e.clientX-h.x,dy=e.clientY-h.y;
  if(!h.mode){if(Math.hypot(dx,dy)<7)return;dragged=true;
    h.mode=Math.abs(dy)>=Math.abs(dx)*.8?'flip':dx<0&&list[at]?.id&&Math.abs(pos-at)<.02?'open':'none';
    if(h.mode==='open'){ready();h.x0=h.lx=e.clientX;h.reach=clamp(h.x-stage.getBoundingClientRect().left+geo.S*.25,geo.S*.8,geo.S*1.45)}}
  if(h.mode==='flip'){let v=h.p+dy/(geo.S*.9);if(v<0)v*=.25;if(v>last())v=last()+(v-last())*.25;
    const dt=e.timeStamp-h.lt;if(dt>0){h.v=h.v*.4+(e.clientY-h.ly)/dt/(geo.S*.9)*1000*.6;h.ly=e.clientY;h.lt=e.timeStamp}
    pos=v;onFlip()}
  else if(h.mode==='open'){const dt=e.timeStamp-h.lt;if(dt>0){h.v=h.v*.4+(e.clientX-h.lx)/dt*.6;h.lx=e.clientX;h.lt=e.timeStamp}
    fold=clamp((h.x0-e.clientX)/h.reach,0,1);lay()}};
const letGo=e=>{const h=drag;if(!h||e.pointerId!==h.id)return;drag=null;setTimeout(()=>{dragged=false},60);const ok=e.type==='pointerup';
  if(h.mode==='flip'){const from=Math.round(h.p),v=e.timeStamp-h.lt>90?0:h.v;vel=v;glide(clamp(!ok?Math.round(pos):v>1?Math.ceil(pos):v<-1?Math.floor(pos):Math.abs(pos-from)>.28?from+Math.sign(pos-from):from,from-1,from+1));return}
  if(h.mode==='open'){const v=e.timeStamp-h.lt>90?0:h.v;fv=clamp(-v*1000/h.reach,-4,4);swing(ok&&v<.3&&(fold>.36||v<-.25)?1:0);return}
  if(pos!==Math.round(pos)){dragged=true;glide(Math.round(pos))}};
driver.addEventListener('pointerdown',down);driver.addEventListener('pointermove',move);driver.addEventListener('pointerup',letGo);driver.addEventListener('pointercancel',letGo);
// Tap the sleeve to open it, the ones peeking over the top to flip on, the pile at your end to flip back.
let thenPlay=false;
driver.addEventListener('click',e=>{
  if(dragged){dragged=false;return}
  const it=list[at],d=els.get(at);if(!d||open()||room.classList.contains('moving')||e.clientY>stage.getBoundingClientRect().bottom+4)return;
  const b=d.querySelector('.face').getBoundingClientRect();
  if(e.clientY<b.top-2)return flipTo(at+1);
  if(e.clientY>b.bottom+1)return at>0?flipTo(at-1):0;
  if(it.id&&e.clientX>b.right+4&&R.get(it.id).hear.apple)thenPlay=true; // tap the disc to put it on
  it.id?pull():it.card.end?0:flipTo(at+1);
});
let rolled=0,rest=0;
room.addEventListener('wheel',e=>{if(open()||room.classList.contains('tight')&&!stage.contains(e.target))return;e.preventDefault();
  const d=Math.abs(e.deltaY)>=Math.abs(e.deltaX)?e.deltaY:e.deltaX,now=e.timeStamp;if(now<rest||Math.abs(d)<4)return;rolled=Math.sign(d)===Math.sign(rolled)?rolled+d:d;
  if(Math.abs(rolled)>44){flipTo(aim+Math.sign(rolled));rolled=0;rest=now+380}},{passive:false});
document.addEventListener('touchstart',()=>{},{passive:true}); // iPhones only show the pressed look if something is listening
addEventListener('resize',()=>{if(view==='room'){measure();pose(pos);if(open())seat()}});
addEventListener('keydown',e=>{if(view!=='room'||e.metaKey||e.ctrlKey||e.altKey||/INPUT/.test(e.target.tagName))return;
  const up=e.key==='ArrowUp',dn=e.key==='ArrowDown';if(e.key==='Escape'&&open()){shut();return}if(open())return;if(dn||e.key==='ArrowRight'){e.preventDefault();flipTo(aim+1)}if(up||e.key==='ArrowLeft'){e.preventDefault();flipTo(aim-1)}});

const setKeep=(b,id)=>{const on=shelf.kept.has(id);b.textContent=on?'Kept':'Keep';b.setAttribute('aria-pressed',on);b.classList.toggle('full',on)};
const arrows=()=>`<button type="button" class="flip b" data-flip="-1" aria-label="Flip back"${at<1?' disabled':''}><svg viewBox="0 0 24 24"><path d="M5 15l7-7 7 7"/></svg></button><button type="button" class="flip" data-flip="1" aria-label="Flip on"${at>=list.length-1?' disabled':''}><svg viewBox="0 0 24 24"><path d="M5 9l7 7 7-7"/></svg></button>`;
function speak(){
  const it=list[at],f=document.activeElement?.dataset?.flip,refocus=()=>f&&said.querySelector(`[data-flip="${f}"]:not(:disabled)`)?.focus({preventScroll:true});clearOut();
  if(!it.id){const c=it.card;said.innerHTML=c.end?`<h1 class="line">Nothing else out here just now.</h1><div class="do"><a class="btn full" href="#sections">Crates</a><a class="btn" href="#back-room">Back room</a>${arrows()}</div>`
      :`<h1 class="sr">${esc(c.name)}. ${esc(c.note)}</h1><p class="line">First up, ${esc(R.get(list[1].id).title)} by ${esc(R.get(list[1].id).artist)}.</p><div class="do"><button type="button" class="btn full" data-flip="1">Flip through</button><a class="btn" href="#sections">Other crates</a></div>`;return}
  const r=R.get(it.id);
  said.innerHTML=`${cameBy&&cameBy.to===r.id?`<a class="by hand" href="#${cameBy.from}">From ${esc(R.get(cameBy.from).title)}, by way of ${esc(cameBy.why)}</a>`:''}<p class="line">${esc(r.line)}</p><h1 class="who"><b>${esc(r.title)}</b> by ${esc(r.artist)}</h1>
  <div class="do"><button type="button" class="btn full" id="pull" aria-expanded="false" aria-controls="jacket">Open it up</button><button type="button" class="btn keep" id="keep" data-id="${r.id}"></button>${arrows()}</div>`;
  setKeep($('keep'),r.id);refocus();
}
// A name you can tap, written [[id|as it reads]], and the little numbers that say where each statement came from.
const PEOPLE=new Map(DATA.people.map(n=>[n.id,n]));
const rich=t=>esc(t).replace(/\[\[([^|\]]+)\|([^\]]+)\]\]/g,(_,i,w)=>`<a class="name" href="#${PEOPLE.has(i)?'name-':''}${i}">${w}</a>`);
const from_=x=>`<sup>${[...x.s].sort((a,b)=>a-b).join(',')}</sup>`, said_=x=>`<p>${rich(x.t)}${from_(x)}</p>`;
const placard=p=>`<div class="placard">${p.made?`<p class="made">${rich(p.made.t)}${from_(p.made)}</p>`:''}${p.text.map(said_).join('')}${p.open?`<p class="unsure">What I couldn’t settle</p>${p.open.map(said_).join('')}`:''}</div>`;
const sourced=p=>`<ol class="sources">${p.sources.map(s=>`<li>${link(s.url,s.name)}<span>${esc(s.gave)}</span></li>`).join('')}</ol>`;
const link=(u,t)=>`<a href="${esc(u)}" target="_blank" rel="noopener">${esc(t)}</a>`;
const slip=id=>{const b=DATA.back.find(x=>x.title===DATA.tucked[id]);return b?`<aside class="slip"><h3 class="hand">Tucked behind this one</h3><p>${esc(b.title)}${b.artist!==b.title?', '+esc(b.artist):''}. ${esc(b.why)}</p><small>From the back room, so I haven’t fully researched it.</small>${link(b.url,'Seen at '+b.where)}</aside>`:''};
function writeNotes(r){
  const b=r.buy,h=r.hear,p=r.placard,who=(r.players||[]).map(([w,i])=>`<b>${rich(w)}</b>${i?' '+rich(i):''}`).join(', ');
  const band=document.createElement('div');band.className='band';band.id='band';
  band.innerHTML=`<h2>${esc(r.title)}</h2><p class="artist">${esc(r.artist)}${r.native?` <span lang="ja">${esc(r.native)}</span>`:''}</p>
   <dl id="credits"><dt>${p?'Recorded':'Made'}</dt><dd>${esc(p?p.made.t:r.year)}</dd>${who?`<dt>Playing</dt><dd class="plays">${who}</dd>`:''}<dt class="led">Sent by</dt><dd class="led">${r.led.map(l=>link(l.url,l.who)).join(', ')}</dd></dl>
   ${h.apple?`<div class="play"><button type="button" class="btn" id="play" aria-expanded="false">Play it here</button><a class="btn" href="${esc(h.apple)}" target="_blank" rel="noopener">Apple Music</a></div><div class="player" id="player"></div>`:`<p class="aside"><b>${esc(h.none)}</b>${h.alt?` ${esc(h.alt.why)} ${link(h.alt.url,h.alt.name)}.`:''}</p>`}`;
  // The sleeve never grows: one short paragraph inside, and the practical things on the back.
  leaf.innerHTML=`<div class="told">${p?p.text.map(x=>`<p>${rich(x.t)}</p>`).join(''):`<p>${esc(r.why)}</p>`}</div><div class="art2" style="--o:${r.look.obi};--oi:${r.look.obiInk}">${front(r)}</div>`;
  const back=document.createElement('div');back.className='back2';back.id='back2';
  back.innerHTML=`<h3>Start with</h3><p>${esc(r.start)}</p><h3>Buying a copy</h3><p><b>${esc(b.fair)}.</b> ${esc(b.status)}. ${esc(b.look)}</p><p>${b.unsure?`${esc(b.unsure)} `:''}${b.shop?link(b.shop.url,'See it at '+b.shop.name)+'. ':''}Checked ${day(b.checked)}.</p>
   <h3>Where this comes from</h3><p>${[...r.led.map(l=>[l.url,l.who]),...(p?p.sources.map(s=>[s.url,s.name]):[])].map(x=>link(...x)).join(', ')}</p>`;
  inner.innerHTML='';leaf.prepend(band,back);over(false,true);seat();
  $('outer').innerHTML=`<div style="--o:${r.look.obi};--oi:${r.look.obiInk}">${front(r)}</div>`;
  $('loose').innerHTML=`<div class="on"><h3 class="hand">If you like this one</h3>${r.to.map(([to,why,t])=>{const o=R.get(to);return`<a href="#${to}" data-from="${r.id}" data-why="${esc(why)}"><span class="mini">${svg(to)}</span><span>${esc(t)}<b>${esc(o.title)}, ${esc(o.artist)}</b></span></a>`}).join('')}</div>${slip(r.id)}<p class="dates">On the shelves since ${day(r.added)}.</p>`;
  $('shut').innerHTML=`<button type="button" class="btn full" data-back>Close it up</button><button type="button" class="btn" id="turn">Turn it over</button><button type="button" class="btn keep" data-id="${r.id}"></button>`;
  setKeep($('shut').querySelector('.keep'),r.id);jacket.dataset.id=r.id;
}
function play(){
  const p=$('player'),b=$('play'),r=R.get(list[at].id);if(!p)return;const on=!p.firstChild;
  p.innerHTML=on?`<iframe title="${esc(r.title)} on Apple Music" allow="autoplay *; encrypted-media *; fullscreen *; clipboard-write" sandbox="allow-forms allow-popups allow-same-origin allow-scripts allow-storage-access-by-user-activation allow-top-navigation-by-user-activation" src="${esc(r.hear.apple.replace('https://music.','https://embed.music.'))}?theme=light"></iframe><p class="aside">Whole songs if you’re signed in to Apple Music here, short previews if not.</p>`:'';
  b.textContent=on?'Take it off':'Play it here';b.setAttribute('aria-expanded',on);
  if(on)setTimeout(()=>p.scrollIntoView({block:'nearest',behavior:calm()?'auto':'smooth'}),60);
}
// Opening the jacket. fold runs from 0, shut in the crate, to 1, lying open. A finger or a spring moves it.
let fold=0,fv=0,fanim=0,from=null,lift=0;
const wide=()=>matchMedia('(min-width:700px)').matches;
const seat=()=>{const b=$('band'),home=wide()?inner:leaf;if(!b)return;if(b.parentNode!==home)home.prepend(b,$('back2'));const c=$('credits');wide()?b.querySelector('.artist').after(c):leaf.querySelector('.told').append(c)};
// Turn the open sleeve over to read the back, and over again to come back inside.
let turning=null;
function over(on,now){
  const set=()=>{room.classList.toggle('over',on);const b=$('turn');if(b)b.textContent=on?'Back inside':'Turn it over'};
  turning?.cancel();turning=null;if(now||calm()||room.classList.contains('over')===on)return set();
  const d=on?-1:1;turning=book.animate([{transform:'rotateY(0)'},{transform:`rotateY(${90*d}deg)`}],{duration:230,easing:'cubic-bezier(.5,0,.9,.5)'});
  turning.onfinish=()=>{set();turning=book.animate([{transform:`rotateY(${-90*d}deg)`},{transform:'rotateY(0)'}],{duration:330,easing:'cubic-bezier(.1,.6,.3,1)'});turning.onfinish=()=>{turning=null}};
} // credits go inside the cover if there are two sides to read, on top if there's one
const clearOut=()=>{delete jacket.dataset.id;for(const i of['inner','outer','leaf','loose','shut'])$(i).innerHTML=''};
function survey(){ // where the shut sleeve stands and where the open jacket lies, so one can become the other
  for(const x of[spread,book,lid,leaf])x.style.transform='none';crate.style.transform='';
  const a=els.get(at).querySelector('.face').getBoundingClientRect(),b=leaf.getBoundingClientRect();
  from={x:a.left-a.width*.155-b.left,y:a.top-b.top,k:a.width*1.155/b.width,extra:Math.max(0,b.height-b.width/1.155),two:wide()};
}
function ready(){
  const r=R.get(list[at].id);if(!r||open())return!!r;
  if(jacket.dataset.id!==r.id)writeNotes(r);scrollTo(0,0);jacket.hidden=false;body.classList.add('opened');stage.classList.remove('playing','handed');
  cancelAnimationFrame(fanim);fold=fv=lift=0;survey();lay();return true;
}
// One moment of the opening. The cover turns from lying on the page (0) to lying beside it (1), always between you and the page.
// Halfway, both sides lean in toward you and the far edge drops back, the way a jacket sits in your hands.
function lay(){
  const f=clamp(fold,0,1),q=f*f*(3-2*f),a=f*Math.PI,held=Math.sin(a),up=lift*clamp((f-.62)/.38,0,1)**2,c=from.extra*(1-clamp((f-.7)/.3,0,1)),clip=c>.5?`inset(-30px -30px ${c.toFixed(1)}px -30px)`:'';
  spread.style.transform=`translate(${(from.x*(1-q)).toFixed(2)}px,${(from.y*(1-q)-up).toFixed(2)}px) scale(${(1+(from.k-1)*(1-q)).toFixed(4)})`;
  spread.style.perspectiveOrigin=from.two?`${(75-25*q).toFixed(2)}% calc(var(--J)*.3)`:'';
  book.style.transform=`translateY(calc(var(--J)*${(.045*held).toFixed(4)})) rotateX(${(5*held).toFixed(2)}deg)`;
  leaf.style.transform=`rotateY(${(-17*held).toFixed(2)}deg)`;
  lid.style.transform=`rotateY(${(180*(1-f)).toFixed(2)}deg)`;
  leaf.style.clipPath=inner.style.clipPath=clip;
  leaf.style.setProperty('--sweep',((Math.cos(a)*1.1-1.6)*50).toFixed(1)+'%');leaf.style.setProperty('--dusk',(.66*clamp(1.12-f*1.25,0,1)).toFixed(3));
  inner.style.setProperty('--dim',(.62*clamp(1-(f-.35)/.6,0,1)).toFixed(3));$('outer').style.setProperty('--dim',(.42*Math.min(1,f*2)**1.6).toFixed(3));
  const away=clamp(f/.42,0,1);crate.style.opacity=(1-away).toFixed(3);crate.style.transform=`translateY(${(away*away*46).toFixed(1)}px)`;
  $('loose').style.opacity=$('shut').style.opacity=clamp((f-.75)/.25,0,1).toFixed(3);
}
function swing(to){
  cancelAnimationFrame(fanim);const end=()=>{fold=to;if(!to)lay();fv=0;to?opened():closed()};if(calm())return end();
  let then=performance.now();
  const step=now=>{let dt=Math.min(.04,(now-then)/1000);then=now;
    for(;dt>0;dt-=.008){const h=Math.min(.008,dt);fv+=(-40*(fold-to)-12.2*fv)*h;fold+=fv*h}
    if(Math.abs(fold-to)<.004&&Math.abs(fv)<.05)return end();
    lay();fanim=requestAnimationFrame(step)};
  fanim=requestAnimationFrame(step);
}
function opened(){
  for(const x of[spread,book,lid,leaf,inner,$('outer'),$('loose'),$('shut')])x.removeAttribute('style');
  const had=crate.contains(document.activeElement);room.classList.add('flat');crate.inert=true;$('pull')?.setAttribute('aria-expanded','true');
  if(had)$('shut').querySelector('[data-back]').focus({preventScroll:true});
  if(thenPlay&&!$('player')?.firstChild)play();thenPlay=false;
}
function closed(quiet){
  cancelAnimationFrame(fanim);const had=jacket.contains(document.activeElement);body.classList.remove('opened');room.classList.remove('flat');crate.inert=false;crate.removeAttribute('style');
  jacket.hidden=true;fold=fv=0;thenPlay=false;$('pull')?.setAttribute('aria-expanded','false');if(quiet)return;
  if(had)$('pull')?.focus({preventScroll:true});measure();putDisc();
}
function pull(){if(ready())swing(1)}
function unlay(){ // lift the open jacket off the table without it jumping
  over(false,true);  lift=scrollY;room.classList.remove('flat');crate.inert=false;scrollTo(0,0);survey();fold=1;fv=0;lay();
}
function shut(now){if(!open())return;if(now)return closed(1);if(room.classList.contains('flat'))unlay();swing(0)}
// Swipe right across the open jacket to close it.
let turn=null;
jacket.addEventListener('pointerdown',e=>{if(e.pointerType!=='mouse'&&room.classList.contains('flat'))turn={id:e.pointerId,x:e.clientX,y:e.clientY,on:false,v:0}});
jacket.addEventListener('pointermove',e=>{const h=turn;if(!h||h.id!==e.pointerId)return;const dx=e.clientX-h.x,dy=e.clientY-h.y;
  if(!h.on){if(Math.hypot(dx,dy)<10)return;if(dx<Math.abs(dy)*1.4){turn=null;return}h.on=true;h.x0=h.lx=e.clientX;h.lt=e.timeStamp;try{jacket.setPointerCapture(h.id)}catch{}h.w=leaf.offsetWidth*(wide()?1.25:.85);unlay()}
  const dt=e.timeStamp-h.lt;if(dt>0){h.v=h.v*.4+(e.clientX-h.lx)/dt*.6;h.lx=e.clientX;h.lt=e.timeStamp}
  fold=clamp(1-(e.clientX-h.x0)/h.w,0,1);lay()});
const turned=e=>{const h=turn;if(!h||h.id!==e.pointerId)return;turn=null;if(!h.on)return;dragged=true;setTimeout(()=>{dragged=false},60);const v=e.timeStamp-h.lt>90?0:h.v;swing(e.type==='pointerup'&&v>-.3&&(fold<.67||v>.25)?0:1)};
jacket.addEventListener('pointerup',turned);jacket.addEventListener('pointercancel',turned);
jacket.addEventListener('click',e=>{if(dragged){e.preventDefault();e.stopPropagation()}},true);
room.addEventListener('click',e=>{
  const b=e.target.closest('button,a');if(!b||b.closest('#driver'))return;
  if(b.id==='pull')pull();else if(b.id==='turn')over(!room.classList.contains('over'));else if(b.id==='play')play();else if(b.dataset.id){toggleKeep(b.dataset.id);b.classList.remove('stamp');void b.offsetWidth;b.classList.add('stamp')}else if(b.dataset.flip)flipTo(aim+ +b.dataset.flip);else if('back' in b.dataset)shut();
  else if(b.dataset.from)cameBy={from:b.dataset.from,why:b.dataset.why,to:b.hash.slice(1)};
});

/* ---------- The rest of the shop ---------- */
$('walls').innerHTML=[...CARDS.values()].map(c=>`<a class="box" href="#section-${c.id}"><span class="up">${c.ids.slice(0,4).map((id,i)=>`<span style="--i:${i};z-index:${9-i};background:${R.get(id).look.obi}">${svg(id,400)}</span>`).join('')}</span><span class="board"><b>${esc(c.name)}</b><small>${esc(c.note)}</small></span></a>`).join('');
// A page for a person, a label or a thing. You only get here from a record, and it sends you on to others.
let insideOf=null;
function drawName(n){
  const r=insideOf&&R.get(insideOf);
  $('v-name').innerHTML=`${r?`<a class="by hand" href="#${r.id}">Back to ${esc(r.title)}</a>`:''}<h1>${esc(n.name)}</h1><p class="lead">${esc(n.what)}</p><div class="who2"><div>${placard(n)}</div>
  <div class="with"><h2>${['The record','Both records'][n.seen.length-1]||'These records'}</h2>${n.seen.map(([w,role])=>{if(typeof w==='string'){const o=R.get(w);return`<a href="#${w}"><span class="mini">${svg(w,300)}</span><span>${esc(role)}<b>${esc(o.title)}, ${esc(o.artist)}</b></span></a>`}
    const b=DATA.back.find(x=>x.title===w.back);return`<a href="${esc(b.url)}" target="_blank" rel="noopener"><span class="mini none">Back room</span><span>${esc(role)}<b>${esc(b.title)}, ${esc(b.artist)}</b><small>Not fully researched. Seen at ${esc(b.where)}.</small></span></a>`}).join('')}</div>
  <div class="srcs"><h2>Where this comes from</h2>${sourced(n)}</div></div>`;
}
$('scraps').innerHTML=DATA.back.map(b=>`<li><b>${esc(b.title)}</b>${b.artist!==b.title?`<br>${esc(b.artist)}`:''}<p>${esc(b.why)}</p>${link(b.url,'Seen at '+b.where)}<small>${day(b.added)}</small></li>`).join('');
{const c=DATA.corner;$('v-noticeboard').innerHTML=`<h1>Noticeboard</h1><p class="lead">Where to go in Austin, who sends me records, and how much of this I’m sure about.</p>
 <h2 class="hand">Around Austin</h2><div class="pins">${c.austin.map(a=>`<section><h3>${esc(a.name)}</h3><p>${esc(a.what)}</p><p>${esc(a.where)}</p><p class="hrs">${esc(a.hours)}</p><small>${esc(a.how)} Checked ${day(c.checked)}.</small>${`<a class="go" href="${esc(a.url)}" target="_blank" rel="noopener">${esc(a.url.replace(/^https:\/\/|\/(home)?$/g,''))}</a>`}</section>`).join('')}</div>
 <h2 class="hand">What’s an obi?</h2><p class="long">${esc(c.obi)}</p>
 <h2 class="hand">Who sends me records</h2><ul class="send" style="margin-top:14px">${c.people.map(p=>`<li>${link(p[1],p[0])}<p>${esc(p[2])}</p></li>`).join('')}</ul>
 <h2 class="hand">What I haven’t got to</h2><p class="long">${esc(c.closed)}</p>
 <h2 class="hand">How sure I am</h2><p class="long">${esc(c.method)}</p>`}
function drawShelf(){
  const k=keptList(),n=shelfWords();
  $('v-shelf').innerHTML=`<h1>Your shelf</h1>`+(k.length?`<div class="rail">${k.map((r,i)=>`<a href="#${r.id}"><span style="${i%2?`background:${r.look.room};color:${r.look.ink}`:`background:${r.look.obi};color:${r.look.obiInk}`};height:${[284,278,286,280][i%4]}px"><b>${esc(r.title)}</b>${esc(r.artist)}</span></a>`).join('')}</div><a class="btn full" href="#at-a-shop">Take these to a shop</a>`
   :`<p class="lead">${shelf.where==='starting'?'':'Nothing here yet. Keep a record and it’ll show up here.'}</p><a class="btn full" href="#">See what’s playing</a>`)+`<p class="note">${esc(n)}</p>`+(shelf.key&&shelf.where!=='device'&&k.length?`<p class="note" style="margin-top:22px">To see the same shelf on your Mac or phone, send yourself this shop’s private link and open it there once. After that they stay in step.</p><button type="button" class="btn" id="share-shelf" style="margin-top:14px">Send my shelf to another device</button><input id="shelf-link" class="link" readonly hidden aria-label="Private shelf link">`:'');
}
$('v-shelf').addEventListener('click',e=>{const b=e.target.closest('#share-shelf');if(b)shareShelf(b)});
let grip='list',openRow='';
const BINS=['Jazz','Brazil','Africa','Ambient and electronic','Folk and rock'];
function drawAtShop(){
  const k=keptList(),mine=grip==='list'&&k.length,rows=mine?k:DATA.records;let h='';
  if(grip==='watch')h=`<h1>Watch for these</h1><h2>Labels</h2><ul class="watch">${DATA.watch.labels.map(w=>`<li><b>${esc(w[0])}</b>${esc(w[1])}</li>`).join('')}</ul><h2>Names</h2><ul class="watch">${DATA.watch.names.map(w=>`<li><b>${esc(w[0])}</b>${esc(w[1])}</li>`).join('')}</ul>`;
  else{h=`<h1>${mine?'The ones you kept':'Everything out front'}</h1>${mine?'':'<p>You haven’t kept any yet, so here’s the lot. The big letter is where to look.</p>'}`;
   const bins=[...new Set([...BINS,...rows.map(r=>r.rack.bin)])];
   for(const b of bins){const rs=rows.filter(r=>r.rack.bin===b).sort((x,y)=>x.rack.under<y.rack.under?-1:x.rack.under>y.rack.under?1:0);if(!rs.length)continue;
    h+=`<h2>${esc(b)}</h2>`+rs.map(r=>{const o=openRow===r.id;return`<div class="rackrow"><button type="button" data-row="${r.id}" aria-expanded="${o}"><span class="mini">${svg(r.id)}</span><span><b>${esc(r.artist)}</b><i>${esc(r.title)}</i><s>${esc(r.rack.spot||r.label+' '+r.cat)}</s></span><span class="P"><span class="L">${esc(r.rack.under)}</span>${esc(r.buy.fair.replace(/ (to|or) /,'–').replace(/–\$/,'–'))}<em>${esc(/^Used/.test(r.buy.status)?'used':/scarce/.test(r.buy.status)?'scarce':'new')}</em></span></button>${o?`<div class="M">${r.native?`<p>On a Japanese copy: <b lang="ja" style="display:inline">${esc(r.native)}</b></p>`:''}${r.rack.also?`<p>Filed under ${esc(r.rack.under)}, ${esc(r.rack.also)}.</p>`:''}<p>${esc(r.buy.look)}</p><p>${esc(r.buy.more)}</p>${r.buy.unsure?`<p>${esc(r.buy.unsure)}</p>`:''}<p style="display:flex;gap:26px;flex-wrap:wrap">${r.hear.apple?link(r.hear.apple,'Hear it'):''}<a href="#${r.id}">Read about it</a></p></div>`:''}</div>`}).join('')}
   h+=`<p style="margin-top:16px;font-size:15px">Prices from ${day(rows.map(r=>r.buy.checked).sort()[0])}.</p>`}
  h+=`<nav class="grip" aria-label="At a shop"><button type="button" data-grip="list" aria-pressed="${grip==='list'}">My list</button><button type="button" data-grip="watch" aria-pressed="${grip==='watch'}">Watch for</button><a href="#shelf">Done</a></nav>`;
  $('v-at-a-shop').innerHTML=h;
}
$('v-at-a-shop').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const y=scrollY;
  if(b.dataset.grip){grip=b.dataset.grip;drawAtShop();scrollTo(0,0);document.querySelector(`[data-grip=${grip}]`).focus({preventScroll:true})}
  else{openRow=openRow===b.dataset.row?'':b.dataset.row;drawAtShop();scrollTo(0,y);document.querySelector(`[data-row=${b.dataset.row}]`).focus({preventScroll:true})}});

const plain=s=>String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[’']/g,'').toLowerCase();
const INDEX=[...DATA.records.map(r=>({t:plain([r.artist,r.title,r.label,r.native||'',...r.names,...(r.players||[]).map(p=>p[0]),r.sound,r.why||''].join(' ')),h:'#'+r.id,a:r.title,b:r.artist})),...DATA.people.map(n=>({t:plain(n.name+' '+n.what),h:'#name-'+n.id,a:n.name,b:n.what})),...DATA.back.map(b=>({t:plain(b.artist+' '+b.title),h:'#back-room',a:b.title,b:b.artist+', in the back room'}))];
const find=()=>{const q=plain($('find-name').value.trim());$('found').innerHTML=q.length<2?'':(INDEX.filter(x=>x.t.includes(q)).slice(0,8).map(x=>`<li><a href="${x.h}"><b>${esc(x.a)}</b><span>${esc(x.b)}</span></a></li>`).join('')||'<li style="padding:12px 0">Not here yet.</li>')};
$('find-name').addEventListener('input',find);
$('find-open').addEventListener('click',()=>{const f=$('find-box');f.hidden=!f.hidden;$('find-open').setAttribute('aria-expanded',!f.hidden);if(!f.hidden){$('find-name').focus({preventScroll:true});$('find-open').scrollIntoView({block:'start',behavior:calm()?'auto':'smooth'})}});

/* ---------- Walking around ---------- */
const VIEWS=['room','sections','shelf','back-room','noticeboard','at-a-shop','name'];
function show(v){view=v;for(const i of VIEWS)$('v-'+i).hidden=i!==v;body.classList.toggle('shopmode',v==='at-a-shop');if(v!=='room'){shut(1);paintRoom(v==='back-room'?{room:'#c2a273',ink:'#241a0c'}:v==='name'&&insideOf?R.get(insideOf).look:WALL)}
  document.querySelectorAll('.tabs a').forEach(a=>a.dataset.v===v||(a.dataset.v==='sections'&&(v==='back-room'||(v==='room'&&ctx.startsWith('section-'))))||0?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'));
  if(v==='room'&&ctx.startsWith('section-'))document.querySelector('.tabs [data-v=room]').removeAttribute('aria-current')}
function whatsOn(){ // something different is on each time you walk in
  const o=DATA.order,last=box.get('last-on');let id=o[0];if(last){do id=o[Math.floor(Math.random()*o.length)];while(id===last&&o.length>1)}box.set('last-on',id);return id}
let playingNow=null;
function route(){
  const h=location.hash.slice(1),back=view==='name'?insideOf:null,reopen=id=>{if(back===id&&ready()){fold=1;opened()}};scrollTo(0,0);
  if(h.startsWith('name-')&&PEOPLE.has(h.slice(5))){if(view==='room'&&list[at]?.id)insideOf=list[at].id;else if(view!=='name')insideOf=null;drawName(PEOPLE.get(h.slice(5)));show('name');return}
  if(R.has(h)){const handed=view==='room'&&cameBy?.to===h;if(cameBy&&cameBy.to!==h)cameBy=null;playingNow=h;ctx='front';show('room');const l=FRONT();openCrate(l,l.findIndex(x=>x.id===h),'front',handed);reopen(h);return}
  if(h.startsWith('section-')&&CARDS.has(h.slice(8))){cameBy=null;ctx=h;show('room');openCrate(sectionList(CARDS.get(h.slice(8))),0,h);return}
  if(h!=='room'&&VIEWS.includes(h)){show(h);if(h==='shelf')drawShelf();if(h==='at-a-shop'){openRow='';grip='list';drawAtShop()}return}
  cameBy=null;const id=playingNow&&view!==''?playingNow:whatsOn();playingNow=id;ctx='front';show('room');const l=FRONT();openCrate(l,l.findIndex(x=>x.id===id),'front');reopen(id);
}
// If the host shows its badge in the corner, the tabs stand above it. Hide the badge and they sit back down.
const badge=()=>{const f=$('nl-badge-frame'),h=f&&f.getBoundingClientRect().height>0&&getComputedStyle(f).visibility!=='hidden'&&innerWidth<1000?'54px':'0px',s=document.documentElement.style;if(s.getPropertyValue('--badge')!==h){s.setProperty('--badge',h);if(view==='room'&&!drag)measure()}};
[60,400,1200].forEach(t=>setTimeout(badge,t));setInterval(badge,2000);
addEventListener('hashchange',route);
document.addEventListener('click',e=>{const a=e.target.closest('a[href="#"]');if(!a)return;e.preventDefault();if(location.hash)location.hash='';else route()});
document.addEventListener('visibilitychange',()=>stage.classList.toggle('playing',!document.hidden&&view==='room'&&!!disc));
route();
