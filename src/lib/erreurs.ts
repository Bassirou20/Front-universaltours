// src/lib/erreurs.ts
// Ce que l'utilisateur lit quand quelque chose échoue : ce qui n'a pas marché (titre),
// puis la vraie cause et quoi faire (description). Jamais de texte technique.

export type ToastErreur = { tone: 'error' | 'warning'; title: string; description?: string }

const enMo = (octets: number) => `${(octets / 1024 / 1024).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} Mo`

/** Poids des fichiers joints à la demande : un envoi coupé vient souvent d'un fichier trop lourd. */
function poidsEnvoye(corps: unknown): number {
  if (typeof FormData === 'undefined' || !(corps instanceof FormData)) return 0
  let total = 0
  corps.forEach((v) => { if (typeof v !== 'string') total += v.size })
  return total
}

const PAR_STATUT: Record<number, string> = {
  400: 'La demande est incomplète. Rechargez la page, puis réessayez.',
  401: 'Votre session est terminée. Reconnectez-vous pour continuer.',
  403: "Votre compte n'a pas le droit de faire cette action. Demandez au propriétaire ou à un administrateur de votre agence.",
  404: "Cet élément n'existe plus : il a peut-être été supprimé. Rechargez la page pour voir ce qui est à jour.",
  409: 'Cet élément a changé pendant que vous travailliez dessus. Rechargez la page, puis refaites votre modification.',
  413: 'Le fichier est trop lourd pour être envoyé. Choisissez un fichier plus léger, ou réduisez la photo.',
  422: 'Un champ est mal rempli. Vérifiez le formulaire, puis réessayez.',
  429: "Trop d'essais à la suite. Attendez une minute, puis réessayez.",
}

/** Des textes techniques ou en anglais ne sont jamais montrés. */
const technique = (m: string) =>
  /SQLSTATE|Exception|Undefined|Stack trace|Unexpected token|Cannot read|Network Error|status code|timeout of|Failed to fetch|^The |^No query|\.php\b|<\/?[a-z]+/i.test(m)

/** La cause d'un échec, en une ou deux phrases. `secours` sert si rien de plus précis n'est connu. */
export function causeErreur(err: unknown, secours?: string): string {
  const e = err as any
  const r = e?.response

  if (!r) {
    const reseau = e?.isAxiosError || e?.code === 'ERR_NETWORK' || e?.code === 'ECONNABORTED'
    if (!reseau) return secours || "Cette action n'a pas marché dans votre navigateur. Rechargez la page, puis réessayez."
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return "Vous n'êtes pas connecté à internet. Vérifiez le Wi-Fi ou les données mobiles, puis réessayez."
    }
    const poids = poidsEnvoye(e?.config?.data)
    if (poids > 5 * 1024 * 1024) {
      return `Le fichier (${enMo(poids)}) n'est pas arrivé : il est trop lourd, ou la connexion a été coupée. Essayez avec un fichier plus léger.`
    }
    if (e?.code === 'ECONNABORTED') return 'La connexion est trop lente et la demande a pris trop de temps. Réessayez quand le réseau est meilleur.'
    return 'Hironda ne répond pas. Vérifiez votre connexion internet, puis réessayez dans une minute.'
  }

  const d = r.data
  const champs = d?.errors && typeof d.errors === 'object' ? (Object.values(d.errors) as unknown[]).map((v) => String(Array.isArray(v) ? v[0] : v)).filter(Boolean) : []
  const textes = [...new Set(champs)]
  if (textes.length && !technique(textes[0])) {
    const n = textes.length - 1
    return n === 0 ? textes[0] : `${textes[0]} ${n === 1 ? 'Un autre champ est' : `${n} autres champs sont`} aussi à corriger.`
  }
  if (typeof d?.message === 'string' && d.message.trim() && !technique(d.message)) return d.message
  return PAR_STATUT[r.status]
    ?? (r.status >= 500 ? 'Hironda ne répond pas pour le moment. Réessayez dans une ou deux minutes.' : undefined)
    ?? secours ?? "La demande n'a pas pu être traitée. Rechargez la page, puis réessayez."
}

/** Pas de réponse du tout : la connexion est en cause, pas la saisie. */
export const sansReponse = (err: unknown) => {
  const e = err as any
  return !e?.response && !!(e?.isAxiosError || e?.code === 'ERR_NETWORK' || e?.code === 'ECONNABORTED')
}

const sansPoint = (s: string) => s.replace(/\s*\.\s*$/, '')

/** `toast.push(toastErreur("La facture n'a pas pu être créée", e))` */
export function toastErreur(titre: string, err?: unknown): ToastErreur {
  const title = sansPoint(titre)
  const description = causeErreur(err)
  return sansPoint(description) === title ? { tone: 'error', title } : { tone: 'error', title, description }
}

/**
 * Même chose en une phrase, pour un message dans la page ou le formulaire. La raison donnée
 * par le serveur suffit ; sinon on rappelle ce qui n'a pas marché avant de dire pourquoi.
 */
export function phraseErreur(err: unknown, titre: string): string {
  const statut = (err as any)?.response?.status as number | undefined
  const cause = causeErreur(err)
  return statut && statut < 500 ? cause : `${sansPoint(titre)}. ${cause}`
}

/** Fichier refusé avant l'envoi : son poids, et le poids permis. */
export function toastTropLourd(f: File, maxMo: number): ToastErreur {
  return {
    tone: 'warning',
    title: 'Ce fichier est trop lourd',
    description: `« ${f.name} » pèse ${enMo(f.size)}, le maximum est ${maxMo} Mo. Choisissez un fichier plus léger, ou réduisez la photo.`,
  }
}

/** Le navigateur a refusé de copier : le texte reste à l'écran pour être copié à la main. */
export function toastCopie(texte?: string): ToastErreur {
  return {
    tone: 'warning',
    title: "La copie n'a pas marché",
    description: texte ? `Votre navigateur bloque la copie. Sélectionnez ce texte et copiez-le : ${texte}` : 'Votre navigateur bloque la copie. Sélectionnez le texte et copiez-le vous-même.',
  }
}

export const TOAST_SANS_TELEPHONE: ToastErreur = {
  tone: 'warning', title: "Ce client n'a pas de numéro de téléphone", description: 'Ajoutez-le dans sa fiche client, puis réessayez.',
}
export const TOAST_NUMERO_INVALIDE: ToastErreur = {
  tone: 'warning', title: "Le numéro du client ne marche pas avec WhatsApp",
  description: "Corrigez-le dans sa fiche, avec l'indicatif du pays. Exemple : +221 77 123 45 67.",
}
