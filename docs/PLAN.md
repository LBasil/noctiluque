# Plan de réalisation

## Choix

| Sujet | Décision | Raison |
|---|---|---|
| Règles | Un seul moteur dans `shared/` | Client, IA et serveur ne peuvent pas diverger |
| Client | Vue 3, Vite, SVG | Net sur tout écran, aucune image à charger |
| Serveur | Node, TypeScript, `ws` | Connexions durables, que les fonctions Vercel ne remplacent pas simplement |
| Hébergement | Client sur Vercel, serveur sur Render | Offres gratuites, déploiement à chaque push |
| Données | En mémoire, `localStorage` côté joueur | Pas de compte ni de base à gérer |

## Étapes

1. **Moteur** : formes, rotations, rayons, couleurs, placement. Tests de réversibilité sur 300 grilles.
2. **Partie** : tours, propositions, dernière chance, vue filtrée par joueur.
3. **IA** : recuit simulé pour trouver des grilles compatibles, puis question d'entropie maximale. Le niveau règle le
   nombre d'hypothèses et la part de hasard.
4. **Serveur** : salons, jeton de reprise, forfait après 5 minutes, limites de débit et de taille, contrôle des entrées.
5. **Client** : placement au doigt, à la souris et au clavier ; hypothèse ; assistance ; journal ; règles.
6. **Vérification** : tests automatiques et parties complètes dans un navigateur, mobile et PC.
7. **Livraison** : intégration continue, Vercel, Render, Docker.

## Pistes

- Stockage Redis pour conserver les salons après un redémarrage.
- Course à 3 à 5 joueurs sur une même fosse.
- Chronomètre par tour.
