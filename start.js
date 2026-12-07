'use strict';
// Point d'entrée : charge la sauvegarde Gist (si configurée) puis lance le serveur.
const path = require('path');
const DATA = process.env.DATA_DIR || path.join(__dirname, 'data');
require('./gist.js').pull(DATA)
  .then(() => require('./server.js'))
  .catch(e => { console.error('Impossible de charger la sauvegarde Gist :', e.message); process.exit(1); });
