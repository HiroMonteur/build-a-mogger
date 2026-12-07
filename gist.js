'use strict';
// Sauvegarde en ligne dans un Gist GitHub privé (optionnelle).
// Active si GIST_ID et GIST_TOKEN sont définis : utile chez les hébergeurs gratuits qui effacent les fichiers au redémarrage.
const fs = require('fs'), path = require('path');
const ID = process.env.GIST_ID, TOKEN = process.env.GIST_TOKEN;
const on = !!(ID && TOKEN);
const DB = 'db.json', imgKey = n => 'img_' + n + '.b64';

async function api(method, body) {
  const r = await fetch('https://api.github.com/gists/' + ID, {
    method, body: body && JSON.stringify(body),
    headers: { Authorization: 'Bearer ' + TOKEN, Accept: 'application/vnd.github+json', 'User-Agent': 'build-a-mogger', 'Content-Type': 'application/json' },
  });
  if (!r.ok) throw new Error('Gist ' + method + ' ' + r.status + ' ' + (await r.text()).slice(0, 200));
  return r.json();
}
async function text(f) {
  if (!f.truncated) return f.content;
  const r = await fetch(f.raw_url); if (!r.ok) throw new Error('Gist raw ' + r.status); return r.text();
}

// Au démarrage : récupère db.json et les images dans le dossier de données.
async function pull(dataDir) {
  if (!on) return;
  const g = await api('GET'), imgDir = path.join(dataDir, 'img');
  fs.mkdirSync(imgDir, { recursive: true });
  for (const [name, f] of Object.entries(g.files)) {
    if (name === DB) { const t = await text(f); if (t.includes('"moggers"')) fs.writeFileSync(path.join(dataDir, DB), t); } // Gist neuf : on garde les moggers de départ
    else if (/^img_[a-f0-9]{16}\.(jpg|png|webp)\.b64$/.test(name)) fs.writeFileSync(path.join(imgDir, name.slice(4, -4)), Buffer.from(await text(f), 'base64'));
  }
  console.log('  Sauvegarde Gist chargée (' + Object.keys(g.files).length + ' fichiers)');
}

// Envois groupés : au plus un envoi toutes les 15 s pour la base, immédiat pour les images.
let pending = {}, timer = null, last = Promise.resolve();
function queue(files, now) {
  if (!on) return;
  Object.assign(pending, files);
  if (now) return flush();
  if (!timer) timer = setTimeout(flush, 15000);
}
function flush() {
  clearTimeout(timer); timer = null;
  const files = pending; pending = {};
  if (!Object.keys(files).length) return last;
  last = last.then(() => api('PATCH', { files })).catch(e => { console.error('Sauvegarde Gist impossible :', e.message); for (const k in files) if (!(k in pending)) pending[k] = files[k]; if (!timer) timer = setTimeout(flush, 60000); });
  return last;
}
module.exports = {
  on, pull, flush,
  saveDb: json => queue({ [DB]: { content: json } }),
  saveImg: (name, buf) => queue({ [imgKey(name)]: { content: buf.toString('base64') } }, true),
  delImg: name => queue({ [imgKey(name)]: null }, true),
};
