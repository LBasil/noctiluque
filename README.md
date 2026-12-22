# Noctiluque

Jeu de déduction pour mobile et PC. Des créatures se cachent dans une grille marine ; on envoie des rayons
depuis les bords, et leur sortie comme leur couleur trahissent ce qu'ils ont touché.

- **Affronter l'IA** : trois niveaux. Elle ne reçoit que les réponses à ses propres questions, jamais votre grille.
- **Jouer à deux en ligne** : salon à code de 4 lettres, reprise après coupure, revanche.
- **Explorer seul** : fosse au hasard ou fosse du jour, avec record.
- **Méduse** (transparente, dévie sans colorer) et **Encre** (noire, absorbe) s'activent séparément.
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

## Mettre en ligne

1. **Serveur (Render)** : New > Blueprint, choisir ce dépôt. `render.yaml` règle tout. Noter l'adresse obtenue.
2. **Client (Vercel)** : importer le dépôt en laissant la racine par défaut (`vercel.json` règle le reste) et ajouter
   la variable `VITE_SERVER_URL` avec l'adresse du serveur. Redéployer si elle est ajoutée après coup.
3. Facultatif : sur Render, `ALLOWED_ORIGINS` limite les sites acceptés, par exemple `https://noctiluque*.vercel.app`.

Le serveur sert aussi le client : l'adresse Render suffit pour jouer. Un `Dockerfile` convient aux autres hébergeurs.

**Limites à connaître.** Les salons vivent en mémoire : un redémarrage du serveur les efface, et il faut une seule
instance. Sur l'offre gratuite de Render, le serveur s'endort après 15 minutes sans activité et met environ une minute
à se réveiller ; le client patiente et réessaie.

## Organisation

```
shared/   moteur, règles, IA, protocole (TypeScript pur, utilisé des deux côtés)
client/   Vue 3 + Vite, IA dans un Web Worker, PWA
server/   Node + ws, autorité sur les règles et le secret des grilles
```

Le plan de réalisation est dans [docs/PLAN.md](docs/PLAN.md).
