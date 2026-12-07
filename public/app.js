let S=null, at=0, CAT=[], catV=0, avatars=[], flip=false, last={}, muted=localStorage.muted==='1', invited=new URLSearchParams(location.search).get('room');
const app=$('#app'), now=()=>Date.now(), money=n=>'$'+Number(n).toLocaleString('fr-FR');
/* son */
let ac; addEventListener('pointerdown',()=>{try{ac??=new AudioContext();ac.resume()}catch{}});
function beep(f,d=.12,type='square',v=.04){ if(muted||!ac)return; const o=ac.createOscillator(),g=ac.createGain(); o.type=type;o.frequency.value=f;g.gain.setValueAtTime(v,ac.currentTime);g.gain.exponentialRampToValueAtTime(.0001,ac.currentTime+d);o.connect(g).connect(ac.destination);o.start();o.stop(ac.currentTime+d); }
const jingle=a=>a.forEach((f,i)=>setTimeout(()=>beep(f,.2),i*110));
/* confettis */
const cv=$('#fx'),cx=cv.getContext('2d'); let bits=[];
function confetti(n=130){ if(matchMedia('(prefers-reduced-motion:reduce)').matches)return; cv.width=innerWidth;cv.height=innerHeight; const run=bits.length; for(let i=0;i<n;i++)bits.push({x:Math.random()*cv.width,y:-Math.random()*cv.height*.5,vx:Math.random()*4-2,vy:2+Math.random()*4,r:Math.random()*6,c:['#ffe14d','#4aa8e8','#3fbf5f','#e8385c','#a855f7','#fff'][i%6]}); if(!run)fall(); }
function fall(){ cx.clearRect(0,0,cv.width,cv.height); bits=bits.filter(b=>b.y<cv.height); for(const b of bits){b.x+=b.vx;b.y+=b.vy;b.r+=.1;cx.save();cx.translate(b.x,b.y);cx.rotate(b.r);cx.fillStyle=b.c;cx.fillRect(-5,-3,10,6);cx.restore();} if(bits.length)requestAnimationFrame(fall); }
function banner(t,c='#fff'){ const b=$('#banner'); b.textContent=t;b.style.color=c;b.classList.remove('on');void b.offsetWidth;b.classList.add('on'); }
const act=(a,b)=>post('/api/act/'+a,b).catch(e=>toast(e.message));
const rolls=s=>s.rollLeft-(now()-at)>0;

