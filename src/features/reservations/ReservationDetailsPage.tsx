// src/features/reservations/ReservationDetailsPage.tsx
// Fiche d'une réservation : ce qui est réservé, pour qui, la facture et l'argent reçu.
import React, { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useMutation, useQuery } from '@tanstack/react-query'
import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import LinearProgress from '@mui/material/LinearProgress'
import {
  Pencil, CheckCircle2, CreditCard, FileDown, FileText, AlertTriangle, XCircle, Trash2, Users, StickyNote,
  MessageCircle, Receipt, ArrowRight, Ticket, ListChecks, Tag,
} from '../../ui/icons'
import { api } from '../../lib/axios'
import { cx, money } from '../../lib/helpers'
import { tauxTexte } from '../../lib/tva'
import { useToast } from '../../ui/Toasts'
import { Modal } from '../../ui/Modal'
import { ConfirmDialog } from '../../ui/ConfirmDialog'
import { LoadError } from '../../ui/LoadError'
import { Skeleton } from '../../ui/Skeleton'
import { ActionsMenu } from '../../ui/ActionsMenu'
import { EnteteFiche, LigneInfo, LignesInfos, SectionFiche, menuFiche } from '../../ui/Fiche'
import { Etat } from '../../ui/Liste'
import WhatsAppSendModal from '../../ui/WhatsAppSendModal'
import { useRole } from '../../hooks/useRole'
import { useAgency } from '../../hooks/useAgency'
import { fullName } from '../visas/visaShared'
import { TachesFiche, useAjoutTache } from '../taches/TachesFiche'
import { dateFr, modeLabel, ouvrirPdf, pluriel } from '../voyages/voyageShared'
import { LogoMode } from '../../ui/Logos'
import { EncaisserForm, jour, useRafraichirArgent } from '../factures/factureShared'
import { mouvements, payeDe } from '../factures/argent'
import { SuiviAgencePanel } from '../suivi/SuiviAgencePanel'
import PenaltyModal from './PenaltyModal'
import { SejourQuickForm } from './SejourQuickForm'
import { BilletForm } from './BilletForm'
import { StatutResa, estAnnulee, resumePrestation, typeDe, unTarifParPassager, useEnregistrerResa, voyageurs } from './reservationShared'
import { DossierBloc } from '../dossiers/dossierShared'
import { nomMembre } from '../../ui/Createur'
import { toastErreur } from '../../lib/erreurs'
import { useLectureSeule } from '../../ui/LectureSeule'
import { PrixAchatModal, venteDeReservation } from '../comptabilite/PrixAchat'

const CLASSES: Record<string, string> = { economique: 'Économique', business: 'Affaires', premiere: 'Première' }
const PENALITES: Record<string, string> = { annulation: 'Annulation', modification: 'Modification', no_show: 'Absence au départ', autre: 'Autre' }

/** Lignes « libellé / valeur » collées aux bords d'une section. */
function Lignes({ children }: { children: React.ReactNode }) {
  return <dl className="divide-y divide-[#052468]/[0.07] dark:divide-white/[0.07]">{children}</dl>
}

function Ligne({ label, children }: { label: string; children: React.ReactNode }) {
  if (children === null || children === undefined || children === '' || children === false) return null
  return (
    <div className="flex items-baseline justify-between gap-4 px-4 py-2.5 text-sm">
      <dt className="shrink-0 text-gray-500 dark:text-gray-400">{label}</dt>
      <dd className="min-w-0 break-words text-right font-medium text-gray-900 dark:text-gray-100">{children}</dd>
    </div>
  )
}

/** PNR des passagers d'un billet, sans doublon. */
const pnrsDes = (r: any): string[] => r.type !== 'billet_avion' ? [] : [...new Set<string>((Array.isArray(r.participants) ? r.participants : [])
  .filter((p: any) => p?.role === 'passenger').map((p: any) => String(p.pnr ?? '').trim().toUpperCase()).filter(Boolean))]

const periode = (debut?: string | null, fin?: string | null) => (debut ? (fin ? `Du ${dateFr(debut)} au ${dateFr(fin)}` : `À partir du ${dateFr(debut)}`) : null)

