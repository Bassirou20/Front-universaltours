// src/lib/tva.ts
// TVA au choix de l'agence : elle porte sur ses frais seulement (le billet, l'hôtel ou le visa
// acheté reste hors TVA) et s'ajoute au prix saisi, qui est hors taxe. Même calcul que le serveur.

/** TVA due sur ces frais, arrondie au franc (0 sans taux). */
export const tvaSur = (frais: number, taux?: number | null) => (taux && taux > 0 && frais > 0 ? Math.round((frais * taux) / 100) : 0)

/** « 18 % », « 10,5 % » */
export const tauxTexte = (taux: number) => `${String(Number(taux)).replace('.', ',')} %`
