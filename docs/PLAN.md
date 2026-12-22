# Plan de réalisation

## Choix

| Sujet | Décision | Raison |
|---|---|---|
| Règles | Un seul moteur dans `shared/` | Client, IA et serveur ne peuvent pas diverger |
| Client | Vue 3, Vite, SVG | Net sur tout écran, aucune image à charger |
| Serveur | Une fonction TypeScript sans état | Le jeu est au tour par tour : relire la partie suffit, sans connexion permanente |
| Hébergement | Tout sur Vercel | Un seul projet, une seule adresse, déploiement à chaque push |
| Données | Upstash Redis pour les salons, `localStorage` côté joueur | Les parties survivent aux redéploiements |

## Étapes

1. **Moteur** : formes, rotations, rayons, couleurs, placement. Tests de réversibilité sur 300 grilles.
2. **Partie** : tours, propositions, dernière chance, vue filtrée par joueur.
3. **IA** : recuit simulé pour trouver des grilles compatibles, puis question d'entropie maximale. Le niveau règle le
   nombre d'hypothèses et la part de hasard.
4. **Serveur** : salons, jeton de reprise, forfait après 5 minutes, écritures concurrentes, contrôle des entrées.
5. **Client** : placement au doigt, à la souris et au clavier ; hypothèse ; assistance ; journal ; règles.
6. **Vérification** : tests automatiques et parties complètes dans un navigateur, mobile et PC.
7. **Livraison** : intégration continue, Vercel, Docker.

## Pistes

- Course à 3 à 5 joueurs sur une même fosse.
- Chronomètre par tour.
