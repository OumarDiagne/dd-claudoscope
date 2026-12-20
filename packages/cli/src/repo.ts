/**
 * Accès au disque : parcours du dépôt, lecture des `CLAUDE.md` et vérification d'existence.
 * Lecture seule : rien n'est jamais créé, modifié ni supprimé (invariant 5).
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { isTargetFile, type LintInput, type SourceFile } from "@oumardiagne/claudoscope-core";

/** Dossiers jamais parcourus, à n'importe quelle profondeur. */
const EXCLUDED_DIRS: ReadonlySet<string> = new Set([".git", "node_modules"]);

/** Chemin ou dossier illisible : le CLI le traduit en code de retour 2. */
export class RepoError extends Error {}

/** Comparaison par unités de code, jamais selon la locale. */
function compareNames(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Entrées de `dir`, triées par unités de code ; `RepoError` si le dossier est illisible. */
function listDir(dir: string) {
  try {
    return readdirSync(dir, { withFileTypes: true }).sort((a, b) => compareNames(a.name, b.name));
  } catch {
    throw new RepoError(`dossier illisible : ${dir}`);
  }
}

/**
 * Chemins (relatifs à `root`, avec des `/`, triés) des fichiers à analyser.
 * Les liens symboliques ne sont pas suivis, ni `.git` ni `node_modules`.
 */
export function discoverFiles(root: string): string[] {
  const found: string[] = [];

  function walk(dir: string, prefix: string): void {
    for (const entry of listDir(dir)) {
      const relative = prefix === "" ? entry.name : `${prefix}/${entry.name}`;
      if (entry.isDirectory()) {
        if (!EXCLUDED_DIRS.has(entry.name)) {
          walk(join(dir, entry.name), relative);
        }
      } else if (entry.isFile() && isTargetFile(relative)) {
        found.push(relative);
      }
    }
  }

  walk(root, "");
  return found.sort(compareNames);
}

/**
 * Fabrique `exists` pour `root` : vrai pour un fichier dont chaque segment du chemin porte
 * exactement le nom demandé, casse comprise, sur tous les OS. Un dossier n'est pas un fichier.
 */
function createExists(root: string): (path: string) => boolean {
  const cache = new Map<string, ReadonlySet<string>>();

  function namesIn(dir: string): ReadonlySet<string> {
    let names = cache.get(dir);
    if (names === undefined) {
      try {
        names = new Set(readdirSync(dir));
      } catch {
        names = new Set();
      }
      cache.set(dir, names);
    }
    return names;
  }

  return (path) => {
    let current = root;
    for (const segment of path.split("/")) {
      if (!namesIn(current).has(segment)) {
        return false;
      }
      current = join(current, segment);
    }
    try {
      return statSync(current).isFile();
    } catch {
      return false;
    }
  };
}

/**
 * Prépare l'entrée de `lint()` pour le dépôt `root` : contenu brut des fichiers à analyser
 * (la normalisation est faite par `core`) et `exists` sensible à la casse.
 */
export function loadRepo(root: string): LintInput {
  const absolute = resolve(root);
  try {
    if (!statSync(absolute).isDirectory()) {
      throw new RepoError(`ce chemin n'est pas un dossier : ${root}`);
    }
  } catch (error) {
    throw error instanceof RepoError ? error : new RepoError(`chemin illisible : ${root}`);
  }

  const files: SourceFile[] = discoverFiles(absolute).map((path) => {
    try {
      return { path, content: readFileSync(join(absolute, path), "utf8") };
    } catch {
      throw new RepoError(`fichier illisible : ${path}`);
    }
  });

  return { files, exists: createExists(absolute) };
}
