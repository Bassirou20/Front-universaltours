// src/features/factures/PlusieursModes.tsx
// Régler un même versement en plusieurs modes : encaissement, acompte d'une vente, visa, voyage.
import React, { useId, useState } from 'react'
import Button from '@mui/material/Button'
import IconButton from '@mui/material/IconButton'
import { Plus, Trash2 } from '../../ui/icons'
import { ActionLibelle, CaseACocher, Champ, ChampListe, ChampMontant } from '../../ui/Champs'
import { cx, money } from '../../lib/helpers'
import { useAvoirClient } from '../voyages/voyageShared'
import { ajouterMode, corpsModes, erreurModes, modeLibre, modifierMode, peutAttendre, retirerMode, totalModes, ventiler, type LigneMode } from './reglement'

export type Reglement = ReturnType<typeof usePlusieursModes>

/** État du versement : fermé (un seul mode, le formulaire habituel) ou ouvert (une ligne par mode). */
export function usePlusieursModes({ max, avoir }: { max: number; avoir: ReturnType<typeof useAvoirClient> }) {
  const [lignes, setLignes] = useState<LigneMode[] | null>(null)
  const [objectif, setObjectif] = useState(0)
  const l = lignes ?? []
  const verifie = !(avoir.chargement && l.some((x) => x.mode === 'avoir'))
  const erreur = lignes ? (verifie ? erreurModes(l, max, avoir.solde, money) : "L'avoir du client est en cours de vérification.") : null
  return {
    actif: !!lignes, lignes: l, max, avoir, erreur,
    total: totalModes(l),
    /** Corps à envoyer au serveur. */
    corps: () => corpsModes(l),
    /** Passe en plusieurs modes, à partir du montant et du mode déjà choisis. */
    ouvrir: (montant: number | null, mode: string) => {
      const o = mode === 'avoir' || !montant ? max : Math.min(montant, max)
      setObjectif(o)
      setLignes(ventiler(o, mode, avoir.solde))
    },
    fermer: () => setLignes(null),
    ajouter: () => setLignes(ajouterMode(l, objectif)),
    retirer: (cle: number) => setLignes(retirerMode(l, cle, objectif)),
    modifier: (cle: number, champs: Partial<Omit<LigneMode, 'cle'>>) => setLignes(modifierMode(l, cle, champs, objectif, avoir.solde)),
  }
}

/** Lien à poser près du montant : il ouvre la répartition. */
export const LienPlusieursModes = ({ p, montant, mode }: { p: Reglement; montant: number | null; mode: string }) =>
  <ActionLibelle onClick={() => p.ouvrir(montant, mode)}>Payer en plusieurs modes</ActionLibelle>

export function PlusieursModes({ p, avecAttente, erreur, className }: {
  p: Reglement
  /** Un virement ou un chèque peut être noté avant d'arriver. */
  avecAttente?: boolean
  /** Remplace l'erreur calculée (formulaires qui n'affichent les erreurs qu'à l'envoi). */
  erreur?: string | false | null
  className?: string
}) {
  const probleme = p.erreur ?? erreur
  const reste = Math.max(0, p.max - p.total)
  const id = useId()
  return (
    <div role="group" aria-labelledby={id} className={cx('min-w-0', className)}>
      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <span id={id} className="label !mb-0">Payé en plusieurs modes</span>
        <ActionLibelle onClick={p.fermer}>Revenir à un seul mode</ActionLibelle>
      </div>
      <ul className="divide-y divide-[#052468]/[0.08] rounded-xl border border-[#052468]/[0.12] dark:divide-white/[0.08] dark:border-white/[0.12]">
        {p.lignes.map((x, i) => (
          <li key={x.cle} className="p-3">
            {/* Sur téléphone, le montant passe sous le mode : côte à côte, « Orange Money » serait coupé */}
            <div className="grid grid-cols-[minmax(0,1fr)_2.25rem] items-end gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_2.25rem]">
              <ChampListe label={`Mode ${i + 1}`} value={x.mode} onChange={(mode) => p.modifier(x.cle, { mode })}
                options={p.avoir.options.filter((o) => modeLibre(p.lignes, x.cle, o.value)).map((o) => (o.value === 'avoir' ? { ...o, label: 'Avoir client' } : o))} />
              <div className="order-last min-w-0 sm:order-none">
                <ChampMontant label="Montant" value={x.montant} onChange={(montant) => p.modifier(x.cle, { montant })} zeroVide />
              </div>
              <IconButton aria-label={`Retirer le mode ${i + 1}`} size="small" disabled={p.lignes.length <= 2} onClick={() => p.retirer(x.cle)} sx={{ mb: '3px' }}><Trash2 size={18} /></IconButton>
            </div>
            {x.mode === 'avoir' ? (
              <p className="mt-1.5 text-[0.8rem] text-gray-500 dark:text-gray-400">{p.avoir.chargement ? "Recherche de l'avoir du client…" : `Avoir disponible : ${money(p.avoir.solde)}`}</p>
            ) : x.mode !== 'especes' && (x.reference === null ? (
              <div className="mt-1.5 flex flex-wrap items-center gap-x-4">
                <ActionLibelle onClick={() => p.modifier(x.cle, { reference: '' })}>Ajouter une référence</ActionLibelle>
              </div>
            ) : (
              <Champ className="mt-2" label={`Référence du mode ${i + 1}`} maxLength={100} autoFocus placeholder="N° de transaction, chèque…" value={x.reference} onChange={(reference) => p.modifier(x.cle, { reference })} />
            ))}
            {avecAttente && peutAttendre(x.mode) && (
              <CaseACocher label="Pas encore arrivé" checked={x.attente} onChange={(attente) => p.modifier(x.cle, { attente })} />
            )}
          </li>
        ))}
        <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 bg-[#F3F6FB] px-3 py-2.5 first:rounded-t-xl last:rounded-b-xl dark:bg-[#151f35]">
          <Button size="small" startIcon={<Plus size={16} />} onClick={p.ajouter} disabled={p.lignes.length >= 8}>Ajouter un mode</Button>
          <span className="text-right text-sm" aria-live="polite">
            <span className="block text-gray-600 dark:text-gray-300">Total <strong className="tabular-nums text-gray-900 dark:text-gray-100">{money(p.total)}</strong></span>
            {p.max > 0 && !p.erreur && <span className="block text-xs text-gray-600 dark:text-gray-300">{reste > 0.5 ? <>Il restera {money(reste)}</> : 'Tout est payé'}</span>}
          </span>
        </li>
      </ul>
      {probleme && <p role="alert" className="mx-0.5 mt-1 text-[0.8rem] text-red-700 dark:text-red-400">{probleme}</p>}
    </div>
  )
}
