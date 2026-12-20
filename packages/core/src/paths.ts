/**
 * Manipulation de chemins en POSIX pur : `node:path` est interdit dans `core`.
 * Tous les chemins sont relatifs à la racine du dépôt, séparés par des `/`.
 */

const DRIVE_LETTER = /^[A-Za-z]:/;

/**
 * Vrai si `spec` désigne un emplacement hors du dépôt par sa seule forme :
 * chemin absolu (POSIX, Windows ou UNC), lettre de lecteur ou dossier personnel `~/`.
 * Un tel chemin n'est jamais transmis à `exists` (invariant 10).
 */
export function isOutsideRepo(spec: string): boolean {
  return (
    spec.startsWith("/") ||
    spec.startsWith("\\") ||
    spec.startsWith("~/") ||
    DRIVE_LETTER.test(spec)
  );
}

/** Dossier contenant `path`, ou `""` pour la racine du dépôt. */
export function dirname(path: string): string {
  const index = path.lastIndexOf("/");
  return index === -1 ? "" : path.slice(0, index);
}

/**
 * Résout `spec` par rapport au dossier du fichier `fromFile` et normalise le résultat
 * (`.`, `..` et séparateurs répétés).
 *
 * Renvoie `undefined` quand il n'y a rien à vérifier : chemin hors du dépôt par sa forme,
 * remontée au-dessus de la racine, ou résultat qui désigne la racine elle-même.
 * La casse est conservée telle quelle.
 */
export function resolveInRepo(fromFile: string, spec: string): string | undefined {
  if (isOutsideRepo(spec)) {
    return undefined;
  }

  const base = dirname(fromFile);
  const segments = base === "" ? [] : base.split("/");

  for (const part of spec.split("/")) {
    if (part === "" || part === ".") {
      continue;
    }
    if (part === "..") {
      if (segments.length === 0) {
        return undefined;
      }
      segments.pop();
      continue;
    }
    segments.push(part);
  }

  return segments.length === 0 ? undefined : segments.join("/");
}
