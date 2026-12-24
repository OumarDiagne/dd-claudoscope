/**
 * Accès au disque : parcours du dépôt, lecture des `CLAUDE.md` et vérification d'existence.
 * Lecture seule : rien n'est jamais créé, modifié ni supprimé (invariant 5).
 */
import {
  type Dirent,
  readdirSync,
  readFileSync,
  readlinkSync,
  realpathSync,
  statSync,
} from "node:fs";
import { isAbsolute, join, relative, resolve, sep } from "node:path";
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

/** Nombre de liens symboliques suivis au plus pour un chemin : au-delà, c'est une boucle. */
const MAX_LINKS = 40;

/** Segments de `target` sous l'une des `roots`, ou `undefined` s'il est hors du dépôt. */
function segmentsInside(roots: readonly string[], target: string): string[] | undefined {
  for (const root of roots) {
    const path = relative(root, target);
    if (path !== ".." && !path.startsWith(`..${sep}`) && !isAbsolute(path)) {
      return path.split(sep).filter((segment) => segment !== "");
    }
  }
  return undefined;
}

/**
 * Fabrique `exists` pour `root` : vrai pour un fichier dont chaque segment du chemin porte
 * exactement le nom demandé, casse comprise, sur tous les OS. Un dossier n'est pas un fichier.
 *
 * Un lien symbolique est suivi tant qu'il reste dans le dépôt. S'il en sort, sa cible n'est jamais
 * consultée (invariant 10) et la réponse est vrai : on ne signale pas ce qu'on ne vérifie pas.
 */
function createExists(root: string): (path: string) => boolean {
  // Une cible absolue peut être écrite avec le chemin réel de la racine, si celle-ci passe par un lien.
  const roots = [root, realpathSync(root)];
  const cache = new Map<string, ReadonlyMap<string, Dirent>>();

  function entriesIn(dir: string): ReadonlyMap<string, Dirent> {
    let entries = cache.get(dir);
    if (entries === undefined) {
      try {
        entries = new Map(
          readdirSync(dir, { withFileTypes: true }).map((entry) => [entry.name, entry]),
        );
      } catch {
        entries = new Map();
      }
      cache.set(dir, entries);
    }
    return entries;
  }

  return (path) => {
    let pending = path.split("/");
    let current = root;
    let links = 0;
    let isFile = false;
    for (let segment = pending.shift(); segment !== undefined; segment = pending.shift()) {
      const entry = entriesIn(current).get(segment);
      if (entry === undefined) {
        return false;
      }
      if (!entry.isSymbolicLink()) {
        current = join(current, segment);
        isFile = entry.isFile();
        continue;
      }
      links += 1;
      if (links > MAX_LINKS) {
        return false;
      }
      let target: string;
      try {
        target = resolve(current, readlinkSync(join(current, segment)));
      } catch {
        return false;
      }
      const inside = segmentsInside(roots, target);
      if (inside === undefined) {
        return true;
      }
      // La cible est relue depuis la racine : ses propres segments peuvent être des liens.
      pending = [...inside, ...pending];
      current = root;
      isFile = false;
    }
    return isFile;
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
