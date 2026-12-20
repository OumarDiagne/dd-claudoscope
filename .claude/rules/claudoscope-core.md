---
paths:
  - "packages/core/**"
  - "packages/cli/**"
---

# Invariants d'architecture

Ces règles ne doivent jamais être enfreintes.

1. `core` n'importe aucun module `node:*` et ne fait aucune entrée-sortie ; toutes les entrées-sorties vivent dans `cli`.
2. La dépendance va dans un seul sens : `cli` → `core`, jamais l'inverse.
3. Les mêmes fichiers donnent la même sortie octet pour octet sur tout OS : tri par unités de code (jamais `localeCompare`), chemins relatifs avec des `/`, existence vérifiée en respectant la casse.
4. Aucun accès réseau, et aucune exécution de code ou de commande provenant du dépôt analysé.
5. Lecture seule : l'outil ne crée, ne modifie ni ne supprime aucun fichier du dépôt analysé.
6. Un secret n'apparaît jamais en clair dans un constat ; le masquage se fait dans `core`.
7. Chaque règle a un `id` stable, une gravité, une documentation d'une ligne, une fonction `check` pure, une fixture saine et une fixture fautive ; ajouter une règle ne modifie aucune autre règle.
8. Code de retour : 1 si et seulement si un constat atteint le seuil `--fail-on` ; 2 pour une erreur d'usage ou toute exception interne ; 0 sinon.
9. Les formats texte et JSON sont des contrats protégés par snapshot : toute modification doit être volontaire.
10. Un chemin hors du dépôt n'est jamais vérifié.
