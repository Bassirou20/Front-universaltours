// src/features/reservations/reservationShared.tsx — types, statuts et résumés communs à la liste et à la fiche.
import React from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Plane, Hotel, Car, Shield, Stamp, PartyPopper, Package, ClipboardList, type IconComponent } from '../../ui/icons'
import { api } from '../../lib/axios'
import { cx } from '../../lib/helpers'
import { useToast } from '../../ui/Toasts'
import { auj } from '../voyages/voyageShared'
import { pastille, useRafraichirArgent } from '../factures/factureShared'
import { Etat, type TonEtat } from '../../ui/Liste'
import { causeErreur, toastErreur } from '../../lib/erreurs'

/**
 * Créer ou modifier une réservation, puis encaisser l'acompte saisi dans le formulaire.
 * Un acompte refusé (trop élevé, par exemple) est annoncé : il n'est jamais cru enregistré.
 */
export function useEnregistrerResa() {
  const toast = useToast()
  const qc = useQueryClient()
  const rafraichir = useRafraichirArgent()
  return useMutation({
    mutationFn: async ({ payload, id, devis = false }: { payload: Record<string, any>; id?: number; devis?: boolean }) => {
      const { acompte, ...corps } = payload
      const { data } = id ? await api.put(`/reservations/${id}`, corps) : await api.post('/reservations', devis ? { ...corps, as_devis: true } : corps)
      const r = data?.data ?? data
      const avecAcompte = Number(acompte?.montant) > 0 || acompte?.modes?.length > 0
      let refus: string | null = null
      if (avecAcompte && r?.id) {
        try {
          await api.post(`/reservations/${r.id}/encaisser`, {
            ...(acompte.modes?.length ? { modes: acompte.modes } : { montant: acompte.montant, mode_paiement: acompte.mode_paiement || 'especes', reference: acompte.reference || null }),
            date_paiement: auj(),
          })
        } catch (e) {
          refus = causeErreur(e)
        }
      }
      return { r, modif: !!id, devis, avecAcompte, refus }
    },
    onSuccess: ({ modif, devis, avecAcompte, refus }) => {
      rafraichir()
      qc.invalidateQueries({ queryKey: ['produits'] }) // un service hôtel ou voiture a pu entrer au catalogue
      toast.push({
        title: modif ? 'Réservation enregistrée' : devis ? 'Devis enregistré : confirmez-le quand le client accepte' : avecAcompte && !refus ? 'Réservation créée, acompte encaissé' : 'Réservation créée',
        tone: 'success',
      })
      if (refus) toast.push({ title: "La réservation est créée, mais pas l'acompte", description: `${refus} Enregistrez-le ensuite depuis la fiche de la réservation.`, tone: 'error' })
    },
    onError: (e) => toast.push(toastErreur("La réservation n'a pas pu être enregistrée", e)),
  })
}

export type TypeResa = 'billet_avion' | 'hotel' | 'voiture' | 'assurance' | 'evisa' | 'forfait' | 'evenement'

