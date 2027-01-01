// src/features/comptabilite/PrixAchat.tsx
// Le prix d'achat d'une vente, renseigné ou corrigé après coup par le comptable ou un
// responsable. Le prix payé par le client ne change pas : seul bouge ce qui reste à l'agence.
import React, { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { Tag } from '../../ui/icons'
import { ChampMontant, ErreurFormulaire, PiedFormulaire } from '../../ui/Champs'
import { LigneInfo, LignesInfos } from '../../ui/Fiche'
import { Modal } from '../../ui/Modal'
import { useToast } from '../../ui/Toasts'
import { api } from '../../lib/axios'
import { phraseErreur } from '../../lib/erreurs'
import { money } from '../../lib/helpers'
import { useRafraichirArgent } from '../factures/factureShared'
import { fullName, type DemandeVisa } from '../visas/visaShared'

export type PassagerAchat = { id: number; nom: string; prix_achat: number; prix: number }
export type VenteAchat = {
  kind: 'reservation' | 'visa'
  id: number
  reference: string
  client: string
  /** Prix payé par le client. */
  prix: number
  /** null : pas encore connu. Pour un visa, prix d'un demandeur. */
  prix_achat: number | null
  /** Demandeurs d'un visa ; 1 pour une réservation. */
  nombre: number
  /** TVA prise sur les frais de l'agence, en % ; 0 sans TVA. */
  tva_taux: number
  /** Billet dont chaque passager a son tarif. */
  passagers: PassagerAchat[]
}

/** La vente d'une réservation, telle que la fiche la reçoit de l'API. */
export function venteDeReservation(r: any): VenteAchat {
  const achat = Number(r.montant_sous_total) || 0
  const prix = Number(r.montant_total) || 0
  const connu = !!r.achat_confirme_le || Number(r.montant_taxes) > 0 || (achat > 0 && Math.abs(achat - prix) >= 1)
  const gens: any[] = r.type === 'billet_avion' ? (Array.isArray(r.participants) ? r.participants : []).filter((p: any) => p?.role === 'passenger') : []
  const parPassager = gens.length > 1 && gens.every((p) => p.prix_achat != null)
  return {
    kind: 'reservation', id: Number(r.id), reference: String(r.reference ?? `Réservation ${r.id}`),
    client: [r.client?.prenom, r.client?.nom].filter(Boolean).join(' '), prix, prix_achat: connu ? achat : null, nombre: 1, tva_taux: Number(r.tva_taux) || 0,
    passagers: parPassager ? gens.map((p) => ({
      id: Number(p.id), nom: [p.prenom, p.nom].filter(Boolean).join(' '), prix_achat: Number(p.prix_achat),
      prix: Number(p.prix_achat) + (Number(p.frais) || 0) * (1 + (Number(r.tva_taux) || 0) / 100),
    })) : [],
  }
}

/** Demande de visa : le prix d'achat d'un demandeur est ses frais consulaires. */
export function venteDeVisa(d: DemandeVisa): VenteAchat {
  const connu = !!d.achat_confirme_le || Number(d.frais_service) > 0
  return {
    kind: 'visa', id: d.id, reference: d.reference ?? `Demande ${d.id}`, client: fullName(d.client), prix: Number(d.montant_total) || 0,
    prix_achat: connu ? Number(d.frais_consulaires) || 0 : null, nombre: Math.max(1, (d.demandeurs ?? []).length), tva_taux: Number(d.tva_taux) || 0, passagers: [],
  }
}

const adresse = (v: Pick<VenteAchat, 'kind' | 'id'>) => `/${v.kind === 'visa' ? 'demandes-visa' : 'reservations'}/${v.id}/prix-achat`

/** Enregistre un prix d'achat ; la réponse dit ce qui reste à l'agence. */
export function useEnregistrerPrixAchat() {
  const rafraichir = useRafraichirArgent()
  const toast = useToast()
  return useMutation({
    mutationFn: async ({ v, corps }: { v: Pick<VenteAchat, 'kind' | 'id'>; corps: object }) => (await api.patch(adresse(v), corps)).data as { frais: number; reference: string },
    onSuccess: (r) => {
      rafraichir()
      toast.push({ title: `Prix d'achat enregistré, ${r.reference}`, description: `Il reste ${money(r.frais)} à l'agence.`, tone: 'success' })
    },
  })
}

/** Ce qui reste à l'agence une fois l'achat payé, et la TVA prise dessus. */
export function resteAgence(prix: number, achat: number, taux: number) {
  const reste = Math.max(0, prix - achat) / (1 + taux / 100)
  return { reste, tva: Math.max(0, prix - achat) - reste }
}

/** Ce qui manque ou dépasse, en une phrase ; vide si tout va bien. */
export function erreurAchat(achat: number | null, prix: number): string {
  if (achat === null) return "Indiquez le prix d'achat."
  if (achat > prix + 0.5) return `Il dépasse le prix payé par le client (${money(prix)}).`
  return ''
}

export function PrixAchatModal({ vente, onClose }: { vente: VenteAchat | null; onClose: () => void }) {
  return (
    <Modal open={!!vente} onClose={onClose} title="Prix d'achat" widthClass="max-w-lg">
      {vente && <PrixAchatForm key={`${vente.kind}-${vente.id}`} vente={vente} onClose={onClose} />}
    </Modal>
  )
}

function PrixAchatForm({ vente: v, onClose }: { vente: VenteAchat; onClose: () => void }) {
  const m = useEnregistrerPrixAchat()
  const parPassager = v.passagers.length > 0
  const [achat, setAchat] = useState<number | null>(v.prix_achat)
  const [achats, setAchats] = useState<Record<number, number | null>>(() => Object.fromEntries(v.passagers.map((p) => [p.id, p.prix_achat])))
  const [essai, setEssai] = useState(false)

  const prixUn = v.prix / Math.max(1, v.nombre)
  const erreurs = parPassager ? v.passagers.map((p) => erreurAchat(achats[p.id] ?? null, p.prix)) : [erreurAchat(achat, prixUn)]
  const invalide = erreurs.some(Boolean)
  const totalAchat = parPassager ? v.passagers.reduce((s, p) => s + (achats[p.id] ?? 0), 0) : (achat ?? 0) * v.nombre

  const { reste, tva } = resteAgence(v.prix, totalAchat, v.tva_taux)

  const enregistrer = () => {
    setEssai(true)
    if (invalide || m.isPending) return
    m.mutate({ v, corps: parPassager ? { passagers: v.passagers.map((p) => ({ id: p.id, prix_achat: achats[p.id] })) } : { prix_achat: achat } }, { onSuccess: onClose })
  }

  return (
    <form noValidate onSubmit={(e) => { e.preventDefault(); enregistrer() }}>
      <div className="space-y-4">
        <p className="text-sm text-gray-700 dark:text-gray-200">
          {v.client || 'Client supprimé'}, {v.reference}. Le client paie {money(v.prix)} : ce prix ne change pas{v.tva_taux > 0 ? '. Sur sa facture, seule la TVA est recalculée.' : ', sa facture non plus.'}
        </p>
        {parPassager ? v.passagers.map((p, i) => (
          <ChampMontant key={p.id} label={`${p.nom || `Passager ${i + 1}`}, paie ${money(p.prix)}`} requis Icone={Tag} autoFocus={i === 0}
            value={achats[p.id] ?? null} onChange={(n) => setAchats((a) => ({ ...a, [p.id]: n }))} erreur={(essai || (achats[p.id] ?? 0) > p.prix) && erreurs[i]} />
        )) : (
          <ChampMontant label={v.nombre > 1 ? `Prix d'achat pour un demandeur (${v.nombre} demandeurs)` : "Prix d'achat"} requis Icone={Tag} autoFocus
            value={achat} onChange={setAchat} erreur={(essai || (achat ?? 0) > prixUn) && erreurs[0]}
            aide={v.nombre > 1 ? `Chaque demandeur paie ${money(prixUn)}.` : "Ce que l'agence a payé au fournisseur. Mettez 0 si elle n'a rien acheté."} />
        )}
        {!invalide && (
          <LignesInfos className="tabular-nums">
            <LigneInfo label="Total des achats">{money(totalAchat)}</LigneInfo>
            {tva > 0 && <LigneInfo label="TVA à reverser">{money(tva)}</LigneInfo>}
            <LigneInfo label="Reste à l'agence" className="font-bold !text-emerald-700 dark:!text-emerald-300">{money(reste)}</LigneInfo>
          </LignesInfos>
        )}
        <ErreurFormulaire>{m.isError ? phraseErreur(m.error, "Le prix d'achat n'a pas pu être enregistré.") : ''}</ErreurFormulaire>
      </div>
      <PiedFormulaire onAnnuler={onClose} enCours={m.isPending} />
    </form>
  )
}