/** Ce qui est réservé, selon le type. */
function Prestation({ r }: { r: any }) {
  const t = String(r.type)
  const { label, Icone } = typeDe(t)
  const v = r.flight_details ?? r.flightDetails
  const h = r.hotel_details ?? r.hotelDetails
  const c = r.car_details ?? r.carDetails
  const a = r.assurance_details ?? r.assuranceDetails
  // Un seul PNR pour tous : en tête ; plusieurs : chacun à côté de son passager
  const pnrs = pnrsDes(r)
  const pnr = pnrs.length === 1 ? pnrs[0] : pnrs.length === 0 && v?.pnr ? String(v.pnr).toUpperCase() : null
  return (
    <SectionFiche titre={label} Icone={Icone} sansMarge actions={pnr ? <Etat ton="ciel">PNR {pnr}</Etat> : undefined}>
      {t === 'billet_avion' && (
        <>
          <div className="p-4 pb-2">
            {(v?.ville_depart || v?.ville_arrivee) ? (
              <div className="flex items-center gap-3 rounded-[10px] bg-[#F3F6FB] px-3 py-3 dark:bg-[#151f35]">
                <div className="min-w-0 flex-1 text-center">
                  <p className="truncate text-lg font-bold text-[var(--ut-navy)] dark:text-white">{v?.ville_depart || 'À préciser'}</p>
                  <p className="text-[13px] text-gray-500 dark:text-gray-400">{v?.date_depart ? dateFr(v.date_depart) : 'Date à préciser'}</p>
                </div>
                <ArrowRight size={20} className="shrink-0 text-[var(--ut-navy)] dark:text-[var(--ut-bleu)]" />
                <div className="min-w-0 flex-1 text-center">
                  <p className="truncate text-lg font-bold text-[var(--ut-navy)] dark:text-white">{v?.ville_arrivee || 'À préciser'}</p>
                  <p className="text-[13px] text-gray-500 dark:text-gray-400">{v?.date_arrivee ? dateFr(v.date_arrivee) : 'Date à préciser'}</p>
                </div>
              </div>
            ) : <p className="text-sm text-gray-500 dark:text-gray-400">Trajet non renseigné : complétez-le avec « Modifier ».</p>}
          </div>
          <Lignes>
            <Ligne label="Compagnie">{v?.compagnie}</Ligne>
            <Ligne label="Classe">{v?.classe ? CLASSES[v.classe] ?? v.classe : null}</Ligne>
          </Lignes>
        </>
      )}
      {t === 'hotel' && h && (
        <Lignes>
          <Ligne label="Hôtel">{h.etablissement}</Ligne>
          <Ligne label="Ville">{h.ville}</Ligne>
          <Ligne label="Séjour">{periode(h.date_arrivee, h.date_depart)}</Ligne>
          <Ligne label="Nuits">{h.nb_nuits ? String(h.nb_nuits) : null}</Ligne>
          <Ligne label="Chambres">{h.nb_chambres ? `${h.nb_chambres}${h.type_chambre ? `, ${h.type_chambre}` : ''}` : h.type_chambre}</Ligne>
          <Ligne label="Pension">{h.pension}</Ligne>
          <Ligne label="N° de confirmation">{h.numero_confirmation}</Ligne>
        </Lignes>
      )}
      {t === 'voiture' && c && (
        <Lignes>
          <Ligne label="Véhicule">{c.vehicule ? `${c.vehicule}${Number(c.nb_vehicules) > 1 ? `, ${c.nb_vehicules} véhicules` : ''}` : null}</Ligne>
          <Ligne label="Location">{periode(c.date_prise, c.date_restitution)}</Ligne>
          <Ligne label="Prise en charge">{c.lieu_prise}</Ligne>
          <Ligne label="Restitution">{c.lieu_restitution}</Ligne>
          <Ligne label="Chauffeur">{c.avec_chauffeur ? 'Oui' : 'Non'}</Ligne>
          <Ligne label="N° de confirmation">{c.numero_confirmation}</Ligne>
        </Lignes>
      )}
      {t === 'assurance' && (
        <Lignes>
          <Ligne label="Assurance">{a?.libelle}</Ligne>
          <Ligne label="Couverture">{periode(a?.date_debut, a?.date_fin)}</Ligne>
        </Lignes>
      )}
      {!['billet_avion', 'hotel', 'voiture', 'assurance'].includes(t) && (
        <Lignes><Ligne label="Service">{r.produit?.nom ?? r.forfait?.nom ?? resumePrestation(r)}</Ligne></Lignes>
      )}
    </SectionFiche>
  )
}

