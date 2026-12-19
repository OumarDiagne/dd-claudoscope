# Claudoscope

Linter déterministe, local et hors ligne pour les fichiers `CLAUDE.md` d'un dépôt.
La référence complète (périmètre, règles, gates) est le [design doc](design-doc.md) ; ce fichier n'en garde que l'essentiel.

## Structure

- `packages/core` : fonctions pures. Entrée `{ files, exists }`, sortie `Finding[]` triée.
- `packages/cli` : arguments (`node:util` `parseArgs`), lecture du disque, rendu texte et JSON, code de retour.
- `test/` : tests d'architecture qui vérifient les invariants ci-dessous.

## Commandes

- `pnpm verify` : lint, types, tests et couverture. À lancer avant tout commit.
- `pnpm test` : tests seuls. `pnpm build` : compilation `tsc -b`.
- `pnpm claudoscope [options]` : recompile puis lance le CLI.

## Invariants (ne jamais les enfreindre)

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

## Conventions

- `core` réimplémente la manipulation de chemins en POSIX pur, puisque `node:path` lui est interdit.
- Les imports se lisent dans le source brut, aux positions données par mdast, pas dans la valeur des nœuds texte.
- Les fixtures de bout en bout sont écrites dans un dossier temporaire pendant le test, et les faux secrets sont assemblés par concaténation : aucun `CLAUDE.md` fautif ni motif de secret littéral dans le dépôt.
- Le code, les messages et la documentation sont en français.
