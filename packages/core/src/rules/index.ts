import type { Rule } from "../types.js";
import { deadImport } from "./dead-import.js";

/** Règles actives, orchestrées par `lint()`. Ajouter une règle ici n'en modifie aucune autre. */
export const RULES: readonly Rule[] = [deadImport];
