// src/features/rapports/ChiffreAffaires.tsx
// Chiffre d'affaires de l'agence, mois par mois ou année par année : ventes, marge (frais de
// l'agence) et encaissements. Affiché dans la page Paiements. Mêmes chiffres que le tableau de bord.
// Responsables seulement.
import React, { useMemo, useState } from 'react'
import { useQuery, keepPreviousData } from '@tanstack/react-query'
import Button from '@mui/material/Button'
import { BarChart3, CalendarDays, Receipt, TrendingUp, Wallet, type IconComponent } from '../../ui/icons'
import { api } from '../../lib/axios'
import { cx, money } from '../../lib/helpers'
import { useUrlState } from '../../hooks/useUrlState'
import { BarresMois } from '../../ui/BarresMois'
import { CarteListe, ChampChoix } from '../../ui/Liste'
import { Tableau, type Colonne } from '../../ui/Tableau'
import { Skeleton } from '../../ui/Skeleton'
import { LoadError } from '../../ui/LoadError'
import { Modal } from '../../ui/Modal'
import { LogoExcel } from '../../ui/Logos'
import { EtatVentes } from '../reservations/EtatVentes'
import { pluriel } from '../voyages/voyageShared'

type Chiffres = { ventes: number; chiffre: number; marge: number; sans_marge: number; encaisse: number }
type Mois = Chiffres & { mois: string; a_venir: boolean }
type Annee = Chiffres & { annee: number }
export type VueChiffres = 'mois' | 'annees'
type Reponse = { annee: number; annees: number[]; mois: Mois[]; total: Chiffres; par_annee: Annee[] }

const nomMois = (m: string) => new Date(m + '-01T00:00:00').toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })
const moisCourt = (m: string) => new Date(m + '-01T00:00:00').toLocaleDateString('fr-FR', { month: 'short' }).replace('.', '')
const ceMois = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}` }

/** Évolution d'une année sur l'autre, en %, ou null si l'année d'avant n'a rien. */
const evolution = (avant: number, apres: number) => (avant > 0 ? Math.round(((apres - avant) / avant) * 100) : null)

function Chiffre({ label, valeur, sous, Icone, chargement }: {
  label: string; valeur: React.ReactNode; sous?: React.ReactNode; Icone: IconComponent; chargement?: boolean
}) {
  return (
    <div className="rounded-2xl border border-black/[0.06] bg-white p-4 shadow-sm dark:border-white/[0.08] dark:bg-panel">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm text-gray-600 dark:text-gray-300">{label}</span>
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#052468]/[0.06] text-[var(--ut-navy)] dark:bg-white/[0.06] dark:text-[var(--ut-bleu)]"><Icone size={16} /></span>
      </div>
      {chargement ? <Skeleton className="mt-2 h-7 w-32" /> : <div className="mt-1.5 text-2xl font-bold tracking-tight text-gray-900 tabular-nums dark:text-white">{valeur}</div>}
      {sous && <div className="mt-1 text-xs text-gray-500 dark:text-gray-400">{chargement ? <Skeleton className="h-3 w-24" /> : sous}</div>}
    </div>
  )
}

function Evolution({ pct }: { pct: number | null }) {
  if (pct === null) return null
  return (
    <span className={cx('text-xs font-medium tabular-nums', pct >= 0 ? 'text-emerald-700 dark:text-emerald-300' : 'text-red-700 dark:text-red-400')}>
      {pct > 0 ? '+' : ''}{pct} %
    </span>
  )
}

/** Les chiffres d'une année, et de toutes les années. Responsables seulement (l'API le vérifie aussi). */
function useChiffreAffaires(annee: number, actif = true) {
  return useQuery({
    queryKey: ['rapports', 'chiffre-affaires', annee],
    queryFn: async () => (await api.get('/rapports/chiffre-affaires', { params: { annee } })).data as Reponse,
    placeholderData: keepPreviousData,
    staleTime: 0, // une vente ou un paiement a pu être ajouté
    enabled: actif,
  })
}

/** En haut des paiements : le chiffre d'affaires du mois et de l'année, un clic ouvre le détail. */
export function ChiffresAffairesDuMoment({ onVoir }: { onVoir: (vue: VueChiffres) => void }) {
  const annee = new Date().getFullYear()
  const q = useChiffreAffaires(annee)
  if (q.isError) return null // la liste des paiements reste utilisable
  const m = q.data?.mois.find((x) => x.mois === ceMois())
  const cartes = [
    { vue: 'mois' as const, label: `Chiffre d'affaires, ${nomMois(ceMois())}`, c: m, voir: 'Voir par mois' },
    { vue: 'annees' as const, label: `Chiffre d'affaires, année ${annee}`, c: q.data?.total, voir: 'Voir par année' },
  ]
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {cartes.map((x) => (
        <button key={x.vue} type="button" onClick={() => onVoir(x.vue)}
          className="rounded-2xl border border-black/[0.06] bg-white p-4 text-left shadow-sm transition-colors hover:border-[#265EF2]/40 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#265EF2] dark:border-white/[0.08] dark:bg-panel">
          <span className="flex items-center justify-between gap-2">
            <span className="text-sm text-gray-600 dark:text-gray-300">{x.label}</span>
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#052468]/[0.06] text-[var(--ut-navy)] dark:bg-white/[0.06] dark:text-[var(--ut-bleu)]"><TrendingUp size={16} /></span>
          </span>
          {q.isLoading ? <Skeleton className="mt-2 h-7 w-32" /> : <span className="mt-1 block text-2xl font-bold tracking-tight text-gray-900 tabular-nums dark:text-white">{money(x.c?.chiffre ?? 0)}</span>}
          <span className="mt-1 flex items-center justify-between gap-2 text-xs text-gray-500 dark:text-gray-400">
            <span>{q.isLoading ? '' : pluriel(x.c?.ventes ?? 0, 'vente')}</span>
            <span className="font-semibold text-[#265EF2] dark:text-[#8fb0ff]">{x.voir}</span>
          </span>
        </button>
      ))}
    </div>
  )
}

