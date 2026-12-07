const STATS = [['yeux','Zone des yeux','👁️','ŒIL','#4aa8e8'],['machoire','Mâchoire','🗿','MÂCH','#f08c35'],['muscles','Muscles','💪','MUSC','#e8385c'],['hauteur','Hauteur','📏','HAUT','#3fbf5f'],['aura','Aura','✨','AURA','#a855f7']];
const RAR = {commun:['Commun','#d3dae6'],pascommun:['Pas commun','#4be36a'],rare:['Rare','#3fa9ff'],epique:['Épique','#b266ff'],legendaire:['Légendaire','#ffc935'],mythique:['Mythique','#ff3d7f']};
const $ = s => document.querySelector(s);
const esc = s => String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const hashOf = s => { let h=7; for(const c of s) h=(h*31+c.codePointAt(0))>>>0; return h; };
const faceCache = {};
// portrait dessiné quand le mogger n'a pas de photo
function face(m){
  const key=m.id+m.name; if(faceCache[key]) return faceCache[key];
  const h=hashOf(key), hue=h%360, skin=['#f1c9a5','#d9a47a','#b97a50','#8a5535','#f6d7bd'][h%5], hair=['#1b1420','#4b2a16','#c99a3d','#8c1d2c','#e4e6f2','#26365e'][(h>>>4)%6], hs=(h>>>7)%4, sh=(h>>>9)%3;
  const hairs=['M30 48Q28 16 50 16Q72 16 70 48L66 36Q50 26 34 36Z','M28 58Q22 12 52 13Q80 14 72 58L66 34Q48 38 34 32Z','M31 40L34 18L42 24L48 11L55 22L64 13L70 40L60 31L50 35L40 30Z','M32 40Q32 20 50 20Q68 20 68 40Q50 28 32 40Z'];
  const eyes=sh===0?'<path d="M34 46H48V52Q41 57 35 52ZM52 46H66L65 52Q59 57 52 52Z" fill="#0b0b12"/><path d="M47 47H53" stroke="#0b0b12" stroke-width="2"/>':'<path d="M36 50L47 49L45 52H38ZM64 50L53 49L55 52H62Z" fill="#101018"/><path d="M35 45L47 46M65 45L53 46" stroke="'+hair+'" stroke-width="2.6"/>';
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="200" height="200"><defs><linearGradient id="g" x2="1" y2="1"><stop stop-color="hsl(${hue},75%,55%)"/><stop offset="1" stop-color="hsl(${(hue+60)%360},70%,22%)"/></linearGradient></defs><rect width="100" height="100" fill="url(#g)"/><path d="M0 100L100 20V100Z" fill="#fff" opacity=".08"/><path d="M12 100Q16 80 40 77H60Q84 80 88 100Z" fill="hsl(${(hue+200)%360},35%,18%)"/><path d="M41 66H59V82Q50 88 41 82Z" fill="${skin}"/><path d="M41 74Q50 82 59 74V70H41Z" fill="#000" opacity=".2"/><path d="M32 36Q50 22 68 36L67 58L61 72L55 77H45L39 72L33 58Z" fill="${skin}"/><path d="M67 58L61 72L55 77H50L52 40Z" fill="#000" opacity=".1"/><path d="${hairs[hs]}" fill="${hair}"/>${eyes}<path d="M50 52L48 60H52" stroke="#000" stroke-opacity=".35" fill="none"/><path d="M44 67H57" stroke="#5a2a24" stroke-width="2"/></svg>`;
  return faceCache[key]='data:image/svg+xml,'+encodeURIComponent(svg);
}
const pic = m => `<img src="${esc(m.img||face(m))}" alt="" draggable="false">`;
async function post(u,b={}){ const r=await fetch(u,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b)}); const j=await r.json().catch(()=>({})); if(!r.ok) throw Object.assign(new Error(j.error||'Erreur réseau'),{status:r.status}); return j; }
let toastT; function toast(t){ const e=$('#toast'); const d=document.querySelector('dialog[open]'); (d||document.body).append(e); e.textContent=t; e.classList.add('on'); clearTimeout(toastT); toastT=setTimeout(()=>e.classList.remove('on'),2600); }
