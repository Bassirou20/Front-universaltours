// src/features/taches/tacheShared.ts
// Tâches de l'équipe : ce qu'il faut faire, pour quand et par qui (API : TacheController).
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '../../lib/axios'
import { nomMembre, type Createur } from '../../ui/Createur'
import { joursAvant } from '../../ui/Liste'
import { useToast } from '../../ui/Toasts'
import { toastErreur } from '../../lib/erreurs'

export type SujetType = 'cotation' | 'depart' | 'inscription' | 'reservation' | 'visa' | 'dossier'
/** Tâches créées toutes seules (Paramètres de l'agence > Tâches automatiques). */
export type AutoType = 'cotation_a_envoyer' | 'relance_cotation' | 'cotation_acceptee' | 'cotation_question' | 'carnet_voyage' | 'retour_voyage'

export type Tache = {
  id: number; titre: string; note: string | null; echeance: string | null
  /** « 14:30 », ou null sans heure */
  heure?: string | null
  fait_le: string | null; fait_par: Createur | null; createur?: Createur | null
  /** À qui elle est confiée ; personne : à toute l'équipe */
  assignes: Createur[]
  auto_type: AutoType | null
  client: { id: number; prenom: string | null; nom: string | null; telephone: string | null; email: string | null } | null
  sujet: { type: SujetType; id: number; url: string; libelle: string } | null
  cotation: { reference: string | null; titre: string; envoyee_le: string | null; expiration: string | null; lien: string | null } | null
  /** Fichiers joints (devis d'un fournisseur, capture, liste des passagers) */
  fichiers?: FichierTache[]
}

export type FichierTache = { id: number; nom: string; taille: number; type: string | null }

/** Mêmes limites que l'API (TacheFichier) : 10 fichiers par tâche, 10 Mo chacun. */
export const FICHIERS_MAX = 10
export const FICHIER_TAILLE_MAX = 10 * 1024 * 1024
const FORMATS = ['pdf', 'jpg', 'jpeg', 'png', 'webp', 'doc', 'docx', 'xls', 'xlsx', 'csv', 'txt']
export const FICHIERS_ACCEPTES = FORMATS.map((f) => `.${f}`).join(',')

/** Ce qui empêche de joindre ce fichier, ou null s'il convient. */
export function refusFichier(f: File): string | null {
  const ext = f.name.includes('.') ? f.name.split('.').pop()!.toLowerCase() : ''
  if (!FORMATS.includes(ext)) return `« ${f.name} » : formats acceptés : PDF, photo (JPG, PNG, WEBP), Word, Excel ou texte.`
  if (f.size > FICHIER_TAILLE_MAX) return `« ${f.name} » dépasse 10 Mo.`
  if (f.size === 0) return `« ${f.name} » est vide.`
  return null
}

/** « Awa Diop et Modou Fall » */
export function nomsDe(membres: Createur[]): string {
  const noms = membres.map((m) => nomMembre(m) || 'Sans nom')
  return noms.length < 2 ? noms.join('') : `${noms.slice(0, -1).join(', ')} et ${noms[noms.length - 1]}`
}

/** Sous « Pour qui » : qui reçoit les rappels, dit au moment où on choisit. */
export function aidePersonnes(choisis: number[], moi: number | undefined, jeLaConfie: boolean): string | undefined {
  if (choisis.length === 0) return "Tous les membres reçoivent les rappels. Dès que l'un d'eux la coche, elle est faite pour tous."
  const enPlus = jeLaConfie && moi !== undefined && !choisis.includes(moi)
  if (choisis.length === 1) return enPlus ? 'Cette personne reçoit les rappels, et vous aussi.' : undefined
  return `Chacun reçoit les rappels${enPlus ? ', et vous aussi' : ''}. Dès que l'un d'eux la coche, elle est faite pour tous.`
}

export type CompteursTaches = { retard: number; aujourdhui: number; semaine: number; plus_tard: number; sans_date: number; total: number }
export type ListeTaches = { data: Tache[]; compteurs: CompteursTaches; faites: number }

export type Groupe = 'retard' | 'aujourdhui' | 'semaine' | 'plus_tard' | 'sans_date'
export const GROUPES: { cle: Groupe; titre: string }[] = [
  { cle: 'retard', titre: 'En retard' }, { cle: 'aujourdhui', titre: "Aujourd'hui" }, { cle: 'semaine', titre: 'Les 7 prochains jours' },
  { cle: 'plus_tard', titre: 'Plus tard' }, { cle: 'sans_date', titre: 'Sans date' },
]

/** Même découpage que les compteurs de l'API. */
export function groupeDe(echeance: string | null): Groupe {
  if (!echeance) return 'sans_date'
  const j = joursAvant(echeance)
  return j < 0 ? 'retard' : j === 0 ? 'aujourdhui' : j <= 7 ? 'semaine' : 'plus_tard'
}

/** « 14 h 30 », « 9 h » : l'heure telle qu'on l'écrit. */
export function heureFr(hhmm: string | null | undefined): string {
  if (!hhmm) return ''
  const [h, m] = hhmm.split(':').map(Number)
  return `${h} h${m ? ` ${String(m).padStart(2, '0')}` : ''}`
}

/** Date AAAA-MM-JJ dans n jours, heure d'ici. */
export function dansJours(n: number): string {
  const d = new Date()
  d.setDate(d.getDate() + n)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function useTaches(params: Record<string, string | number | undefined>, enabled = true) {
  return useQuery({
    queryKey: ['taches', 'a_faire', params],
    queryFn: async () => (await api.get('/taches', { params })).data as ListeTaches,
    staleTime: 30_000,
    enabled,
  })
}

/** Cocher, décocher, supprimer : la liste change tout de suite, puis se relit. */
export function useActionsTache() {
  const qc = useQueryClient()
  const toast = useToast()
  const relire = () => { for (const k of ['taches', 'rappels']) qc.invalidateQueries({ queryKey: [k] }) }
  const cocher = useMutation({
    mutationFn: async ({ t, faite }: { t: Tache; faite: boolean }) => (await api.post(`/taches/${t.id}/faite`, { faite })).data as Tache,
    onSuccess: relire,
    onError: (e) => { relire(); toast.push(toastErreur("La tâche n'a pas pu être enregistrée", e)) },
  })
  const supprimer = useMutation({
    mutationFn: async (t: Tache) => { await api.delete(`/taches/${t.id}`) },
    onSuccess: () => { relire(); toast.push({ tone: 'success', title: 'Tâche supprimée' }) },
    onError: (e) => toast.push(toastErreur("La tâche n'a pas pu être supprimée", e)),
  })
  return { cocher, supprimer, relire }
}
