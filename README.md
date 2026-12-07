# Build a Mogger

Jeu multijoueur sur navigateur (PC et téléphone) : en 5 manches, tire des moggers au hasard, verrouille une stat par manche (yeux, mâchoire, muscles, hauteur, aura) sans voir les valeurs, puis affronte ton adversaire. Le meilleur score moyen gagne.

- Tables publiques, rooms privées avec code ou lien, IA si personne ne vient
- Pouvoirs : Révéler tout, Voir le meilleur, Relancer, Échanger, Mélanger, Voler
- Panel admin (`/admin`) : ajouter des moggers avec photo et stats, régler les prix, le temps et les chances de tirage

Aucune dépendance : il faut seulement Node.js 18 ou plus récent.

## Jouer chez soi

```
node start.js
```

Puis ouvre http://localhost:3000 (le mot de passe admin se choisit sur http://localhost:3000/admin).

## Mettre en ligne gratuitement (Render)

1. Sur [render.com](https://render.com), crée un **Web Service** à partir de ce dépôt (ou un **Blueprint**, qui lit `render.yaml`).
2. Commande de démarrage : `node start.js`, offre **Free**.
3. Variables d'environnement :
   - `ADMIN_PASSWORD` : le mot de passe du panel admin.
   - `GIST_ID` et `GIST_TOKEN` : sauvegarde des moggers, photos et joueurs dans un Gist GitHub privé. Sans elles, tout ce que tu ajoutes est perdu à chaque redémarrage du serveur gratuit. Le token est un *personal access token* GitHub avec seulement la permission **Gists**.

Le serveur gratuit s'endort après 15 minutes sans visite : la première visite suivante prend environ une minute.
