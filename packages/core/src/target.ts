/**
 * Vrai si `path` (relatif à la racine, avec des `/`) est un fichier à analyser : un `CLAUDE.md`
 * à la racine, dans `.claude/` ou dans un sous-dossier. La casse du nom est exigée.
 * Le CLI s'en sert pour choisir les fichiers à lire ; il écarte lui-même `.git` et `node_modules`.
 */
export function isTargetFile(path: string): boolean {
  return path === "CLAUDE.md" || path.endsWith("/CLAUDE.md");
}
