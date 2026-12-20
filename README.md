# Claudoscope

Linter déterministe, local et hors ligne pour les fichiers `CLAUDE.md` d'un dépôt.
Voir [design-doc.md](design-doc.md) pour le périmètre et l'architecture.

> État : version `0.1.0`. Les quatre règles de la v1 sont implémentées et le CLI fonctionne. La diffusion est privée, sur GitHub Packages : voir [Installation](#installation).

## Ce qu'il vérifie

Claudoscope analyse `./CLAUDE.md`, `./.claude/CLAUDE.md` et les `CLAUDE.md` des sous-dossiers.

| Règle | Gravité | Détecte |
|---|---|---|
| `dead-import` | erreur | un import `@chemin` qui ne mène à aucun fichier |
| `secret` | erreur | une clé ou un jeton connu écrit en clair (valeur toujours masquée) |
| `dead-link` | avertissement | un lien Markdown vers un `.md` inexistant |
| `max-lines` | avertissement | un fichier de plus de 200 lignes |

Le détail des messages et des codes de retour est dans [erreurs-et-codes.md](erreurs-et-codes.md).

## Installation

Claudoscope se compose de **deux paquets** : `@oumardiagne/claudoscope-core` (les règles) et `@oumardiagne/claudoscope` (la commande). Le second a besoin du premier : avec les fichiers `.tgz`, il faut donc installer les deux ensemble ; depuis le registre, `core` est installé automatiquement. Il faut Node.js ≥ 24.

Dans le dossier du projet à analyser (créez d'abord un `package.json` avec `npm init -y` s'il n'y en a pas) :

**Avec les deux fichiers `.tgz`** (aucun compte ni jeton nécessaire, et l'installation fonctionne hors ligne si les dépendances sont dans le cache npm) :

```powershell
npm install ./oumardiagne-claudoscope-core-0.1.0.tgz ./oumardiagne-claudoscope-0.1.0.tgz
```

**Depuis GitHub Packages** (le registre est privé : il faut avoir reçu l'accès aux deux paquets) :

1. Créez un jeton d'accès personnel classique sur GitHub, avec le droit `read:packages`.
2. Dans le fichier `.npmrc` de votre dossier personnel (jamais dans un dépôt), ajoutez le jeton :

   ```text
   //npm.pkg.github.com/:_authToken=<VOTRE_JETON>
   ```

3. Ajoutez le scope au `.npmrc` du projet (il ne contient jamais de jeton) :

   ```text
   @oumardiagne:registry=https://npm.pkg.github.com
   ```

4. Installez :

   ```powershell
   pnpm add -D @oumardiagne/claudoscope
   ```

Puis, à la racine du projet :

```powershell
npx claudoscope
```

## Utilisation

```text
claudoscope [chemin] [options]
```

`chemin` est le dossier du dépôt à analyser (le dossier courant par défaut).

| Option | Effet |
|---|---|
| `--max-lines <n>` | Seuil de la règle `max-lines` (200 par défaut) |
| `--format text\|json` | Format de la sortie (`text` par défaut) |
| `--fail-on error\|warn` | Gravité à partir de laquelle le code de retour vaut 1 (`error` par défaut) |
| `--help`, `--version` | Aide et version |

Exemple de sortie :

```text
CLAUDE.md:3:6  error  dead-import  Import mort : « @docs/absent.md » ne mène à aucun fichier (docs/absent.md).

1 erreur(s), 0 avertissement(s)
```

| Code | Sens |
|---|---|
| `0` | aucun constat n'atteint le seuil `--fail-on` |
| `1` | au moins un constat l'atteint |
| `2` | erreur d'usage ou erreur interne |

Les mêmes fichiers donnent toujours la même sortie, octet pour octet : l'outil ne fait aucun accès réseau, ne modifie rien dans le dépôt analysé et n'exécute rien de ce qu'il lit.

## Prérequis

- Node.js ≥ 24
- pnpm via corepack (`npm install -g corepack` puis `corepack enable pnpm`)

## Structure

- `packages/core` : fonctions pures (aucune entrée-sortie, aucun module `node:*`).
- `packages/cli` : binaire `claudoscope` (arguments, disque, rendu, code de retour).
- `test/` : tests d'architecture.

## Commandes de développement

| Commande         | Effet                                                 |
| ---------------- | ----------------------------------------------------- |
| `pnpm install`   | Installe les dépendances du workspace                 |
| `pnpm lint`      | Lint et vérification du formatage (Biome)             |
| `pnpm format`    | Corrige le formatage (Biome)                          |
| `pnpm typecheck` | Vérifie les types des sources et des tests            |
| `pnpm test`      | Lance les tests (vitest)                              |
| `pnpm coverage`  | Tests avec couverture (seuil de 90 % sur `core`)      |
| `pnpm build`     | Compile `core` puis `cli` dans leurs dossiers `dist/` |
| `pnpm verify`    | Lint, types, tests et couverture (comme la CI)        |
| `pnpm claudoscope [options]` | Recompile puis lance le CLI sur le dépôt courant |

Le dépôt s'applique ses propres règles : `pnpm claudoscope --fail-on warn` doit sortir avec le code 0, et la CI le vérifie.

## Pour aller plus loin

- [glossaire.md](glossaire.md) : les termes techniques expliqués simplement.
- [CLAUDE.md](CLAUDE.md) : les consignes de travail dans ce dépôt.
- [tranche-verticale.md](tranche-verticale.md), [phase-2.md](phase-2.md), [phase-3.md](phase-3.md), [phase-4-5.md](phase-4-5.md) : le suivi des phases.