/* ---------- rendu ---------- */
function slot(k,s,o={}){
  const [,lb,ic]=STATS.find(x=>x[0]===k), m=s.slots[k], c=m?RAR[m.rarity][1]:'#ffffffaa';
  const pickable=o.mine&&o.can&&!m, just=o.just&&s.lastSlot===k, sub=just?'VERROUILLÉ !':m?esc(m.name):o.mine?'Choisir':'—';
  const val=o.vals&&!m?`<span class="sv">${o.vals[k]}</span>`:'';
  const score=o.score&&m?`<span class="sv">${m.val}</span>`:'';
  const steal=o.steal&&m&&m.round<o.steal.round?`<button class="steal" data-act="steal" data-slot="${k}" ${o.steal.ok?'':'disabled'} aria-label="Voler ${esc(m.name)}">VOLER</button>`:'';
  const tag=pickable?'button':'div';
  return `<${tag} class="slot ${o.best===k?'best':''} ${just?'just':''} ${o.cls||''}" style="--c:${c};--d:${o.d||0}px" ${pickable?`data-act="lock" data-slot="${k}"`:''}><span class="lb"><b><span class="ic">${ic} </span>${lb}</b><small>${sub}</small></span>${val}${score}${steal}<span class="bx">${m?pic(m):pickable?'+':''}</span></${tag}>`;
}
function bigCard(s,fresh){
  const m=s.card, roll=rolls(s);
  return `<div class="pl"><b>${s.avatar}</b>${esc(s.name)}</div><div class="card ${roll?'rolling':fresh?'pop':''}" style="--c:${roll?'#fff':RAR[m.rarity][1]}">${roll?pic(CAT[0]||m):pic(m)}<div class="nm">${roll?'…':esc(m.name)+`<small>${esc(m.sub)}</small>`}</div></div><div class="rar" style="--c:${RAR[m.rarity][1]}">${roll?'':RAR[m.rarity][0]}</div>`;
}
function lobby(){
  const m=S.me;
  app.innerHTML=`<div class="top"><button class="who" data-act="profile"><span>${m.avatar}</span><span class="o">${esc(m.name)}<br><small>${m.wins} V · ${m.losses} D</small></span></button><span class="money">${money(m.money)}</span></div>
  <div class="title"><h1>Build a Mogger</h1><p>Assieds-toi à une table pour jouer ! · ${S.online} en ligne</p></div>
  <div class="row acts"><button class="btn green" data-act="quick">▶ Partie rapide</button><button class="btn purple" data-act="create">Room privée</button><button class="btn cyan" data-act="joinDlg">Entrer un code</button><button class="btn yellow" data-act="index">Index ${m.seen.filter(i=>CAT.some(c=>c.id===i)).length}/${CAT.length}</button><button class="btn blue" data-act="top">Classement</button><button class="btn grey" data-act="mute" aria-label="${muted?'Activer':'Couper'} le son">${muted?'🔇':'🔊'}</button></div>
  <div class="tables">${S.rooms.map(r=>`<div class="tb"><h3>${esc(r.name)}</h3><div class="st"><span>${r.phase==='wait'?r.n+'/2':r.phase==='build'?`Manche ${r.round}/5`:'En jeu'}</span><span class="money" style="font-size:20px">${money(S.reward)}</span></div><div class="seats">${[0,1].map(i=>r.players[i]?`<div><b>${r.players[i].avatar}</b>${esc(r.players[i].name)}</div>`:'<div><b>🪑</b>Libre</div>').join('<span class="o">VS</span>')}</div><button class="btn ${r.n?'yellow':'green'}" data-act="sit" data-id="${r.id}" ${r.phase!=='wait'?'disabled':''}>${r.phase!=='wait'?'Occupée':r.n?'Défier':"S'asseoir"}</button></div>`).join('')}</div>`;
}
const hud=()=>`<div class="hud"><button class="btn red sm" data-act="leave">Quitter</button><span class="money">${money(S.me.money)}</span></div>`;
function wait(r){
  app.innerHTML=hud()+`<div class="wait panel"><h2>${esc(r.name)}</h2>${r.code?`<p>Donne ce code à ton pote</p><div class="code o">${r.code}</div>`:`<p>En attente d'un adversaire… 1/2</p><p>L'IA rejoint dans <b data-clock></b> s</p>`}<button class="btn yellow" data-act="invite">Inviter un ami</button><button class="btn green" data-act="ai">Se battre avec l'IA</button></div>`;
}
function build(r){
  const me=r.me,o=r.opp,rolling=rolls(me),can=!me.locked&&!rolling,p=S.prices,n=STATS.filter(x=>me.slots[x[0]]).length,M=S.me.money;
  const same=last.phase==='build'&&last.cardId===me.card.id, fresh=!same||last.rolling;
  const pb=(a,c,t,off)=>`<button class="btn ${c}" data-act="${a}" ${!can||off||M<p[a]?'disabled':''}>${t}<small>${money(p[a])}</small></button>`;
  app.innerHTML=hud()+`<div class="head"><small>MODE PAR DÉFAUT</small><h2>Construis ton Mogger</h2><div class="clock" data-clock></div></div>
  <div class="arena"><div class="ms slots">${STATS.map(x=>slot(x[0],me,{mine:1,can,just:1,best:me.best,vals:me.cardStats})).join('')}</div><div class="mc">${bigCard(me,fresh)}</div><div class="vs">VS</div><div class="oc">${bigCard(o)}</div><div class="os slots">${STATS.map(x=>slot(x[0],o,{just:1,steal:{round:r.round,ok:can&&!r.usedSteal&&M>=p.steal}})).join('')}</div></div>
  <div class="msg">${me.locked?"En attente de l'adversaire…":rolling?'Tirage en cours…':'Tu as obtenu '+esc(me.card.name)}<small>Manche ${r.round}/5${r.note?' · '+esc(r.note):''}</small></div>
  <div class="pow">${pb('reveal','purple','Révéler tout',me.cardStats)}${pb('best','yellow','Voir le meilleur',me.best)}${pb('reroll','green','🎲 Relancer')}${pb('swap','cyan','Échanger',o.locked||r.usedSwap||rolls(o))}${pb('shuffle','blue','Mélanger',n<2)}</div>`;
  if(last.rolling&&!rolling){ const R=me.card.rarity; if(R==='mythique'){banner('MYTHIQUE !!!','#ff3d7f');confetti();jingle([523,659,784,1046]);} else if(R==='legendaire'){banner('LÉGENDAIRE !','#ffc935');confetti(70);jingle([523,659,784]);} else beep(660); }
  if(last.round!==r.round||last.match!==r.match) banner(r.round===5?'Dernier tour !':'Manche '+r.round,r.round===5?'#ff9d9d':'#bfe3ff');
  last={phase:'build',round:r.round,match:r.match,cardId:me.card.id,rolling,oroll:rolls(o)};
}
const sum=(s,n=5)=>STATS.slice(0,n).reduce((a,x)=>a+(s.slots[x[0]]?.val||0),0)/5;
/* étapes : 0-2 = 3,2,1 · 3 = FIGHT · 4-8 = stats · 9 = K.O. */
const stepAt=e=>e<2400?Math.floor(e/800):e<3200?3:e<11200?4+Math.floor((e-3200)/1600):9;
function showdown(r){
  const st=stepAt(r.elapsed+now()-at), done=Math.max(0,Math.min(5,st-3)); if(last.phase==='showdown'&&last.st===st)return;
  const lead=[sum(r.me,done),sum(r.opp,done)], w=[0,0];
  for(let i=0;i<done;i++){const a=r.me.slots[STATS[i][0]].val,b=r.opp.slots[STATS[i][0]].val; if(a>b)w[0]++; else if(b>a)w[1]++;}
  const side=(s,o,i)=>`<div class="fighter ${i?'fr':'fl'} ${st===9&&!r.result.draw&&r.result.win===!!i?'ko':''}"><div class="face">${s.avatar}</div><h3>${esc(s.name)}</h3><div class="slots">${STATS.map((x,j)=>{const a=s.slots[x[0]].val,b=o.slots[x[0]].val; return slot(x[0],s,{score:j<done,cls:(j<done&&a<b?'lost ':'')+(j===done-1&&st<9?'hit':''),d:i?-30:30});}).join('')}</div><div class="score ${lead[i]>lead[1-i]?'lead':''}">Score moyen<b>${lead[i].toFixed(1)}</b></div></div>`;
  app.innerHTML=`<div class="head"><h2>Confrontation</h2><div class="clock" style="color:#fff0b8">${st<3?3-st:st===3?'FIGHT!':'&nbsp;'}</div></div><div class="fight">${side(r.me,r.opp,0)}${side(r.opp,r.me,1)}</div><div class="tally">${done?`VOUS ${w[0]} – ${w[1]} ADV`:''}</div>`;
  if(st<3)beep(440);else if(st===3)beep(880,.4);else if(st<9)beep(180,.2,'sawtooth',.08);else {banner(r.result.draw?'ÉGALITÉ':'K.O.!','#fff0b8');jingle([300,200]);}
  last={phase:'showdown',st,match:r.match};
}
const tier=v=>v<40?'SUB-5':v<55?'LTN':v<65?'MTN':v<78?'HTN':v<86?'CHADLITE':v<93?'CHAD':'GIGACHAD';
function result(r){
  const x=r.result, first=last.phase!=='result', mineWin=x.win||x.draw, showMe=mineWin!==flip, s=showMe?r.me:r.opp, v=sum(s), lbl=x.draw?'ÉGALITÉ':x.win?'VICTOIRE !':'DÉFAITE';
  if(first){ banner(lbl,x.win?'#ffe14d':x.draw?'#fff':'#ff6b6b'); if(x.win){confetti(200);jingle([523,659,784,1046]);} else jingle([330,262,196]); }
  app.innerHTML=`<div class="head"><div class="gain">${x.gain?'💵 +'+money(x.gain):''}</div><h2>${lbl}</h2><p class="o">${x.forfeit?"L'adversaire a quitté la partie":x.draw?'Match nul':'Gagnant : '+esc((x.win?r.me:r.opp).name)}</p></div>
  <div class="res"><div class="slots">${STATS.map(k=>slot(k[0],s,{score:1})).join('')}</div><div class="mid"><div class="face" style="${showMe?'':'background:#b51224'}">${showMe===mineWin&&!x.draw?'<span class="crown">👑</span>':''}${s.avatar}${x.forfeit?'':`<span class="tier">${tier(v)}</span>`}</div><div class="score">${esc(s.name)} · Score moyen<b>${v.toFixed(1)}</b></div><div class="foot"><button class="btn yellow sm" data-act="flip">Retourner</button></div></div>
  <div class="panel bars">${STATS.map(k=>{const n=s.slots[k[0]]?.val||0;return `<div class="bar ${n>=95?'elite':''}" style="--v:${n};--c:${k[4]}"><div class="tr"><div class="fill"></div><b>${n}</b></div>${k[2]}<br>${k[3]}</div>`}).join('')}</div></div>
  <div class="foot"><button class="btn green" data-act="rematch" ${r.me.rematch?'disabled':''}>Match retour ${[r.me,r.opp].filter(z=>z.rematch).length}/2 · <span data-clock></span>s</button><button class="btn red" data-act="leave">Quitter</button></div>`;
  last={phase:'result',match:r.match};
}
function render(){
  if(!S)return; const r=S.room;
  if(!r){ last={}; flip=false; return lobby(); }
  if(r.phase!=='result')flip=false;
  if(r.phase==='wait'){last={};wait(r);}
  else if(r.phase==='intro'){ if(last.phase!=='intro'){app.innerHTML=hud()+`<div class="intro"><div class="a">${esc(r.me.name)}</div><div class="b">VS</div><div class="c">${esc(r.opp.name)}</div><small>MODE PAR DÉFAUT</small></div>`;jingle([392,523,659]);} last={phase:'intro'}; }
  else if(r.phase==='build')build(r); else if(r.phase==='showdown')showdown(r); else result(r);
  tick();
}
function tick(){
  const r=S?.room; if(!r)return; const left=Math.max(0,r.left-(now()-at));
  const t=r.phase==='build'?(r.me.locked&&r.opp.locked?'✓':Math.min(r.timer,Math.ceil(left/1000))):Math.ceil(left/1000);
  document.querySelectorAll('[data-clock]').forEach(e=>{e.textContent=t;e.classList.toggle('low',r.phase==='build'&&t<=5);});
  if(r.phase==='showdown')showdown(r);
  if(r.phase==='build'&&(last.rolling&&!rolls(r.me)||last.oroll&&!rolls(r.opp)))build(r);
}
setInterval(tick,120);
setInterval(()=>{ let any=false; document.querySelectorAll('.card.rolling').forEach(c=>{const m=CAT[Math.floor(Math.random()*CAT.length)];if(!m)return;any=true;c.querySelector('img').src=m.img||face(m);c.querySelector('.nm').textContent=m.name;}); if(any)beep(300+Math.random()*200,.04,'square',.015); },110);

