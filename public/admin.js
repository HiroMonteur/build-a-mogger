const app=$('#app'); let D=null, cur=null, tab='moggers', q='', rf='', img=null, src=null, dirty=false;
const api=(a,b)=>post('/api/admin/'+a,b).catch(e=>{ if(e.status===401)setTimeout(boot,600); toast(e.message); throw e; });
const blank=()=>({id:null,name:'',sub:'',rarity:'commun',active:true,img:null,stats:Object.fromEntries(STATS.map(s=>[s[0],50]))});
const avg=m=>(STATS.reduce((a,s)=>a+(+m.stats[s[0]]||0),0)/5).toFixed(1);
async function boot(){
  const s=await (await fetch('/api/admin/status')).json();
  if(s.logged){D=await api('list');cur=blank();return draw();}
  if(s.setup&&!s.local){app.innerHTML='<div class="panel login"><h2>Admin pas encore configuré</h2><p>Ouvre /admin sur le PC qui héberge le jeu (localhost) pour choisir le mot de passe, ou définis la variable ADMIN_PASSWORD sur ton hébergeur.</p></div>';return;}
  app.innerHTML=`<div class="panel login"><form><h2>${s.setup?'Choisis ton mot de passe admin':'Panel admin'}</h2><label>Mot de passe${s.setup?' (8 caractères min.)':''}<input type="password" id="pw" required ${s.setup?'minlength="8" autocomplete="new-password"':'autocomplete="current-password"'}></label><button class="btn green">${s.setup?'Créer':'Se connecter'}</button></form></div>`;
  $('form').onsubmit=async e=>{e.preventDefault();try{await post('/api/admin/'+(s.setup?'setup':'login'),{password:$('#pw').value});boot();}catch(x){toast(x.message)}};
}
function draw(){
  app.innerHTML=`<div class="hd"><h1>Panel admin</h1><div class="row"><button class="btn sm ${tab==='moggers'?'green':'grey'}" data-t="moggers">Moggers</button><button class="btn sm ${tab==='settings'?'green':'grey'}" data-t="settings">Réglages</button><a class="btn sm blue" href="/" style="text-decoration:none">Jeu</a><button class="btn sm red" id="out">Déconnexion</button></div></div><div id="body"></div>`;
  app.querySelectorAll('[data-t]').forEach(b=>b.onclick=()=>{if(!lose())return;tab=b.dataset.t;cur=blank();reset();draw()});
  $('#out').onclick=async()=>{await api('logout');boot()};
  tab==='moggers'?moggers():settings();
}
const reset=()=>{img=null;src=null;dirty=false}, lose=()=>!dirty||confirm('Modifications non enregistrées. Continuer ?');
const opts=v=>Object.entries(RAR).map(([k,r])=>`<option value="${k}" ${k===v?'selected':''}>${r[0]}</option>`).join('');
function moggers(){
  $('#body').innerHTML=`<div class="cols"><section><div class="filt"><input id="q" type="search" placeholder="Rechercher" aria-label="Rechercher" value="${esc(q)}"><select id="rf" aria-label="Rareté"><option value="">Toutes raretés</option>${opts(rf)}</select></div><div class="row" style="margin-bottom:10px"><button class="btn green" id="new">+ Nouveau mogger</button><button class="btn sm blue" id="exp">Exporter</button><label class="btn sm purple" style="display:inline-flex;align-items:center">Importer<input type="file" id="imp" accept=".json,application/json" hidden></label><span id="cnt"></span></div><div class="list" id="list"></div></section><aside class="panel ed" id="ed"></aside></div>`;
  $('#q').oninput=e=>{q=e.target.value;items()}; $('#rf').onchange=e=>{rf=e.target.value;items()}; $('#new').onclick=()=>pick(blank());
  $('#exp').onclick=exportAll; $('#imp').onchange=e=>{const f=e.target.files[0];e.target.value='';if(f&&lose())importFile(f)};
  items();editor();
}
const dataUrl=b=>new Promise((ok,no)=>{const r=new FileReader();r.onload=()=>ok(r.result);r.onerror=no;r.readAsDataURL(b)});
// Exporter : un fichier .json avec tous les moggers et leurs photos, à importer sur un autre site
async function exportAll(){
  const b=$('#exp'); b.disabled=true;
  try{
    const out=[]; for(const m of D.moggers){ let image=null; if(m.img){const r=await fetch(m.img); if(r.ok)image=await dataUrl(await r.blob());} out.push({name:m.name,sub:m.sub,rarity:m.rarity,active:m.active,stats:m.stats,image}); b.textContent=`Export ${out.length}/${D.moggers.length}`; }
    const a=document.createElement('a'); a.href=URL.createObjectURL(new Blob([JSON.stringify({app:'build-a-mogger',version:1,moggers:out})],{type:'application/json'})); a.download='moggers-build-a-mogger.json'; a.click(); setTimeout(()=>URL.revokeObjectURL(a.href),5000);
    toast(out.length+' moggers exportés');
  }catch(e){toast('Export impossible : '+e.message)} finally{b.disabled=false;b.textContent='Exporter'}
}
async function importFile(f){
  let l; try{ l=JSON.parse(await f.text()).moggers; if(!Array.isArray(l)||!l.length)throw 0; }catch{ return toast("Ce fichier n'est pas un export de moggers"); }
  const replace=confirm(`${l.length} moggers dans le fichier.\n\nOK = REMPLACER tous les moggers actuels par ceux du fichier\nAnnuler = les AJOUTER (ceux qui ont déjà le même nom sont ignorés)`);
  const old=D.moggers.map(m=>m.id), names=new Set(D.moggers.map(m=>m.name.toLowerCase())); let ok=0,skip=0,fail=0;
  for(const m of [...l].reverse()){ // les nouveaux passent en tête de liste : on part de la fin pour garder l'ordre
    if(!replace&&names.has(String(m.name).toLowerCase())){skip++;continue}
    toast(`Import ${ok+skip+fail+1}/${l.length}…`);
    try{ await api('save',{id:null,name:m.name,sub:m.sub,rarity:m.rarity,active:m.active!==false,stats:m.stats,image:m.image||null}); ok++; }catch{fail++}
  }
  if(replace&&ok) for(const id of old){ try{await api('delete',{id})}catch{} }
  D=await api('list'); cur=blank(); moggers();
  toast(`${ok} importés${skip?`, ${skip} déjà présents`:''}${fail?`, ${fail} en erreur`:''}${replace&&ok?', anciens supprimés':''}`);
}
function items(){
  const l=D.moggers.filter(m=>(!rf||m.rarity===rf)&&m.name.toLowerCase().includes(q.toLowerCase()));
  $('#cnt').textContent=`${D.moggers.length} moggers, ${D.moggers.filter(m=>m.active).length} actifs`;
  $('#list').innerHTML=l.map(m=>`<button class="it ${m.active?'':'off'} ${cur.id===m.id?'sel':''}" data-id="${m.id}" style="--c:${RAR[m.rarity][1]}">${pic(m)}<span class="t">${esc(m.name)}<small>${RAR[m.rarity][0]} · moy. ${avg(m)}${m.active?'':' · désactivé'}</small></span><span class="m">${STATS.map(s=>s[2]+m.stats[s[0]]).join(' ')}</span></button>`).join('')||'<p>Aucun mogger trouvé.</p>';
  $('#list').onclick=e=>{const b=e.target.closest('.it');if(b)pick(D.moggers.find(m=>m.id===b.dataset.id))};
}
function pick(m){ if(!lose())return; reset(); cur=structuredClone(m); items(); editor(); if(innerWidth<=820)$('#ed').scrollIntoView({behavior:'smooth'}); else $('#ed').scrollTop=0; }
function editor(){
  $('#ed').innerHTML=`<form><h2>${cur.id?'Modifier':'Nouveau mogger'}</h2><div class="prev"><div class="card" id="pc"></div><div><b id="pa" style="font-size:26px"></b><br><span id="pr"></span></div></div>
  <label>Photo<input type="file" id="file" accept="image/*"></label><label id="cropL" hidden>Cadrage<input type="range" id="crop" min="0" max="100" value="30"></label>${cur.img?'<button type="button" class="btn grey sm" id="noimg">Retirer la photo</button>':''}
  <label>Nom<input id="name" maxlength="30" required value="${esc(cur.name)}"></label><label>Sous-titre<input id="sub" maxlength="30" value="${esc(cur.sub)}" placeholder="Streamer, Modèle…"></label><label>Rareté<select id="rar">${opts(cur.rarity)}</select></label>
  ${STATS.map(s=>`<div class="sl" style="--c:${s[4]}"><span>${s[2]} ${s[1]}</span><input type="range" min="0" max="100" data-k="${s[0]}" value="${cur.stats[s[0]]}" aria-label="${s[1]}"><input type="number" min="0" max="100" required data-k="${s[0]}" value="${cur.stats[s[0]]}" aria-label="${s[1]} valeur"></div>`).join('')}
  <button type="button" class="btn purple sm" id="rand">🎲 Stats au hasard</button><label class="chk"><input type="checkbox" id="act" ${cur.active?'checked':''}> Actif dans le jeu</label>
  <div class="row"><button class="btn green" style="flex:1">Enregistrer</button>${cur.id?'<button type="button" class="btn red" id="del">Supprimer</button>':''}</div></form>`;
  const f=$('#ed form');
  f.oninput=e=>{ dirty=true; const k=e.target.dataset.k; if(k){cur.stats[k]=e.target.value;f.querySelectorAll(`[data-k="${k}"]`).forEach(x=>{if(x!==e.target)x.value=e.target.value})} if(e.target.id==='crop')crop(); prev(); };
  $('#file').onchange=e=>{const x=e.target.files[0];if(!x)return;const i=new Image(),u=URL.createObjectURL(x);i.onload=()=>{URL.revokeObjectURL(u);src=i;dirty=true;$('#cropL').hidden=i.width===i.height;crop();prev()};i.onerror=()=>toast('Image illisible');i.src=u};
  if($('#noimg'))$('#noimg').onclick=()=>{cur.img=null;cur.removeImage=true;img=src=null;$('#file').value='';$('#cropL').hidden=true;dirty=true;prev()};
  $('#rand').onclick=()=>{const base={commun:40,pascommun:55,rare:68,epique:78,legendaire:86,mythique:92}[$('#rar').value];for(const s of STATS){cur.stats[s[0]]=Math.max(0,Math.min(100,Math.round(base+(Math.random()-.5)*36)));f.querySelectorAll(`[data-k="${s[0]}"]`).forEach(x=>x.value=cur.stats[s[0]])}dirty=true;prev()};
  if($('#del'))$('#del').onclick=async()=>{if(!confirm(`Supprimer ${cur.name} définitivement ?`))return;await api('delete',{id:cur.id});reset();D=await api('list');cur=blank();moggers();toast('Supprimé')};
  f.onsubmit=async e=>{e.preventDefault();const n={id:cur.id,name:$('#name').value,sub:$('#sub').value,rarity:$('#rar').value,active:$('#act').checked,stats:cur.stats,image:img,removeImage:cur.removeImage};const r=await api('save',n);reset();D=await api('list');cur=structuredClone(r.mogger);moggers();toast('Enregistré !')};
  prev();
}
function crop(){ if(!src)return; const c=document.createElement('canvas'),z=Math.min(src.width,src.height),t=$('#crop').value/100;c.width=c.height=Math.min(512,z);c.getContext('2d').drawImage(src,(src.width-z)*(src.width>src.height?t:0),(src.height-z)*(src.height>src.width?t:0),z,z,0,0,c.width,c.height);img=c.toDataURL('image/jpeg',.86); }
function prev(){ const r=$('#rar').value,m={id:cur.id||'new',name:$('#name').value||'?',img:img||cur.img};$('#pc').style.setProperty('--c',RAR[r][1]);$('#pc').innerHTML=pic(m)+`<div class="nm">${esc(m.name)}<small>${esc($('#sub').value)}</small></div>`;$('#pa').textContent='Moy. '+avg(cur);$('#pr').textContent=RAR[r][0];$('#pr').style.color=RAR[r][1]; }
function settings(){
  const s=D.settings, f=(id,l,v)=>`<label>${l}<input type="number" min="0" required id="${id}" value="${v}"></label>`, P={reveal:'Révéler tout',best:'Voir le meilleur',reroll:'Relancer',swap:'Échanger',shuffle:'Mélanger',steal:'Voler'}, tot=Object.values(s.weights).reduce((a,b)=>a+b,0)||1;
  $('#body').innerHTML=`<form class="panel"><h2>Partie</h2><div class="set">${f('timer','Temps par manche (s)',s.timer)+f('aiDelay',"Délai avant l'IA (s)",s.aiDelay)+f('reward','Gain par victoire ($)',s.reward)+f('startMoney','Argent de départ ($)',s.startMoney)}</div><h2>Prix des pouvoirs ($)</h2><div class="set">${Object.keys(P).map(k=>f('p_'+k,P[k],s.prices[k])).join('')}</div><h2>Chances de tirage</h2><div class="set">${Object.keys(RAR).map(k=>f('w_'+k,`${RAR[k][0]} (${(s.weights[k]/tot*100).toFixed(1)} %)`,s.weights[k])).join('')}</div><button class="btn green">Enregistrer les réglages</button></form>`;
  $('#body form').oninput=()=>dirty=true;
  $('#body form').onsubmit=async e=>{e.preventDefault();const v=i=>+$('#'+i).value,m=(p,o)=>Object.fromEntries(Object.keys(o).map(k=>[k,v(p+k)]));const r=await api('settings',{timer:v('timer'),aiDelay:v('aiDelay'),reward:v('reward'),startMoney:v('startMoney'),prices:m('p_',P),weights:m('w_',RAR)});D.settings=r.settings;reset();settings();toast('Réglages enregistrés !')};
}
boot();
