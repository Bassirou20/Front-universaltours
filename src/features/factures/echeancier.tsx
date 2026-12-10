// src/features/factures/echeancier.tsx — paiement en plusieurs fois : les échéances d'une facture
import React, { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import Button from '@mui/material/Button'
import IconButton from '@mui/material/IconButton'
import { CalendarDays, Plus, Trash2 } from '../../ui/icons'
import { api } from '../../lib/axios'
import { cx, money } from '../../lib/helpers'
import { ActionLibelle, Champ, ChampMontant, ErreurFormulaire, PiedFormulaire } from '../../ui/Champs'
import { SectionFiche } from '../../ui/Fiche'
import { Etat as EtatListe, type TonEtat } from '../../ui/Liste'
import { useToast } from '../../ui/Toasts'
import { errorMessage } from '../visas/visaShared'
import { auj } from '../voyages/voyageShared'
import { jour, useRafraichirArgent } from './factureShared'

export type EtatEcheance = 'payee' | 'partielle' | 'a_venir' | 'en_retard'
export type Echeance = { id: number; position: number; date: string; montant: number; libelle: string | null; paye: number; reste: number; etat: EtatEcheance; retard: number }
export type ResumeEcheancier = { nombre: number; payees: number; prochaine: Echeance | null; en_retard: { nombre: number; montant: number } } | null

const ETATS: Record<EtatEcheance, [string, TonEtat]> = {
  payee: ['Payée', 'vert'], partielle: ['Entamée', 'ambre'], a_venir: ['À venir', 'gris'], en_retard: ['En retard', 'rouge'],
}
export const EtatEcheancePoint = ({ etat }: { etat: EtatEcheance }) => <EtatListe ton={ETATS[etat][1]}>{ETATS[etat][0]}</EtatListe>

/** « 2 jours de retard, reste 150 000 XOF » */
export function noteEcheance(e: Echeance): string {
  const parts: string[] = []
  if (e.etat === 'en_retard') parts.push(`${e.retard} jour${e.retard > 1 ? 's' : ''} de retard`)
  if ((e.etat === 'en_retard' || e.etat === 'partielle') && e.paye > 0.5) parts.push(`reste ${money(e.reste)}`)
  return parts.join(', ')
}

/** Résumé d'une ligne de liste : « 2 sur 3 payées, prochaine le 12 déc. 2026 ». */
export function resumeEcheancier(r: ResumeEcheancier): string {
  if (!r) return ''
  if (r.en_retard.nombre > 0) return `${money(r.en_retard.montant)} en retard`
  if (!r.prochaine) return `${r.nombre} échéances, toutes payées`
  return `${r.payees} sur ${r.nombre} payées, prochaine le ${jour(r.prochaine.date)}`
}

export function EcheancesSection({ echeances, onModifier }: { echeances: Echeance[]; onModifier?: () => void }) {
  return (
    <SectionFiche titre="Échéances" Icone={CalendarDays} sansMarge
      actions={onModifier && <Button size="small" onClick={onModifier}>Modifier</Button>}>
      <ul className="divide-y divide-[#052468]/[0.07] dark:divide-white/[0.07]">
        {echeances.map((e) => {
          const note = noteEcheance(e)
          return (
            <li key={e.id} className="flex items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold text-gray-900 dark:text-gray-100">{e.libelle || `Versement ${e.position}`}</div>
                <div className={cx('text-xs', e.etat === 'en_retard' ? 'text-red-700 dark:text-red-400' : 'text-gray-500 dark:text-gray-400')}>{jour(e.date)}{note ? `, ${note}` : ''}</div>
              </div>
              <span className={cx('whitespace-nowrap text-sm font-bold tabular-nums', e.etat === 'payee' ? 'text-gray-500 dark:text-gray-400' : 'text-gray-900 dark:text-gray-100')}>{money(e.montant)}</span>
              <EtatEcheancePoint etat={e.etat} />
            </li>
          )
        })}
      </ul>
    </SectionFiche>
  )
}

type Saisie = { cle: number; date: string; montant: number | null; libelle: string }
let compteur = 0
const nouvelle = (date: string, montant: number | null, libelle = ''): Saisie => ({ cle: ++compteur, date, montant, libelle })

/** « 2026-12-08 » plus n mois, au même jour quand il existe. */
function plusMois(iso: string, n: number): string {
  const d = new Date(`${iso}T00:00:00`)
  const jourDuMois = d.getDate()
  d.setDate(1)
  d.setMonth(d.getMonth() + n)
  d.setDate(Math.min(jourDuMois, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()))
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** n parts égales, un mois d'écart, la dernière prend l'arrondi. */
function repartir(total: number, n: number): Saisie[] {
  const part = Math.floor(total / n)
  return Array.from({ length: n }, (_, k) => nouvelle(plusMois(auj(), k), k === n - 1 ? Math.round((total - part * (n - 1)) * 100) / 100 : part,
    k === 0 ? 'Acompte' : k === n - 1 ? 'Solde' : `Versement ${k + 1}`))
}

/**
 * Définir ou ajuster les échéances d'une facture. Leur somme fait le total de la facture :
 * ce qui est déjà payé couvre les premières.
 */
export function EcheancesForm({ factureId, total, paye, echeances, onDone, onCancel }: {
  factureId: number; total: number; paye: number; echeances: Echeance[]; onDone: () => void; onCancel: () => void
}) {
  const toast = useToast()
  const rafraichir = useRafraichirArgent()
  const [lignes, setLignes] = useState<Saisie[]>(() => echeances.length
    ? echeances.map((e) => nouvelle(e.date, e.montant, e.libelle ?? ''))
    : repartir(total, 3))
  const [erreur, setErreur] = useState('')
  const somme = Math.round(lignes.reduce((s, l) => s + (l.montant ?? 0), 0) * 100) / 100
  const ecart = Math.round((total - somme) * 100) / 100
  const complet = lignes.every((l) => l.date && (l.montant ?? 0) >= 1)
  const juste = Math.abs(ecart) <= 0.5

  const m = useMutation({
    mutationFn: async (liste: Saisie[]) => (await api.put(`/factures/${factureId}/echeances`, {
      echeances: liste.map((l) => ({ date: l.date, montant: l.montant, libelle: l.libelle.trim() || null })),
    })).data,
    onSuccess: (_d, liste) => { rafraichir(); toast.push({ title: liste.length ? 'Échéances enregistrées' : 'Paiement en une fois', tone: 'success' }); onDone() },
    onError: (e) => setErreur(errorMessage(e, "Les échéances n'ont pas pu être enregistrées.")),
  })
  const maj = (cle: number, champ: Partial<Saisie>) => setLignes((ls) => ls.map((l) => (l.cle === cle ? { ...l, ...champ } : l)))
  const ajouter = () => setLignes((ls) => [...ls, nouvelle(plusMois(ls[ls.length - 1]?.date || auj(), 1), ecart > 0.5 ? ecart : null)])

  return (
    <form noValidate onSubmit={(e) => { e.preventDefault(); if (complet && juste && !m.isPending) { setErreur(''); m.mutate(lignes) } }}>
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#F3F6FB] px-4 py-3 text-sm text-gray-600 dark:bg-[#151f35] dark:text-gray-300">
          <span>Facture de <strong className="tabular-nums text-gray-900 dark:text-gray-100">{money(total)}</strong>{paye > 0.5 ? <>, déjà payé <strong className="tabular-nums">{money(paye)}</strong></> : null}</span>
          <span className="flex flex-wrap items-center gap-3">
            <span className="text-xs text-gray-500 dark:text-gray-400">Répartir en</span>
            {[2, 3, 4].map((n) => <ActionLibelle key={n} onClick={() => setLignes(repartir(total, n))}>{n} fois</ActionLibelle>)}
          </span>
        </div>

        <ul className="space-y-3">
          {lignes.map((l, k) => (
            <li key={l.cle} className="grid grid-cols-[1fr_auto] gap-2 rounded-xl border border-[#052468]/10 p-3 sm:grid-cols-[150px_150px_1fr_auto] sm:items-end sm:border-0 sm:p-0 dark:border-white/10">
              <Champ type="date" label={k === 0 ? 'Date' : <span className="sr-only">Date de l'échéance {k + 1}</span>} value={l.date} onChange={(v) => maj(l.cle, { date: v })} />
              <div className="row-start-2 sm:row-start-auto">
                <ChampMontant label={k === 0 ? 'Montant' : <span className="sr-only">Montant de l'échéance {k + 1}</span>} value={l.montant} onChange={(v) => maj(l.cle, { montant: v })} />
              </div>
              <div className="col-span-2 row-start-3 sm:col-span-1 sm:row-start-auto">
                <Champ label={k === 0 ? 'Libellé' : <span className="sr-only">Libellé de l'échéance {k + 1}</span>} maxLength={100} placeholder={`Versement ${k + 1}`} value={l.libelle} onChange={(v) => maj(l.cle, { libelle: v })} />
              </div>
              <IconButton aria-label={`Retirer l'échéance ${k + 1}`} disabled={lignes.length <= 1} onClick={() => setLignes((ls) => ls.filter((x) => x.cle !== l.cle))}
                sx={{ gridColumn: { xs: 2, sm: 'auto' }, gridRow: { xs: 1, sm: 'auto' }, alignSelf: 'center', mb: { sm: 0.25 } }}>
                <Trash2 size={18} />
              </IconButton>
            </li>
          ))}
        </ul>

        <div className="flex flex-wrap items-center justify-between gap-2">
          {lignes.length < 12 && <Button size="small" startIcon={<Plus size={16} />} onClick={ajouter}>Ajouter une échéance</Button>}
          <span className={cx('text-sm tabular-nums', juste ? 'text-emerald-700 dark:text-emerald-300' : 'font-semibold text-[var(--ut-orange-texte)] dark:text-[#fdba74]')} role="status">
            {juste ? `Total des échéances : ${money(somme)}` : ecart > 0 ? `Il manque ${money(ecart)}` : `${money(-ecart)} de trop`}
          </span>
        </div>
        <ErreurFormulaire>{erreur}</ErreurFormulaire>
      </div>
      <PiedFormulaire onAnnuler={onCancel} enCours={m.isPending} desactive={!complet || !juste}
        gauche={echeances.length > 0 ? <Button color="error" disabled={m.isPending} onClick={() => m.mutate([])}>Payer en une fois</Button> : undefined} />
    </form>
  )
}
