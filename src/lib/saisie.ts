// src/lib/saisie.ts
// Contrôles de saisie communs à tous les formulaires : les mêmes que App\Support\Saisie côté API,
// pour que le site ne laisse pas passer ce que l'API refusera.

const LOCAL = "[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+"
const EMAIL = new RegExp(`^${LOCAL}(?:\\.${LOCAL})*@(?:[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?\\.)+(?:[A-Za-z]{2,}|xn--[A-Za-z0-9-]+)$`)

/** Adresse complète, nom@domaine.extension : « a@b », « awa@@x.com » ou « awa@x..com » sont refusées. */
export const emailValide = (v: string) => EMAIL.test(v.trim())

/** Au moins 6 chiffres, et rien d'autre que + ( ) . , / ; - et des espaces. */
export const telephoneValide = (v: string) => /^[+\d\s().,/;-]+$/.test(v.trim()) && v.replace(/\D/g, '').length >= 6

/** Numéro d'un membre de l'équipe, utilisé par WhatsApp : un seul numéro, huit chiffres au moins. */
export const numeroWhatsAppValide = (v: string) => /^\+?[\d\s().-]{8,29}$/.test(v.trim())

export const ERREUR_EMAIL = "Cette adresse e-mail n'est pas valide. Exemple : nom@agence.com."
export const ERREUR_TELEPHONE = "Ce numéro n'est pas valide. Exemple : +221 77 123 45 67."

/** Le message à montrer sous le champ, ou rien. Un champ vide n'est une erreur que si `vide` est donné. */
export const erreurEmail = (v: string, vide = '') => (!v.trim() ? vide : emailValide(v) ? '' : ERREUR_EMAIL)
export const erreurTelephone = (v: string) => (!v.trim() || telephoneValide(v) ? '' : ERREUR_TELEPHONE)
