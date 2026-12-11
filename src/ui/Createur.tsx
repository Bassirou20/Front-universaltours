// src/ui/Createur.tsx — qui a créé une fiche : son portrait et son nom (pages détail), le filtre « Membre » du journal
import { useQuery } from '@tanstack/react-query'
import { api } from '../lib/axios'
import { cx } from '../lib/helpers'
import { ChampChoix, dateCourte } from './Liste'
import { useUrlState } from '../hooks/useUrlState'

/** Le membre renvoyé par l'API avec une fiche : nom et photo, rien d'autre. */
export type Createur = { id: number; prenom: string | null; nom: string | null; photo_url: string | null }
export type Membre = Createur & { actif: boolean }

export function nomMembre(m: { prenom?: string | null; nom?: string | null }) {
  return [m.prenom, m.nom].filter(Boolean).join(' ').trim()
}

function initialesDe(m: { prenom?: string | null; nom?: string | null }) {
  return ((m.prenom?.trim()[0] ?? '') + (m.nom?.trim()[0] ?? '')).toUpperCase() || '?'
}

/** Photo du membre, ou ses initiales sur une pastille. */
export function Portrait({ membre, taille = 20 }: { membre: Createur; taille?: number }) {
  const style = { width: taille, height: taille, fontSize: Math.max(9, Math.round(taille * 0.42)) }
  return membre.photo_url
    ? <img src={membre.photo_url} alt="" aria-hidden className="shrink-0 rounded-full object-cover" style={style} loading="lazy" />
    : <span aria-hidden style={style} className="inline-flex shrink-0 items-center justify-center rounded-full bg-[#052468]/[0.08] font-bold text-[var(--ut-navy)] dark:bg-white/[0.1] dark:text-[var(--ut-bleu)]">{initialesDe(membre)}</span>
}

/** Sur une fiche : « Créé par Moussa Ndiaye le 8 déc. ». Rien quand on ne le sait pas. */
export function LigneCreateur({ createur, le, verbe = 'Créé', className }: { createur?: Createur | null; le?: string | null; verbe?: string; className?: string }) {
  if (!createur) return null
  return (
    <span className={cx('inline-flex min-w-0 items-center gap-2 text-sm text-gray-600 dark:text-gray-300', className)}>
      <Portrait membre={createur} taille={22} />
      <span className="min-w-0">
        {verbe} par <span className="font-medium text-gray-900 dark:text-white">{nomMembre(createur) || 'un membre'}</span>
        {le && <> le {dateCourte(le, false)}</>}
      </span>
    </span>
  )
}

/** Les membres de l'agence, pour le filtre « Membre » du journal. */
export function useEquipe(enabled = true) {
  return useQuery({
    queryKey: ['equipe'],
    queryFn: () => api.get<Membre[]>('/equipe').then((r) => r.data),
    staleTime: 5 * 60_000,
    enabled,
  })
}

/**
 * Filtre par membre (journal d'activité), gardé dans l'adresse (?membre=12) pour qu'un lien le garde.
 * `champ` vaut null quand l'agence ne compte qu'une personne : il n'y a rien à filtrer.
 * `param` part tel quel dans la requête, `n` compte pour le bouton Filtres du téléphone.
 * (`par` est déjà pris dans l'adresse par le nombre de lignes par page.)
 */
export function useFiltreCreateur(apresChoix?: () => void, libelle = 'Créé par') {
  const [par, setPar] = useUrlState('membre', '')
  const membres = useEquipe().data ?? []
  const champ = membres.length >= 2 || par ? (
    <ChampChoix label={libelle} value={par} onChange={(e) => { setPar(e.target.value); apresChoix?.() }}>
      <option value="">Toute l'équipe</option>
      {membres.map((m) => (
        <option key={m.id} value={String(m.id)}>{(nomMembre(m) || 'Sans nom') + (m.actif ? '' : ', désactivé')}</option>
      ))}
    </ChampChoix>
  ) : null
  return { par, effacer: () => setPar(''), champ, param: par || undefined, n: par ? 1 : 0 }
}
