/** Règle des mots de passe, la même partout et la même que sur le serveur. */
export const REGLE_MOT_DE_PASSE = 'Au moins 8 caractères, dont une lettre et un chiffre.'

export const motDePasseValide = (mdp: string): boolean => mdp.length >= 8 && /\p{L}/u.test(mdp) && /\p{N}/u.test(mdp)
