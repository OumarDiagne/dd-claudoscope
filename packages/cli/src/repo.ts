/**
 * Accès au disque : parcours du dépôt, lecture des `CLAUDE.md` et vérification d'existence.
 * Lecture seule : rien n'est jamais créé, modifié ni supprimé (invariant 5).
 */
import {
  type Dirent,
  lstatSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  realpathSync,
  statSync,
} from "node:fs";
import { dirname, join, parse, relative, resolve, sep } from "node:path";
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

/** Séparateurs admis dans la cible d'un lien : `\` n'en est un que sous Windows. */
const LINK_SEPARATOR = sep === "\\" ? /[\\/]/ : "/";

/** Chemin réel de `root`, ou `root` si un dossier parent interdit de le calculer. */
function realRoot(root: string): string {
  try {
    return realpathSync(root);
  } catch {
    return root;
  }
}

/** Dossier atteint pendant la lecture d'un chemin ; hors du dépôt, il n'est jamais consulté. */
interface Place {
  readonly dir: string;
  readonly inside: boolean;
}

/**
 * Fabrique `exists` pour `root` : vrai pour un fichier dont chaque segment du chemin porte
 * exactement le nom demandé, casse comprise, sur tous les OS. Un dossier n'est pas un fichier.
 *
 * Un lien symbolique est suivi tant qu'il reste dans le dépôt. S'il en sort, sa cible n'est jamais
 * consultée (invariant 10) et la réponse est vrai : on ne signale pas ce qu'on ne vérifie pas.
 * Sa cible est lue segment par segment : un `..` y remonte depuis le dossier réellement atteint.
 */
function createExists(root: string): (path: string) => boolean {
  const base = realRoot(root);
  const cache = new Map<string, ReadonlyMap<string, Dirent>>();

  /** Vrai pour la racine, écrite telle que demandée ou par son chemin réel. */
  function isRoot(dir: string): boolean {
    return relative(base, dir) === "" || relative(root, dir) === "";
  }

  function placeAt(dir: string, inside: boolean): Place {
    return isRoot(dir) ? { dir: base, inside: true } : { dir, inside };
  }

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
    let place: Place = { dir: base, inside: true };
    let links = 0;
    let isFile = false;
    for (let segment = pending.shift(); segment !== undefined; segment = pending.shift()) {
      if (isFile) {
        return false;
      }
      if (segment === "" || segment === ".") {
        continue;
      }
      if (segment === "..") {
        place = placeAt(dirname(place.dir), place.inside && !isRoot(place.dir));
        continue;
      }
      const next = join(place.dir, segment);
      if (!place.inside) {
        place = placeAt(next, false);
        continue;
      }
      const entry = entriesIn(place.dir).get(segment);
      if (entry === undefined) {
        return false;
      }
      if (!entry.isSymbolicLink()) {
        place = { dir: next, inside: true };
        isFile = entry.isFile();
        continue;
      }
      let target: string;
      try {
        // Windows liste aussi comme liens des fichiers ordinaires (dédupliqués, stockés en ligne) :
        // `lstat` fait la différence, sans consulter la cible.
        const info = lstatSync(next);
        if (!info.isSymbolicLink()) {
          place = { dir: next, inside: true };
          isFile = info.isFile();
          continue;
        }
        target = readlinkSync(next);
      } catch {
        return false;
      }
      links += 1;
      if (links > MAX_LINKS) {
        return false;
      }
      const prefix = parse(target).root;
      if (prefix !== "") {
        place = placeAt(resolve(place.dir, prefix), false);
      }
      pending = [...target.slice(prefix.length).split(LINK_SEPARATOR), ...pending];
    }
    return !place.inside || isFile;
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