export const TYPES: Record<TypeResa, { label: string; Icone: IconComponent; teinte: string }> = {
  billet_avion: { label: "Billet d'avion", Icone: Plane, teinte: 'bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300' },
  hotel: { label: 'Hôtel', Icone: Hotel, teinte: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300' },
  voiture: { label: 'Voiture', Icone: Car, teinte: 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-200' },
  assurance: { label: 'Assurance', Icone: Shield, teinte: 'bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300' },
  evisa: { label: 'Visa', Icone: Stamp, teinte: 'bg-[#F07A1C]/10 text-[var(--ut-orange-texte)]' },
  forfait: { label: 'Forfait', Icone: Package, teinte: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300' },
  evenement: { label: 'Événement', Icone: PartyPopper, teinte: 'bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300' },
}
const AUTRE = { label: 'Réservation', Icone: ClipboardList, teinte: 'bg-gray-100 text-gray-600 dark:bg-white/10 dark:text-gray-300' }
export const typeDe = (t: unknown) => TYPES[String(t ?? '').toLowerCase() as TypeResa] ?? AUTRE

/** Types qu'on crée depuis « Nouvelle réservation » (les visas et voyages ont leur propre module). */
export const TYPES_CREATION: TypeResa[] = ['billet_avion', 'hotel', 'voiture', 'assurance']

const STATUTS: Record<string, [string, string]> = {
  confirmee: ['Confirmée', 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'],
  en_attente: ['En attente','bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-200'],
  annulee: ['Annulée', 'bg-gray-100 text-gray-600 dark:bg-white/10 dark:text-gray-300'],
  brouillon: ['Brouillon', 'bg-gray-100 text-gray-600 dark:bg-white/10 dark:text-gray-300'],
}
export const estAnnulee = (s: unknown) => String(s ?? '').startsWith('annul')
export function StatutResa({ statut, className }: { statut: unknown; className?: string }) {
  const [label, teinte] = STATUTS[estAnnulee(statut) ? 'annulee' : String(statut ?? '')] ?? [String(statut ?? '—'), STATUTS.brouillon[1]]
  return <span className={cx(pastille, teinte, className)}>{label}</span>
}
const TONS_RESA: Record<string, TonEtat> = { confirmee: 'vert', en_attente: 'ambre', annulee: 'gris', brouillon: 'gris' }
/** Statut dans les listes : un point et un mot, plus calme qu'une pastille à chaque ligne. */
export function StatutResaPoint({ statut, className }: { statut: unknown; className?: string }) {
  const cle = estAnnulee(statut) ? 'annulee' : String(statut ?? '')
  return <Etat ton={TONS_RESA[cle] ?? 'gris'} className={className}>{STATUTS[cle]?.[0] ?? String(statut ?? '—')}</Etat>
}

const court = (d?: string | null) => (d ? new Date(String(d).slice(0, 10) + 'T00:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }) : '')

/** Une ligne pour dire ce qui est réservé : « Dakar – Paris, Air Sénégal », « Terrou-Bi, 10 janv. – 13 janv., 3 nuits ». */
export function resumePrestation(r: any): string {
  const v = r?.flight_details ?? r?.flightDetails
  if (v && (v.ville_depart || v.ville_arrivee)) return [[v.ville_depart, v.ville_arrivee].filter(Boolean).join(' – '), v.compagnie].filter(Boolean).join(', ')
  const h = r?.hotel_details ?? r?.hotelDetails
  if (h) {
    const n = Number(h.nb_nuits || 0)
    return [h.etablissement, h.date_arrivee && `${court(h.date_arrivee)} – ${court(h.date_depart)}`, n ? `${n} nuit${n > 1 ? 's' : ''}` : null].filter(Boolean).join(', ')
  }
  const c = r?.car_details ?? r?.carDetails
  if (c) return [c.vehicule, c.date_prise && `${court(c.date_prise)} – ${court(c.date_restitution)}`, c.avec_chauffeur ? 'avec chauffeur' : null].filter(Boolean).join(', ')
  const a = r?.assurance_details ?? r?.assuranceDetails
  if (a?.libelle) return a.libelle
  return r?.produit?.nom ?? ''
}

/** Un billet dont chaque passager a son tarif, tant que leur somme est bien le prix de la vente (même règle que le serveur). */
export function unTarifParPassager(r: any): boolean {
  if (r?.type !== 'billet_avion') return false
  const gens = voyageurs(r).filter((p) => p.role === 'passenger')
  if (gens.length < 2 || gens.some((p) => p.prix_achat == null)) return false
  const somme = gens.reduce((s, p) => s + Number(p.prix_achat) + Number(p.frais ?? 0), 0)
  return Math.abs(somme - (Number(r.montant_total) - Number(r.montant_tva ?? 0))) < 0.5
}

/** Les voyageurs d'un dossier (passagers, assurés, occupants), sans doublon. */
export function voyageurs(r: any): Array<{ id?: number; nom: string; prenom?: string | null; passport?: string | null; role?: string | null; pnr?: string | null; prix_achat?: string | number | null; frais?: string | number | null }> {
  const l = Array.isArray(r?.participants) ? r.participants : []
  return l.filter((p: any) => p && (p.nom || p.prenom))
}
