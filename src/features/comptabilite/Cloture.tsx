// src/features/comptabilite/Cloture.tsx
// Clôturer un mois vérifié : ses ventes, ses paiements et ses dépenses ne se modifient plus.
// Le rouvrir demande un motif et reste aux responsables.
import React, { useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery } from '@tanstack/react-query'
import Alert from '@mui/material/Alert'
import { Lock, RotateCcw, StickyNote } from '../../ui/icons'
import { CaseACocher, Champ, ErreurFormulaire, PiedFormulaire } from '../../ui/Champs'
import { LigneInfo, LignesInfos } from '../../ui/Fiche'
import { LoadError } from '../../ui/LoadError'
import { Skeleton } from '../../ui/Skeleton'
import { useToast } from '../../ui/Toasts'
import { api } from '../../lib/axios'
import { phraseErreur } from '../../lib/erreurs'
import { cx, money } from '../../lib/helpers'
import { useRafraichirArgent } from '../factures/factureShared'
import { pluriel } from '../voyages/voyageShared'
import { deMois, finDuMois, listeMois, nomMois, type MoisCompta } from './comptaShared'

type AVerifier = { sans_facture: number; sans_prix_achat: number; depenses_a_regler: { nombre: number; montant: number }; ouverts_avant: string[] }

const lien = 'font-semibold text-[var(--ut-navy)] hover:underline dark:text-[var(--ut-bleu)]'

export function CloturerMois({ m, onClose, onPrixAchat }: { m: MoisCompta; onClose: () => void; onPrixAchat: () => void }) {
  const toast = useToast()
  const rafraichir = useRafraichirArgent()
  const [avecPrecedents, setAvecPrecedents] = useState(false)
  const q = useQuery({
    queryKey: ['rapports', 'avant-cloture', m.mois],
    queryFn: async () => (await api.get(`/clotures/${m.mois}`)).data as AVerifier,
    staleTime: 0,
  })
  const c = useMutation({
    mutationFn: async () => (await api.post('/clotures', { mois: m.mois, avec_precedents: avecPrecedents })).data as { mois: string[] },
    onSuccess: (r) => {
      rafraichir()
      toast.push({ title: r.mois.length > 1 ? `${r.mois.length} mois clôturés` : `Mois ${deMois(m.mois)} clôturé`, tone: 'success' })
      onClose()
    },
  })
  const d = q.data
  const avant = d?.ouverts_avant ?? []
  const points: React.ReactNode[] = d ? [
    d.sans_facture > 0 && <><Link to="/factures/tri" className={lien}>{pluriel(d.sans_facture, 'vente')} sans facture</Link> : elles comptent dans les ventes, mais pas dans ce qui reste à encaisser.</>,
    d.sans_prix_achat > 0 && <><button type="button" onClick={onPrixAchat} className={lien}>{pluriel(d.sans_prix_achat, 'vente')} sans prix d'achat</button> : leur bénéfice est compté à zéro, et il ne pourra plus être complété après la clôture.</>,
    d.depenses_a_regler.nombre > 0 && <><Link to={`/depenses?statut=en_attente&du=${m.mois}-01&au=${finDuMois(m.mois)}`} className={lien}>{pluriel(d.depenses_a_regler.nombre, 'dépense')} à régler</Link> ({money(d.depenses_a_regler.montant)}) : vous pourrez encore les passer « Payée » après la clôture.</>,
  ].filter(Boolean) : []

  if (q.isError) return <LoadError what="les points à vérifier" erreur={q.error} onRetry={() => q.refetch()} />
  return (
    <form noValidate onSubmit={(e) => { e.preventDefault(); if (!c.isPending && d) c.mutate() }}>
      <div className="space-y-4">
        <p className="text-sm text-gray-700 dark:text-gray-200">
          Après la clôture, plus personne ne modifie une vente, un paiement ou une dépense {deMois(m.mois)}. Un responsable peut rouvrir le mois s'il reste une erreur.
        </p>
        <LignesInfos className="tabular-nums">
          <LigneInfo label="Ventes">{money(m.ventes)}</LigneInfo>
          <LigneInfo label="Achats">{money(m.achats)}</LigneInfo>
          <LigneInfo label="Charges">{money(m.charges)}</LigneInfo>
          <LigneInfo label="Résultat" className={cx('font-bold', m.resultat < 0 && '!text-red-700 dark:!text-red-400')}>{money(m.resultat)}</LigneInfo>
        </LignesInfos>
        {q.isLoading ? <Skeleton className="h-16 w-full" /> : points.length > 0 ? (
          <Alert severity="warning" sx={{ borderRadius: '10px' }}>
            <p className="font-semibold">À regarder avant de clôturer</p>
            <ul className="mt-1 list-disc space-y-1 pl-5">{points.map((p, i) => <li key={i}>{p}</li>)}</ul>
          </Alert>
        ) : <Alert severity="success" sx={{ borderRadius: '10px' }}>Toutes les ventes ont leur facture et leur prix d'achat, et toutes les dépenses sont réglées.</Alert>}
        {avant.length > 0 && (
          <CaseACocher label={`Clôturer aussi ${listeMois(avant)}`} checked={avecPrecedents} onChange={setAvecPrecedents}
            aide={avant.length > 1 ? 'Ces mois sont encore ouverts.' : 'Ce mois est encore ouvert.'} />
        )}
        <ErreurFormulaire>{c.isError ? phraseErreur(c.error, "Le mois n'a pas pu être clôturé.") : ''}</ErreurFormulaire>
      </div>
      <PiedFormulaire onAnnuler={onClose} enCours={c.isPending} desactive={!d} IconeAction={Lock}
        libelle={avecPrecedents ? `Clôturer ${avant.length + 1} mois` : `Clôturer ${nomMois(m.mois)}`} />
    </form>
  )
}

export function RouvrirMois({ m, onClose }: { m: MoisCompta; onClose: () => void }) {
  const toast = useToast()
  const rafraichir = useRafraichirArgent()
  const [motif, setMotif] = useState('')
  const [essai, setEssai] = useState(false)
  const manque = motif.trim().length < 3
  const c = useMutation({
    mutationFn: () => api.post(`/clotures/${m.mois}/rouvrir`, { motif: motif.trim() }),
    onSuccess: () => { rafraichir(); toast.push({ title: `Mois ${deMois(m.mois)} rouvert`, tone: 'success' }); onClose() },
  })
  return (
    <form noValidate onSubmit={(e) => { e.preventDefault(); setEssai(true); if (!manque && !c.isPending) c.mutate() }}>
      <div className="space-y-4">
        <p className="text-sm text-gray-700 dark:text-gray-200">
          Les ventes, les paiements et les dépenses {deMois(m.mois)} pourront de nouveau être modifiés. Les autres responsables et le comptable sont prévenus, avec votre motif.
        </p>
        <Champ label="Motif" requis Icone={StickyNote} lignes={2} maxLength={500} autoFocus value={motif} onChange={setMotif}
          placeholder="Ce qui doit être corrigé" erreur={essai && manque && 'Dites pourquoi ce mois est rouvert.'} />
        <ErreurFormulaire>{c.isError ? phraseErreur(c.error, "Le mois n'a pas pu être rouvert.") : ''}</ErreurFormulaire>
      </div>
      <PiedFormulaire onAnnuler={onClose} enCours={c.isPending} IconeAction={RotateCcw} libelle="Rouvrir le mois" />
    </form>
  )
}
