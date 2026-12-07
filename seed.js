// Moggers de départ (personnages de fiction). Tout se modifie dans /admin.
// nom | sous-titre | rareté | yeux machoire muscles hauteur aura
module.exports = `Normie du métro|PNJ|commun|41 38 35 52 22
Kevin Lunettes|Créateur|commun|35 44 40 61 48
Barbe Naissante|Stagiaire|commun|52 58 41 49 33
Le Voisin|PNJ|commun|46 40 55 66 30
Grand Maigre|Basketteur raté|commun|38 47 22 91 35
Mewing Débutant|Apprenti|commun|44 63 37 50 41
Mec de la Salle|Fitness|commun|40 51 74 55 43
Shaggy|Scooby-Doo|commun|42 45 30 78 68
Peter Griffin|Les Griffin|commun|25 18 34 60 72
Homer Simpson|Springfield|commun|22 15 38 58 75
Luigi|Nintendo|pascommun|55 48 42 80 64
Mario|Nintendo|pascommun|60 45 56 24 82
Sanji|One Piece|pascommun|70 66 68 72 71
Jotaro|JoJo|pascommun|78 80 83 94 88
Squidward beau|Bikini Bottom|pascommun|85 92 60 70 66
Trunks|Dragon Ball|pascommun|75 70 78 56 74
Jason|GTA 6|rare|72 78 80 77 70
Geralt|The Witcher|rare|84 81 82 75 86
Zoro|One Piece|rare|76 79 92 70 90
Dante|Devil May Cry|rare|86 80 76 82 91
Thomas S.|Peaky Blinders|rare|93 82 48 54 92
Leon Kennedy|Resident Evil|rare|88 84 75 70 83
Eren|L'Attaque des Titans|rare|90 72 80 73 88
Levi|L'Attaque des Titans|epique|91 80 85 15 97
Patrick Bateman|American Psycho|epique|84 92 82 74 95
Sephiroth|Final Fantasy|epique|95 84 80 93 96
Toji|Jujutsu Kaisen|epique|87 93 98 82 94
Superman|DC|epique|88 95 97 88 84
Guts|Berserk|epique|80 94 99 95 93
Gojo|Jujutsu Kaisen|legendaire|100 86 84 92 99
Griffith|Berserk|legendaire|97 88 79 78 96
Sung Jin-Woo|Solo Leveling|legendaire|96 94 91 79 99
GigaChad|La légende|mythique|92 100 100 94 100
Moai|Île de Pâques|mythique|90 99 88 100 100`.split('\n').map((l, i) => {
  const [name, sub, rarity, s] = l.split('|'), n = s.split(' ').map(Number);
  return { id: 'seed' + i, name, sub, rarity, img: null, active: true, stats: { yeux: n[0], machoire: n[1], muscles: n[2], hauteur: n[3], aura: n[4] } };
});
