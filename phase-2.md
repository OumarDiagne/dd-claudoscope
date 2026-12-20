# Phase 2 : `max-lines`, `dead-link` et `--fail-on`

Ce fichier décrit le déroulé de la phase 2 des gates du [design doc](design-doc.md) (§6). Il suit la même méthode que [tranche-verticale.md](tranche-verticale.md), qui a livré `dead-import` de bout en bout. En cas de divergence, le design doc prime.

## Objet et cible

La phase 2 ajoute deux règles de gravité `warn` et l'option qui contrôle leur effet sur le code de retour. Elle montre que le chemin construit pour `dead-import` accepte de nouvelles règles sans toucher aux existantes (invariant 7).

**Cible (gate 2, §6)** :
- 201 lignes donnent un avertissement et le code 0, ou le code 1 avec `--fail-on warn` ;
- 200 lignes ne donnent aucun constat ;
- un lien `x.md#ancre` mort est signalé.

## Invariants applicables

Ceux de la tranche précédente (voir [.claude/rules/claudoscope-core.md](.claude/rules/claudoscope-core.md)), et en particulier :

- **Invariant 7** : chaque règle a un `id` stable, une gravité, une documentation d'une ligne, un `check` pur, une fixture saine et une fixture fautive ; ajouter une règle ne modifie aucune autre règle.
- **Invariant 8** : le code vaut 1 si et seulement si un constat atteint le seuil `--fail-on`.
- **Invariant 9** : les formats texte et JSON restent des contrats protégés par snapshot ; les snapshots existants ne doivent pas changer.

## Décisions actées

1. **Transmission de N à `core`** : champ optionnel `maxLines` dans `LintInput`, avec 200 par défaut dans `core`. Cela étend légèrement le contrat `{ files, exists }` du design doc, mais garde `core` pur.
2. **Position du constat `max-lines`** : la première ligne en trop (ligne N+1, colonne 1).
3. **Périmètre de `dead-link`** : seulement les liens locaux dont la cible se termine par `.md`, qu'ils soient écrits `[texte](x.md)` ou définis par `[id]: x.md`. Les URL avec schéma (`https:`, `mailto:`), les ancres seules (`#section`) et les images sont ignorées. Le constat pointe le début du lien (le `[`). Un `%20` dans la cible est décodé.

Autres choix : le saut de ligne final ne compte pas comme une ligne ; `max-lines` lit tout le fichier, code compris (§3.1 du design doc), alors que `dead-link` ignore le code et les commentaires HTML ; une valeur invalide de `--max-lines` (zéro, négative, non entière) ou de `--fail-on` donne le code 2.

## Méthode

Un commit par étape, `pnpm verify` vert à chaque fois, commits sur `main`. `--fail-on` vient après `max-lines`, parce qu'il n'est observable qu'avec une règle de gravité `warn`.

## Avancement

| Étape | Contenu | État |
|---|---|---|
| F1 | `max-lines` dans `core` | fait |
| F2 | `--max-lines` et `--fail-on` dans le CLI | fait |
| F3 | `dead-link` dans `core` | fait |
| F4 | Bout en bout et documentation | fait |

La phase 2 est terminée : le gate 2 passe, avec le texte et le JSON figés par snapshot. La prochaine étape est la phase 3 (`secret`).

## F1. `max-lines` dans `core`

- `LintInput` reçoit `maxLines?: number` ; `RuleContext` le transmet aux règles, avec la valeur par défaut appliquée par `lint()`.
- Règle `max-lines` (`rules/max-lines.ts`, gravité `warn`) : compte les lignes du source normalisé, sans compter le saut de ligne final. Au-delà de N, un constat en ligne N+1, colonne 1, avec le nombre de lignes et le maximum dans le message.
- Ajout au registre `RULES`, sans modifier `dead-import`.

**Jalon** : tests unitaires verts : 200 lignes, aucun constat ; 201 lignes, un avertissement ; fichier vide ; saut de ligne final ; seuil personnalisé ; CRLF identique à LF.

## F2. Options du CLI

- `--max-lines <n>` : entier strictement positif, transmis à `lint()`.
- `--fail-on error|warn` (`error` par défaut) : le code vaut 1 si un constat atteint le seuil. Avec `error`, seules les erreurs comptent ; avec `warn`, tout constat compte.
- Messages d'erreur d'arguments en français : les messages de `parseArgs` (option inconnue, valeur manquante) sont traduits à partir de leur code d'erreur.
- L'aide documente les deux options.

**Jalon** : 201 lignes donnent 0, puis 1 avec `--fail-on warn` ; valeur invalide donne 2, avec un message en français.

## F3. `dead-link` dans `core`

- Extension de `parse.ts` : lecture des liens (`link` et `definition` de mdast) avec leurs bornes dans le source brut. Les liens dans le code ou un commentaire HTML n'existent pas pour mdast, donc sont exclus sans heuristique.
- Règle `dead-link` (`rules/dead-link.ts`, gravité `warn`) : cible locale se terminant par `.md`, ancre retirée et non vérifiée, résolue par rapport au fichier qui la contient, chemins hors dépôt jamais transmis à `exists`.

**Jalon** : tests unitaires verts : `x.md#ancre` mort signalé, lien existant non signalé, URL, ancre seule, image, lien en code ou commentaire HTML non signalés, casse respectée.

## F4. Bout en bout et documentation

- Fixtures temporaires avec avertissements, rendus texte et JSON figés par snapshot. Les snapshots de `dead-import` ne changent pas.
- Gate 2 complet vérifié par le CLI : 201 lignes, 200 lignes, lien mort avec ancre.
- Dogfooding de contrôle : `claudoscope --fail-on warn` à la racine sort avec le code 0.
- Mise à jour de l'« État du projet » et de la surface produit du `CLAUDE.md`, et de ce suivi.

**Jalon** : gate 2 du design doc passé.

## Hors périmètre

- `secret` (phase 3), le déterminisme complet et la couverture à 90 % (phase 4), le dogfooding formel (phase 5), la distribution (phase 6) ;
- les images, les URL externes et les liens vers autre chose que `.md` ;
- tout ce que le design doc range dans les non-objectifs.

## Points ouverts à surveiller

- **Liens par référence** (`[texte][id]`) : ils sont couverts par la définition `[id]: x.md`, signalée à l'endroit de la définition et non de l'usage.
- **Liens relatifs sans extension `.md`** (par exemple `[texte](docs/)`) : ignorés en v1.
