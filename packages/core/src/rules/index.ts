import type { Rule } from "../types.js";
import { deadImport } from "./dead-import.js";
import { deadLink } from "./dead-link.js";
import { maxLines } from "./max-lines.js";
import { secret } from "./secret.js";

/** Règles actives, orchestrées par `lint()`. Ajouter une règle ici n'en modifie aucune autre. */
export const RULES: readonly Rule[] = [deadImport, maxLines, deadLink, secret];