/* ---------- actions ---------- */
function list(t,h){$('#lTitle').textContent=t;$('#lBody').innerHTML=h;$('#dlgList').showModal();}
const UI={
  close(e){e.closest('dialog').close()}, flip(){flip=!flip;render()}, mute(){muted=!muted;localStorage.muted=muted?1:0;render()}, joinDlg(){$('#dlgJoin').showModal()}, profile,
  quick(){const r=S.rooms.find(r=>r.phase==='wait'&&r.n===1)||S.rooms.find(r=>r.phase==='wait'); r?act('sit',{id:r.id}):toast('Toutes les tables sont prises, crée une room')},
  sit(e){act('sit',{id:e.dataset.id})}, lock(e){beep(520);act('lock',{slot:e.dataset.slot})}, steal(e){act('steal',{slot:e.dataset.slot})},
  leave(){ if(S.room&&!['wait','result'].includes(S.room.phase)&&!confirm('Quitter maintenant = défaite. Quitter ?'))return; act('leave'); },
  async invite(){const url=location.origin+'/?room='+S.room.id; try{ if(navigator.share)await navigator.share({title:'Build a Mogger',url}); else {await navigator.clipboard.writeText(url);toast('Lien copié !');} }catch(e){ if(e.name!=='AbortError')prompt('Copie ce lien :',url); }},
  async index(){const l=await (await fetch('/api/index')).json(), o=Object.keys(RAR); l.sort((a,b)=>o.indexOf(b.rarity)-o.indexOf(a.rarity)); list('Index',`<div class="idx">${l.map(m=>`<div><div class="card" style="--c:${RAR[m.rarity][1]}">${m.hidden?'<div class="q">?</div>':pic(m)+`<div class="nm">${esc(m.name)}</div>`}</div><div class="rar" style="--c:${RAR[m.rarity][1]};font-size:13px">${RAR[m.rarity][0]}</div>${m.hidden?'':`<div class="mini">${STATS.map(s=>`<span>${s[2]}<br>${m.stats[s[0]]}</span>`).join('')}</div>`}</div>`).join('')}</div>`)},
  async top(){const l=await (await fetch('/api/top')).json(); list('Classement',l.map((p,i)=>`<div class="lrow"><span>#${i+1}</span><span>${p.avatar} ${esc(p.name)}</span><span>${p.wins} V · ${p.losses} D</span></div>`).join('')||'<p>Personne n\'a encore gagné. À toi de jouer !</p>')},
};
for(const a of ['create','ai','rematch','reveal','best','reroll','swap','shuffle'])UI[a]=()=>act(a);
addEventListener('click',e=>{const b=e.target.closest('[data-act]'); if(b&&!b.disabled)UI[b.dataset.act](b);});
let av; function profile(){ $('#pName').value=S.me.name; av=S.me.avatar; drawAv(); $('#dlgProfile').showModal(); }
function drawAv(){ $('#pAv').innerHTML=avatars.map(a=>`<button type="button" class="${a===av?'on':''}" aria-pressed="${a===av}">${a}</button>`).join(''); }
$('#pAv').onclick=e=>{const b=e.target.closest('button'); if(b){av=b.textContent;drawAv();}};
$('#dlgProfile form').onsubmit=async e=>{e.preventDefault();try{await post('/api/act/profile',{name:$('#pName').value,avatar:av});$('#dlgProfile').close();goInvite();}catch(x){toast(x.message)}};
$('#dlgJoin form').onsubmit=async e=>{e.preventDefault();try{await post('/api/act/sit',{id:$('#jCode').value});$('#dlgJoin').close();}catch(x){toast(x.message)}};
function goInvite(){ if(invited&&S&&!S.room){act('sit',{id:invited});history.replaceState(null,'','/');} invited=null; }
async function boot(){
  const h=await post('/api/hello'); avatars=h.avatars; let first=true;
  const es=new EventSource('/api/stream');
  es.onmessage=async e=>{ const n=JSON.parse(e.data), t=now();
    if(catV!==n.catalog){const c=await (await fetch('/api/moggers')).json();CAT=c;catV=n.catalog;}
    if(t<at)return; S=n; at=t;
    if(S.room)document.querySelectorAll('#dlgList[open],#dlgJoin[open]').forEach(d=>d.close());
    render(); if(first){first=false; if(!h.named)profile(); else goInvite();} };
  es.onerror=()=>{ toast('Connexion perdue, reconnexion…'); if(es.readyState===2)setTimeout(()=>location.reload(),3000); };
}
boot().catch(e=>{app.innerHTML='<p class="center">Serveur injoignable : '+esc(e.message)+'</p>'});