/** Le détail, par mois ou par année, sous les onglets de la page Paiements. */
export function ChiffreAffaires({ vue, setVue }: { vue: VueChiffres; setVue: (v: VueChiffres) => void }) {
  const [anneeTexte, setAnnee] = useUrlState('annee', '')
  const [etat, setEtat] = useState<string | null>(null)
  const annee = Number(anneeTexte) || new Date().getFullYear()
  const q = useChiffreAffaires(annee)
  const d = q.data
  const chargement = q.isLoading

  // Par mois : les mois écoulés de l'année (le mois en cours compris)
  const mois = useMemo(() => (d?.mois ?? []).filter((m) => !m.a_venir), [d])
  const annees = useMemo(() => [...(d?.par_annee ?? [])].reverse(), [d]) // la plus récente d'abord
  const precedente = (a: number) => d?.par_annee.find((x) => x.annee === a - 1)

  const t = d?.total
  const avant = precedente(annee)
  const enCours = annee === new Date().getFullYear()
  const dernierAn = d?.par_annee[d.par_annee.length - 1]
  const tousLesAns = (d?.par_annee ?? []).reduce((s, a) => ({ chiffre: s.chiffre + a.chiffre, marge: s.marge + a.marge, encaisse: s.encaisse + a.encaisse, ventes: s.ventes + a.ventes }),
    { chiffre: 0, marge: 0, encaisse: 0, ventes: 0 })

  const colonnesMois: Colonne<Mois>[] = [
    { cle: 'mois', titre: 'Mois', align: 'left', mobile: 'titre', rendu: (m) => <span className="font-semibold text-gray-900 first-letter:uppercase dark:text-gray-100">{nomMois(m.mois)}</span> },
    { cle: 'chiffre', titre: "Chiffre d'affaires", align: 'right', mobile: 'droite', rendu: (m) => <span className="font-semibold tabular-nums text-gray-900 dark:text-gray-100">{money(m.chiffre)}</span> },
    { cle: 'ventes', titre: 'Ventes', align: 'right', rendu: (m) => <span className="tabular-nums">{m.ventes}</span> },
    {
      cle: 'marge', titre: 'Marge', align: 'right',
      rendu: (m) => (
        <span className="inline-flex flex-col items-end">
          <span className="tabular-nums text-emerald-700 dark:text-emerald-300">{money(m.marge)}</span>
          {m.sans_marge > 0 && <span className="text-xs text-gray-500 dark:text-gray-400">{pluriel(m.sans_marge, 'vente')} sans détail</span>}
        </span>
      ),
    },
    { cle: 'encaisse', titre: 'Encaissé', align: 'right', rendu: (m) => <span className="tabular-nums">{money(m.encaisse)}</span> },
  ]
  const colonnesAnnees: Colonne<Annee>[] = [
    { cle: 'annee', titre: 'Année', align: 'left', mobile: 'titre', rendu: (a) => <span className="font-semibold text-gray-900 dark:text-gray-100">{a.annee}{a.annee === new Date().getFullYear() ? ' (en cours)' : ''}</span> },
    {
      cle: 'chiffre', titre: "Chiffre d'affaires", align: 'right', mobile: 'droite',
      rendu: (a) => {
        const p = precedente(a.annee)
        return (
          <span className="inline-flex flex-col items-end">
            <span className="font-semibold tabular-nums text-gray-900 dark:text-gray-100">{money(a.chiffre)}</span>
            {p && <Evolution pct={evolution(p.chiffre, a.chiffre)} />}
          </span>
        )
      },
    },
    { cle: 'ventes', titre: 'Ventes', align: 'right', rendu: (a) => <span className="tabular-nums">{a.ventes}</span> },
    {
      cle: 'marge', titre: 'Marge', align: 'right',
      rendu: (a) => (
        <span className="inline-flex flex-col items-end">
          <span className="tabular-nums text-emerald-700 dark:text-emerald-300">{money(a.marge)}</span>
          {a.sans_marge > 0 && <span className="text-xs text-gray-500 dark:text-gray-400">{pluriel(a.sans_marge, 'vente')} sans détail</span>}
        </span>
      ),
    },
    { cle: 'encaisse', titre: 'Encaissé', align: 'right', rendu: (a) => <span className="tabular-nums">{money(a.encaisse)}</span> },
  ]

  return (
    <div className="space-y-4">
      {q.isError ? <LoadError what="le chiffre d'affaires" erreur={q.error} onRetry={() => q.refetch()} /> : vue === 'mois' ? (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Chiffre label={`Chiffre d'affaires ${annee}`} Icone={TrendingUp} chargement={chargement} valeur={money(t?.chiffre ?? 0)}
              sous={avant && !enCours ? <>Par rapport à {annee - 1} : <Evolution pct={evolution(avant.chiffre, t?.chiffre ?? 0)} /></> : enCours ? 'Du 1er janvier à aujourd’hui' : undefined} />
            <Chiffre label="Marge (frais de l'agence)" Icone={Receipt} chargement={chargement} valeur={money(t?.marge ?? 0)}
              sous={t && t.sans_marge > 0 ? `Sans le détail de ${pluriel(t.sans_marge, 'vente')}` : 'Ce que gagne l’agence sur ses ventes'} />
            <Chiffre label="Encaissé" Icone={Wallet} chargement={chargement} valeur={money(t?.encaisse ?? 0)} sous="Paiements reçus dans l’année" />
            <Chiffre label="Ventes" Icone={BarChart3} chargement={chargement} valeur={t?.ventes ?? 0}
              sous={t && t.ventes > 0 ? `En moyenne ${money(Math.round(t.chiffre / t.ventes))} par vente` : 'Réservations, visas et voyages'} />
          </div>

          <CarteListe titre={`Chiffre d'affaires par mois, ${annee}`}
            actions={(d?.annees.length ?? 0) > 1 ? (
              <ChampChoix label="Année" value={String(annee)} largeur={120} onChange={(x) => setAnnee(x.target.value)}>
                {(d?.annees ?? [annee]).map((a) => <option key={a} value={a}>{a}</option>)}
              </ChampChoix>
            ) : undefined}>
            {chargement ? <div className="h-56 px-4 py-3"><Skeleton className="h-full w-full" /></div> : (
              <div className="px-2 pt-1">
                <BarresMois data={(d?.mois ?? []).map((m) => ({ mois: m.mois, label: moisCourt(m.mois), value: m.chiffre }))}
                  format={(v) => money(v)} nom="Chiffre d'affaires" enAvant={enCours ? ceMois() : null} />
              </div>
            )}
            <Tableau label="Chiffre d'affaires par mois" colonnes={colonnesMois} lignes={[...mois].reverse()} cleLigne={(m) => m.mois}
              chargement={chargement} attente={q.isFetching && q.isPlaceholderData} nbSquelette={6}
              actions={(m) => m.ventes > 0 ? (
                <Button size="small" onClick={() => setEtat(m.mois)} startIcon={<LogoExcel />} aria-label={`État des ventes de ${nomMois(m.mois)}`}>État</Button>
              ) : null} />
            {t && !chargement && (
              <div className="flex flex-wrap items-center justify-end gap-x-6 gap-y-1 border-t border-black/[0.06] px-4 py-3 text-sm dark:border-white/[0.08]">
                <span className="text-gray-600 dark:text-gray-300">Total {annee}</span>
                <span className="font-bold tabular-nums text-gray-900 dark:text-white">{money(t.chiffre)}</span>
                <span className="tabular-nums text-gray-600 dark:text-gray-300">{pluriel(t.ventes, 'vente')}</span>
                <span className="tabular-nums text-emerald-700 dark:text-emerald-300">Marge {money(t.marge)}</span>
                <span className="tabular-nums text-gray-600 dark:text-gray-300">Encaissé {money(t.encaisse)}</span>
              </div>
            )}
          </CarteListe>
        </>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Chiffre label={`Chiffre d'affaires ${dernierAn?.annee ?? ''}`} Icone={TrendingUp} chargement={chargement} valeur={money(dernierAn?.chiffre ?? 0)}
              sous={dernierAn && precedente(dernierAn.annee) ? <>Par rapport à {dernierAn.annee - 1} (année entière) : <Evolution pct={evolution(precedente(dernierAn.annee)!.chiffre, dernierAn.chiffre)} /></> : 'Année en cours'} />
            <Chiffre label="Depuis le début" Icone={CalendarDays} chargement={chargement} valeur={money(tousLesAns.chiffre)}
              sous={d?.par_annee.length ? `Depuis ${d.par_annee[0].annee}, ${pluriel(tousLesAns.ventes, 'vente')}` : undefined} />
            <Chiffre label="Marge depuis le début" Icone={Receipt} chargement={chargement} valeur={money(tousLesAns.marge)} sous="Frais de l'agence, quand ils sont connus" />
            <Chiffre label="Encaissé depuis le début" Icone={Wallet} chargement={chargement} valeur={money(tousLesAns.encaisse)} />
          </div>

          <CarteListe titre="Chiffre d'affaires par année">
            {chargement ? <div className="h-56 px-4 py-3"><Skeleton className="h-full w-full" /></div> : (
              <div className="px-2 pt-1">
                <BarresMois data={(d?.par_annee ?? []).map((a) => ({ mois: String(a.annee), label: String(a.annee), value: a.chiffre }))}
                  format={(v) => money(v)} nom="Chiffre d'affaires" par="année" titre={(a) => a}
                  enAvant={String(new Date().getFullYear())} />
              </div>
            )}
            <Tableau label="Chiffre d'affaires par année" colonnes={colonnesAnnees} lignes={annees} cleLigne={(a) => a.annee}
              chargement={chargement} nbSquelette={3}
              onLigne={(a) => { setAnnee(String(a.annee)); setVue('mois') }} />
          </CarteListe>
        </>
      )}

      <p className="text-xs text-gray-500 dark:text-gray-400">
        Chiffre d'affaires : le prix de vente des réservations confirmées, des demandes de visa et des inscriptions aux voyages, au mois où elles sont enregistrées.
        Marge : les frais de l'agence, quand la vente les détaille. Encaissé : les paiements reçus dans le mois, quelle que soit la date de la vente.
        Mêmes chiffres que le tableau de bord.
      </p>

      <Modal open={!!etat} onClose={() => setEtat(null)} title="État des ventes" widthClass="max-w-lg">
        {etat && <EtatVentes listeMois={mois.filter((m) => m.ventes > 0).map((m) => ({ value: m.mois, label: nomMois(m.mois).replace(/^./, (c) => c.toUpperCase()) }))}
          moisInitial={etat} onClose={() => setEtat(null)} />}
      </Modal>
    </div>
  )
}
