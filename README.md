# Noctiluque

Jeu de déduction pour mobile et PC. Des créatures se cachent dans une grille marine ; on envoie des rayons
depuis les bords, et leur sortie comme leur couleur trahissent ce qu'ils ont touché.

- **Affronter l'IA** : trois niveaux. Elle ne reçoit que les réponses à ses propres questions, jamais votre grille.
- **Jouer à deux en ligne** : salon à code de 4 lettres, reprise après coupure, revanche.
- **Explorer seul** : fosse au hasard ou fosse du jour, avec record.
- **Méduse** (transparente, dévie sans colorer) et **Encre** (noire, absorbe) s'activent séparément.
- Option **sondage de case** : demander la couleur d'une case au lieu d'envoyer un rayon (désactivée par défaut).
- **Croix** pour quadriller la grille : appui ou glissé, et cases vides à coup sûr cochées par l'assistance.
- **Aide-mémoire des couleurs** pendant la partie, et composition affichée à côté de chaque mélange.
- **Estimation adverse** : sous votre fosse, le nombre de créatures que l'adversaire pense avoir situées.
- **Musiques originales** synthétisées par le navigateur (`client/src/game/music.ts`) : aucun fichier à charger, bouton pour les couper.
- S'installe sur l'écran d'accueil ; les modes hors ligne marchent sans connexion après la première visite.

Le principe s'inspire du jeu de société *Orapa Mine* (Junghee Choi, Playte). Nom, univers, pièces, grille,
textes et visuels sont originaux ; ce projet n'est pas affilié à l'éditeur.

## Développer

Node 20 ou plus.

```bash
npm install
npm run dev        # client sur :5173, serveur sur :3001
npm test
npm run typecheck
npm run build && npm start   # tout sur http://localhost:3001
```

`npm run build:single -w client` produit une page HTML unique, sans le mode en ligne.

## Mettre en ligne sur Vercel

Tout tient dans un seul projet Vercel : le site et la fonction `/api/salon`.

1. Importer le dépôt avec **Root Directory** `./` et **Application Preset** sur **Other**.
2. Onglet **Storage** du projet : ajouter **Upstash Redis** (offre gratuite) et le relier au projet.
   Les variables `KV_REST_API_URL` et `KV_REST_API_TOKEN` sont alors créées toutes seules.
3. Redéployer. `/api/salon` doit répondre `{"ok":true}`.

Sans base Redis, l'IA et le solo marchent ; seul le jeu en ligne affiche un message.

**Consommation.** Le client relit la partie toutes les 2 secondes quand il attend l'autre joueur, toutes les
8 secondes à son tour, et jamais quand l'onglet est caché. Un duel d'une heure demande environ 2 500 commandes Redis.
Un salon inactif s'efface après 24 heures.

Ailleurs que sur Vercel : `npm run build && npm start`. Sans Redis, les salons restent en mémoire.

## Organisation

```
shared/   moteur, règles, IA, protocole (TypeScript pur, utilisé des deux côtés)
client/   Vue 3 + Vite, IA dans un Web Worker, PWA
server/   API sans état (Vercel ou Node), autorité sur les règles et le secret des grilles
scripts/  assemblage de la sortie Vercel
```

Le plan de réalisation est dans [docs/PLAN.md](docs/PLAN.md).