/** Factures du dossier, argent reçu et rendu, encaissement. */
function Argent({ r, onEncaisser, onFacturer, facturation, onPrixAchat }: {
  r: any; onEncaisser: (f: any) => void; onFacturer: () => void; facturation: boolean
  /** Responsables et comptable : renseigner ou corriger le prix d'achat seul. */
  onPrixAchat?: () => void
}) {
  const toast = useToast()
  // Les factures en brouillon (devis pas encore accepté) ne comptent pas : rien n'est dû
  const factures: any[] = (Array.isArray(r.factures) ? r.factures : []).filter((f: any) => f.statut !== 'annule' && f.statut !== 'brouillon')
    .sort((a: any, b: any) => (a.nature === 'penalite' ? 1 : 0) - (b.nature === 'penalite' ? 1 : 0) || a.id - b.id)
  const devis = r.statut === 'en_attente' && !factures.length
  const annulee = estAnnulee(r.statut)
  const total = factures.length ? factures.reduce((s, f) => s + (Number(f.montant_total) || 0), 0) : annulee ? 0 : Number(r.montant_total) || 0
  const paye = factures.reduce((s, f) => s + payeDe(f), 0)
  const reste = Math.max(0, total - paye)
  const pct = total > 0 ? Math.min(100, Math.floor((paye / total) * 100)) : 0
  const aRegler = factures.find((f) => (Number(f.montant_total) || 0) - payeDe(f) > 0.5)
  const lignes = mouvements(r)
  // Détail interne : achat et frais (billet, assurance), ou frais ajoutés à un séjour ; et la TVA de l'agence
  const achat = (['billet_avion', 'assurance'].includes(String(r.type)) && Number(r.montant_sous_total) > 0) || Number(r.montant_taxes) > 0 || !!r.achat_confirme_le
  const vente = venteDeReservation(r)
  const achatManque = !!onPrixAchat && vente.prix_achat === null
  const tva = Number(r.montant_tva) || 0
  const libelleAchat = r.achat_confirme_le ? "Prix d'achat" : r.type === 'hotel' ? 'Prix du séjour' : r.type === 'voiture' ? 'Prix de la location' : "Prix d'achat"
  const pdf = (f: any) => ouvrirPdf(`/factures/${f.id}/pdf`).catch((e) => toast.push(toastErreur("La facture n'a pas pu être ouverte", e)))

  return (
    <SectionFiche titre="Facturation" Icone={CreditCard}>
      <div className="space-y-4">
        <LignesInfos className="tabular-nums">
          <LigneInfo label={annulee ? 'Reste dû (pénalités)' : devis ? 'Prix du devis' : 'Prix'} className="font-bold">{money(total)}</LigneInfo>
          <LigneInfo label="Encaissé" className="!text-emerald-700 dark:!text-emerald-300">{money(paye)}</LigneInfo>
          <LigneInfo label="Reste à payer" className={reste > 0.5 ? '!text-red-700 dark:!text-red-400' : '!text-gray-500'}>{money(reste)}</LigneInfo>
        </LignesInfos>
        {total > 0 && <LinearProgress variant="determinate" value={pct} color="success" aria-label={`Payé à ${pct} %`} sx={{ height: 6, borderRadius: 3 }} />}

        {(achat || r.fournisseur_nom || achatManque) && (
          <dl className="space-y-1 rounded-[10px] bg-[#F3F6FB] px-3 py-2.5 text-[13px] dark:bg-[#151f35]" aria-label="Détail interne, jamais montré au client">
            {r.fournisseur_nom && <div className="flex justify-between gap-2 text-gray-600 dark:text-gray-300"><dt>Fournisseur</dt><dd className="min-w-0 break-words text-right font-medium text-gray-800 dark:text-gray-100">{r.fournisseur_nom}</dd></div>}
            {achat && <>
              <div className="flex justify-between gap-2 text-gray-600 dark:text-gray-300"><dt>{libelleAchat}</dt><dd className="tabular-nums">{money(r.montant_sous_total)}</dd></div>
              <div className="flex justify-between gap-2 text-gray-600 dark:text-gray-300"><dt>Frais de l'agence</dt><dd className="font-semibold tabular-nums text-emerald-700 dark:text-emerald-300">{money(r.montant_taxes)}</dd></div>
            </>}
            {tva > 0 && <div className="flex justify-between gap-2 text-gray-600 dark:text-gray-300"><dt>TVA {r.tva_taux ? tauxTexte(r.tva_taux) : ''} des frais</dt><dd className="tabular-nums">{money(tva)}</dd></div>}
            <p className="text-gray-500 dark:text-gray-400">{tva > 0 ? "Interne : le client voit le prix et la TVA, jamais le prix d'achat ni les frais." : 'Interne : le client ne voit que le prix.'}</p>
            {onPrixAchat && (
              <div className="flex flex-wrap items-center justify-between gap-x-3 pt-1">
                {achatManque && <span className="font-medium text-[var(--ut-orange-texte)]">Prix d'achat non renseigné</span>}
                <Button size="small" onClick={onPrixAchat} startIcon={<Tag size={16} />} sx={{ ml: 'auto' }}>{achatManque ? 'Renseigner' : "Corriger le prix d'achat"}</Button>
              </div>
            )}
          </dl>
        )}

        {factures.length > 0 && (
          <ul className="space-y-1">
            {factures.map((f) => (
              <li key={f.id} className="flex items-center justify-between gap-2 text-sm">
                <Link to={`/factures?voir=${f.id}`} className="min-w-0 truncate font-semibold text-[var(--ut-navy)] hover:underline dark:text-[var(--ut-bleu)]">
                  {f.numero}{f.nature === 'penalite' ? ' (pénalité)' : ''}{f.statut === 'brouillon' ? ', brouillon' : ''}
                </Link>
                <Button size="small" onClick={() => pdf(f)} startIcon={<FileDown size={16} />} aria-label={`Ouvrir la facture ${f.numero}`} sx={{ flexShrink: 0 }}>PDF</Button>
              </li>
            ))}
          </ul>
        )}

        {lignes.length > 0 && (
          <ul className="divide-y divide-[#052468]/[0.07] text-[13px] dark:divide-white/[0.07]">
            {lignes.map((p: any) => {
              const recu = !p.statut || p.statut === 'recu'
              const rendu = Number(p.montant) < 0
              return (
                <li key={p.id} className="flex items-center justify-between gap-2 py-2">
                  <span className="flex min-w-0 items-center gap-2 text-gray-600 dark:text-gray-300">
                    <LogoMode mode={p.mode_paiement} taille={18} />
                    <span className="min-w-0">{[
                      jour(p.date_paiement ?? p.created_at) || 'Date non précisée',
                      rendu ? (p.mode_paiement === 'avoir' ? 'mis en avoir' : `rendu en ${modeLabel(String(p.mode_paiement))}`) : modeLabel(String(p.mode_paiement ?? 'Mode non précisé')),
                      p.reference,
                      !recu ? (p.statut === 'en_attente' ? 'en attente' : 'annulé') : null,
                    ].filter(Boolean).join(', ')}</span>
                  </span>
                  <span className={cx('shrink-0 font-semibold tabular-nums', !recu ? 'text-gray-500 line-through' : rendu ? 'text-red-700 dark:text-red-400' : 'text-gray-900 dark:text-gray-100')}>{money(p.montant)}</span>
                </li>
              )
            })}
          </ul>
        )}

        {devis ? (
          <p className="text-[13px] text-gray-500 dark:text-gray-400">Rien n'est dû tant que le client n'a pas accepté. Confirmez le devis pour émettre la facture et encaisser.</p>
        ) : aRegler ? (
          <Button variant="contained" color="primary" fullWidth onClick={() => onEncaisser(aRegler)} startIcon={<CreditCard size={18} />} sx={{ minHeight: 44 }}>Encaisser un paiement</Button>
        ) : !factures.length && !annulee && Number(r.montant_total) > 0 ? (
          <div className="space-y-2">
            <p className="text-[13px] text-gray-500 dark:text-gray-400">Aucune facture : elle n'entre pas encore dans le reste à encaisser.</p>
            <Button variant="contained" fullWidth onClick={onFacturer} disabled={facturation} sx={{ minHeight: 44 }}
              startIcon={facturation ? <CircularProgress size={16} color="inherit" /> : <Receipt size={18} />}>
              {r.statut === 'en_attente' ? 'Préparer la facture' : 'Facturer'}
            </Button>
          </div>
        ) : null}
      </div>
    </SectionFiche>
  )
}

export default function ReservationDetailsPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const toast = useToast()
  const rafraichir = useRafraichirArgent()
  const { isAdmin, peutFinances } = useRole()
  const [prixAchat, setPrixAchat] = useState(false)
  const lecture = useLectureSeule()
  const { agency } = useAgency()
  const [modif, setModif] = useState<false | 'tout' | 'tarifs'>(false)
  const [fenetre, setFenetre] = useState<'penalite' | 'annuler' | 'supprimer' | 'whatsapp' | null>(null)
  const [encaisser, setEncaisser] = useState<any | null>(null)
  const ajoutTache = useAjoutTache()

  const q = useQuery({
    queryKey: ['reservation', Number(id)],
    queryFn: async () => { const { data } = await api.get(`/reservations/${id}`); return data?.data ?? data },
    enabled: !!id,
    staleTime: 10_000,
  })
  const r = q.data

  const enregistrer = useEnregistrerResa()
  const mConfirmer = useMutation({
    mutationFn: () => api.post(`/reservations/${id}/confirmer`),
    onSuccess: () => { rafraichir(); toast.push({ title: 'Réservation confirmée, facture émise', tone: 'success' }) },
    onError: (e) => toast.push(toastErreur("La réservation n'a pas pu être confirmée", e)),
  })
  const mFacturer = useMutation({
    mutationFn: () => api.post(`/reservations/${id}/factures`, {}),
    onSuccess: () => { rafraichir(); toast.push({ title: 'Facture créée', tone: 'success' }) },
    onError: (e) => toast.push(toastErreur("La facture n'a pas pu être créée", e)),
  })
  const mSupprimer = useMutation({
    mutationFn: () => api.delete(`/reservations/${id}`),
    onSuccess: () => { rafraichir(); toast.push({ title: 'Réservation supprimée', tone: 'success' }); navigate('/reservations') },
    onError: (e) => toast.push(toastErreur("La réservation n'a pas pu être supprimée", e)),
  })

  if (q.isError) {
    const absente = (q.error as any)?.response?.status === 404
    return <div className="space-y-4">{absente ? <p className="text-sm text-gray-600 dark:text-gray-300">Cette réservation n'existe pas ou a été supprimée.</p> : <LoadError what="la réservation" erreur={q.error} onRetry={() => q.refetch()} />}</div>
  }
  if (q.isLoading || !r) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-64" />
        <div className="grid lg:grid-cols-3 gap-4"><Skeleton className="h-56 lg:col-span-2" /><Skeleton className="h-56" /></div>
      </div>
    )
  }

  const type = typeDe(r.type)
  const annulee = estAnnulee(r.statut)
  const client = r.client
  const sejour = r.type === 'hotel' || r.type === 'voiture'
  const modifiable = !lecture && !annulee && (sejour || r.type === 'billet_avion' || r.type === 'assurance')
  const paiementRecu = (Array.isArray(r.factures) ? r.factures : []).some((f: any) => (f.paiements ?? []).some((p: any) => p.statut !== 'annule'))
  const gens = voyageurs(r)
  const tarifs = unTarifParPassager(r)
  const tarifsModifiables = modifiable && r.type === 'billet_avion' && gens.length > 1
  const penalites: any[] = Array.isArray(r.penalites) ? r.penalites : []
  const resume = resumePrestation(r)
  const facturesActives: any[] = (Array.isArray(r.factures) ? r.factures : []).filter((f: any) => f.statut !== 'annule' && f.statut !== 'brouillon')
  const pdfDevis = () => ouvrirPdf(`/reservations/${r.id}/devis-pdf`).catch((e) => toast.push(toastErreur("Le devis n'a pas pu être ouvert", e)))

  // Bon d'échange à remettre à l'hôtel ou au loueur, une fois la réservation confirmée
  const avecBon = sejour && r.statut === 'confirmee'
  const pdfBon = () => ouvrirPdf(`/reservations/${r.id}/bon`).catch((e) => toast.push(toastErreur("Le bon d'échange n'a pas pu être ouvert", e)))

  const sujetTache = { type: 'reservation' as const, id: Number(r.id), client: client?.id ? { id: Number(client.id), label: fullName(client) } : null }
  const menu = [
    ...(avecBon ? [{ label: "Bon d'échange (PDF)", icon: <Ticket size={15} />, onClick: pdfBon }] : []),
    { label: 'Devis (PDF)', icon: <FileText size={15} />, onClick: pdfDevis },
    ...(client?.telephone || client?.id ? [{ label: 'Écrire au client', icon: <MessageCircle size={15} />, onClick: () => setFenetre('whatsapp') }] : []),
    { label: 'Ajouter une tâche', icon: <ListChecks size={15} />, onClick: () => ajoutTache.ouvrir(sujetTache) },
    ...(client?.id ? [{ label: 'Autres réservations du client', icon: <Users size={15} />, onClick: () => navigate(`/reservations?client_id=${client.id}&client_label=${encodeURIComponent(fullName(client))}`) }] : []),
    ...(!annulee ? [
      { label: 'Facturer une pénalité', icon: <AlertTriangle size={15} />, onClick: () => setFenetre('penalite') },
      ...(lecture ? [] : [{ label: 'Annuler la réservation', icon: <XCircle size={15} />, onClick: () => setFenetre('annuler') }]),
    ] : []),
    ...(isAdmin && !paiementRecu ? [{ label: 'Supprimer', icon: <Trash2 size={15} />, tone: 'danger' as const, onClick: () => setFenetre('supprimer') }] : []),
  ]

  return (
    <div className="space-y-4">
      {/* En-tête */}
      <div className="space-y-3">
        <EnteteFiche niveau={1} Icone={type.Icone}
          titre={<span className="inline-flex flex-wrap items-center gap-2 break-all">{r.reference || `Réservation ${r.id}`}<StatutResa statut={r.statut} /></span>}
          sousTitre={(
            <>
              {client ? <Link to={`/clients?voir=${client.id}`} className="hover:underline">{fullName(client) || client.nom}</Link> : 'Client supprimé'}
              {', '}{type.label}{resume ? `, ${resume}` : ''}{r.createur ? `, créée par ${nomMembre(r.createur)}` : ''}
              <DossierBloc type="reservation" id={r.id} clientId={client?.id ?? r.client_id} dossier={r.dossier} className="mt-1" />
            </>
          )}
          actions={(
            <>
              {r.statut === 'en_attente' && !lecture && (
                <Button variant="contained" color="primary" onClick={() => mConfirmer.mutate()} disabled={mConfirmer.isPending} sx={{ minHeight: 40 }}
                  startIcon={mConfirmer.isPending ? <CircularProgress size={16} color="inherit" /> : <CheckCircle2 size={18} />}>
                  Confirmer
                </Button>
              )}
              {modifiable && <Button variant="contained" onClick={() => setModif('tout')} startIcon={<Pencil size={18} />} sx={{ minHeight: 40 }}>Modifier</Button>}
              <ActionsMenu items={menu} label="Plus d'actions" buttonClassName={menuFiche} />
            </>
          )} />
      </div>

      {r.statut === 'en_attente' && (
        <Alert severity="info" role="status" sx={{ borderRadius: '10px' }}>
          Devis en attente : confirmez quand le client accepte. La facture est émise à la confirmation.
        </Alert>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-4 min-w-0">
          <TachesFiche sujet={sujetTache} />
          {ajoutTache.fenetre}
          <Prestation r={r} />

          <SectionFiche titre={r.type === 'billet_avion' ? 'Passagers' : r.type === 'assurance' ? 'Assuré' : 'Bénéficiaires'} Icone={Users} sansMarge={gens.length > 0}
            actions={(
              <span className="flex items-center justify-end gap-x-3">
                <span className={cx('text-[13px] text-gray-500 dark:text-gray-400', tarifsModifiables && 'hidden sm:inline')}>{pluriel(Math.max(gens.length, Number(r.nombre_personnes) || 0), 'personne')}</span>
                {tarifsModifiables && (
                  <Button size="small" onClick={() => setModif('tarifs')} startIcon={<Pencil size={16} />}>Modifier les tarifs</Button>
                )}
              </span>
            )}>
            {gens.length ? (
              <ul className="divide-y divide-[#052468]/[0.07] dark:divide-white/[0.07]">
                {gens.map((p, i) => (
                  <li key={p.id ?? i} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-4 py-2.5 text-sm">
                    <span className="min-w-0 flex-1 break-words font-medium text-gray-900 dark:text-gray-100">{[p.prenom, p.nom].filter(Boolean).join(' ')}</span>
                    {p.passport && <span className="shrink-0 text-[13px] text-gray-500 dark:text-gray-400">Passeport {p.passport}</span>}
                    {pnrsDes(r).length > 1 && p.pnr && <Etat ton="ciel">PNR {String(p.pnr).toUpperCase()}</Etat>}
                    {tarifs && (
                      <span className="w-full text-[13px] tabular-nums text-gray-500 dark:text-gray-400 sm:w-auto sm:min-w-[15rem] sm:text-right">
                        <b className="font-semibold text-gray-900 dark:text-gray-100">{money(Number(p.prix_achat) + Number(p.frais ?? 0))}</b>
                        <span className="sm:block">{' '}(achat {money(p.prix_achat)}, frais {money(p.frais ?? 0)})</span>
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            ) : <p className="text-sm text-gray-500 dark:text-gray-400">{sejour ? 'Noms non renseignés : ajoutez-les avec « Modifier ».' : `Le client : ${fullName(client) || 'nom non renseigné'}.`}</p>}
          </SectionFiche>

          {penalites.length > 0 && (
            <SectionFiche titre="Pénalités" Icone={AlertTriangle}>
              <ul className="space-y-2 text-sm">
                {penalites.map((p) => (
                  <li key={p.id} className="rounded-[10px] border border-[#F07A1C]/30 bg-[#F07A1C]/[0.05] px-3 py-2.5">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <span className="font-semibold text-gray-900 dark:text-gray-100">{PENALITES[p.type] ?? p.type}</span>
                      <span className="font-bold tabular-nums text-[var(--ut-orange-texte)] dark:text-[#fdba74]">{money(p.montant)}</span>
                    </div>
                    {p.motif && <p className="mt-0.5 text-[13px] text-gray-600 dark:text-gray-300">{p.motif}</p>}
                    <p className="mt-0.5 text-[13px] text-gray-500 dark:text-gray-400">
                      {[
                        jour(p.imposed_at ?? p.created_at),
                        p.imposed_by ? `par ${fullName(p.imposed_by)}` : null,
                        p.facture ? `facture ${p.facture.numero}` : null,
                        p.avoir ? `avoir de ${money(p.avoir.montant)}` : null,
                      ].filter(Boolean).join(', ')}
                    </p>
                  </li>
                ))}
              </ul>
            </SectionFiche>
          )}

          {r.notes && (
            <SectionFiche titre="Notes internes" Icone={StickyNote}>
              <p className="whitespace-pre-line text-sm text-gray-700 dark:text-gray-300">{r.notes}</p>
            </SectionFiche>
          )}
        </div>

        <div className="space-y-4 min-w-0">
          <Argent r={r} onEncaisser={setEncaisser} onFacturer={() => mFacturer.mutate()} facturation={mFacturer.isPending}
            onPrixAchat={peutFinances && !annulee && Number(r.montant_total) > 0 ? () => setPrixAchat(true) : undefined} />
          <SuiviAgencePanel type="reservation" id={Number(r.id)} onPaiement={rafraichir} />
          <p className="px-1 text-[13px] text-gray-500 dark:text-gray-400">Créée le {jour(r.created_at)}{r.updated_at && r.updated_at !== r.created_at ? `, modifiée le ${jour(r.updated_at)}` : ''}.</p>
        </div>
      </div>

      <Modal open={!!modif} onClose={() => setModif(false)} title={`Modifier ${r.reference ?? 'la réservation'}`} widthClass="max-w-5xl">
        {modif && (sejour ? (
          <SejourQuickForm kind={r.type} defaultValues={r} submitting={enregistrer.isPending} onCancel={() => setModif(false)}
            onSubmit={(payload) => enregistrer.mutate({ payload, id: r.id }, { onSuccess: () => setModif(false) })} />
        ) : (
          <BilletForm kind={r.type} defaultValues={r} surLesTarifs={modif === 'tarifs'} submitting={enregistrer.isPending} onCancel={() => setModif(false)}
            onSubmit={(payload) => enregistrer.mutate({ payload, id: r.id }, { onSuccess: () => setModif(false) })} />
        ))}
      </Modal>

      <Modal open={!!encaisser} onClose={() => setEncaisser(null)} title="Encaisser" widthClass="max-w-md">
        {encaisser && (
          <EncaisserForm
            facture={{ id: encaisser.id, numero: encaisser.numero, reste: Math.max(0, (Number(encaisser.montant_total) || 0) - payeDe(encaisser)), client: client ? { id: client.id, nom: fullName(client) || client.nom, prenom: client.prenom, telephone: client.telephone } : null }}
            onDone={() => setEncaisser(null)} onCancel={() => setEncaisser(null)} />
        )}
      </Modal>

      <PrixAchatModal vente={prixAchat ? venteDeReservation(r) : null} onClose={() => setPrixAchat(false)} />

      <PenaltyModal open={fenetre === 'penalite'} onClose={() => setFenetre(null)} reservation={r} withCancel={false} onSuccess={rafraichir} />
      <PenaltyModal open={fenetre === 'annuler'} onClose={() => setFenetre(null)} reservation={r} withCancel onSuccess={rafraichir} />

      <ConfirmDialog
        open={fenetre === 'supprimer'}
        title="Supprimer cette réservation ?"
        message="Elle disparaît de la liste et sa facture est annulée. Pour un dossier déjà payé, utilisez « Annuler la réservation »."
        onCancel={() => setFenetre(null)}
        onConfirm={() => { setFenetre(null); mSupprimer.mutate() }}
      />

      {client && (
        <WhatsAppSendModal
          open={fenetre === 'whatsapp'}
          onClose={() => setFenetre(null)}
          defaultTemplate={r.statut === 'confirmee' ? 'reservationConfirmed' : 'devis'}
          context={{
            client: { id: client.id ?? null, prenom: client.prenom ?? null, nom: client.nom ?? null, telephone: client.telephone ?? null, email: client.email },
            reservation: { reference: r.reference, type: r.type, montant_total: r.montant_total, devise: r.devise, statut: r.statut },
            facture: facturesActives[0] ? { numero: facturesActives[0].numero, montant_total: Number(facturesActives[0].montant_total), devise: r.devise, remaining: Math.max(0, (Number(facturesActives[0].montant_total) || 0) - payeDe(facturesActives[0])) } : undefined,
            montantRecu: facturesActives.reduce((t: number, f: any) => t + payeDe(f), 0),
            agencyName: agency?.name,
            agencyPhone: agency?.phone ?? undefined,
          }}
          dossier={{ type: 'reservation', id: r.id }}
          allowedTemplates={['reservationConfirmed', 'devis', ...(facturesActives[0] ? ['factureEnvoi' as const] : []), 'paymentReceived', 'custom']}
          pieces={[
            ...(avecBon ? [{ type: 'bon_reservation' as const, id: r.id, label: `Bon d'échange ${r.reference}` }] : []),
            { type: 'devis', id: r.id, label: `Devis ${r.reference}` },
            ...facturesActives.map((f: any) => ({ type: 'facture' as const, id: f.id, label: `Facture ${f.numero}` })),
          ]}
        />
      )}
    </div>
  )
}
