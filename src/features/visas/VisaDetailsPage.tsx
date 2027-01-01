// src/features/visas/VisaDetailsPage.tsx
// Fiche d'une demande de visa : étapes du dossier, demandeurs (photo, passeport,
// décision), pièces, facture et encaissements.
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import Alert from '@mui/material/Alert'
import AlertTitle from '@mui/material/AlertTitle'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import IconButton from '@mui/material/IconButton'
import LinearProgress from '@mui/material/LinearProgress'
import Step from '@mui/material/Step'
import StepButton from '@mui/material/StepButton'
import Stepper from '@mui/material/Stepper'
import {
  Stamp, Pencil, Trash2, FileDown, Globe, Calendar, CalendarCheck, CreditCard,
  Check, Ban, Users, StickyNote, Clock, RotateCcw, Building2, ListChecks, Tag,
} from '../../ui/icons'
import { LienPlusieursModes, PlusieursModes, usePlusieursModes } from '../factures/PlusieursModes'
import { api } from '../../lib/axios'
import { money, formatDateShort, formatDateLong, cx } from '../../lib/helpers'
import { tauxTexte } from '../../lib/tva'
import { useToast } from '../../ui/Toasts'
import { Modal } from '../../ui/Modal'
import { ConfirmDialog } from '../../ui/ConfirmDialog'
import { LoadError } from '../../ui/LoadError'
import { Skeleton } from '../../ui/Skeleton'
import { ActionLibelle, Champ, ChampListe, ChampMontant } from '../../ui/Champs'
import { EnteteFiche, Info, InfosFiche, LigneInfo, LignesInfos, SectionFiche } from '../../ui/Fiche'
import { TachesFiche, useAjoutTache } from '../taches/TachesFiche'
import { DemandeVisaForm } from './DemandeVisaForm'
import { DemandeurCard } from './DemandeurCard'
import { VisaDocumentsPanel } from './VisaDocumentsPanel'
import { AnnulationDossier } from '../factures/AnnulationDossier'
import { useRafraichirArgent } from '../factures/factureShared'
import { modeLabel, useAvoirClient } from '../voyages/voyageShared'
import { LogoMode } from '../../ui/Logos'
import { SuiviAgencePanel } from '../suivi/SuiviAgencePanel'
import { useSaveDemandeVisa, visaKeys } from './visaApi'
import { DossierBloc } from '../dossiers/dossierShared'
import {
  STATUTS, StatutBadge, fullName, typeVisaLabel, decisionsSummary, downloadBlob, 
  type DemandeVisa, type VisaStatut,
} from './visaShared'
import { nomMembre } from '../../ui/Createur'
import { toastErreur } from '../../lib/erreurs'
import { useLectureSeule } from '../../ui/LectureSeule'
import { useRole } from '../../hooks/useRole'
import { PrixAchatModal, venteDeVisa } from '../comptabilite/PrixAchat'

const ETAPES = STATUTS.filter((s) => s.value !== 'annule')

function etapeDate(d: DemandeVisa, s: VisaStatut): string | null {
  return s === 'depose' ? d.date_depot : s === 'decide' ? d.date_decision : s === 'restitue' ? d.date_restitution : null
}

/** Étapes Material : une étape franchie porte une coche, un clic fait avancer (ou reculer) le dossier. */
function Etapes({ d, busy, onChange }: { d: DemandeVisa; busy: boolean; onChange: (s: VisaStatut) => void }) {
  const current = ETAPES.findIndex((e) => e.value === d.statut)
  const currentDate = current >= 0 ? etapeDate(d, ETAPES[current].value) : null
  return (
    <>
      <Stepper nonLinear alternativeLabel activeStep={current} aria-label="Étapes du dossier"
        sx={{ '& .MuiStepLabel-labelContainer': { display: { xs: 'none', sm: 'block' } }, '& .MuiStepLabel-label': { fontSize: '0.85rem', mt: '6px !important' } }}>
        {ETAPES.map((e, i) => {
          const date = etapeDate(d, e.value)
          return (
            <Step key={e.value} completed={i < current}>
              <StepButton onClick={() => onChange(e.value)} disabled={busy || i === current} title={i === current ? 'Étape actuelle' : `Passer à « ${e.label} »`}
                optional={date ? <span className="block text-center text-xs text-gray-500 dark:text-gray-400">{formatDateShort(date)}</span> : undefined}>
                {e.label}
              </StepButton>
            </Step>
          )
        })}
      </Stepper>
      {current >= 0 && (
        <p className="mt-3 text-center text-[13px] text-gray-600 dark:text-gray-300 sm:hidden" aria-hidden="true">
          Étape {current + 1} sur {ETAPES.length} : <span className="font-semibold text-[var(--ut-navy)] dark:text-[var(--ut-bleu)]">{ETAPES[current].label}</span>
          {currentDate ? `, le ${formatDateShort(currentDate)}` : ''}
          <span className="block text-gray-500 dark:text-gray-400">Touchez une étape pour faire avancer le dossier.</span>
        </p>
      )}
    </>
  )
}

function Encaissement({ d }: { d: DemandeVisa }) {
  const qc = useQueryClient()
  const rafraichir = useRafraichirArgent()
  const toast = useToast()
  const [open, setOpen] = useState(false)
  const [montant, setMontant] = useState(0)
  const [mode, setMode] = useState('especes')
  const [reference, setReference] = useState('')
  const total = Number(d.montant_total || 0)
  const paye = Number(d.paye || 0)
  const reste = Number(d.reste ?? Math.max(0, total - paye))
  const pct = total > 0 ? Math.min(100, Math.round((paye / total) * 100)) : 0
  const n = (d.demandeurs ?? []).length
  const { peutFinances } = useRole()
  const [prixAchat, setPrixAchat] = useState(false)
  const vente = venteDeVisa(d)
  const peutAcheter = peutFinances && d.statut !== 'annule' && total > 0
  // Avoir du client : proposé dès l'ouverture, jamais plus que ce qu'il a
  const a = useAvoirClient(d.client_id)
  const [plafonne, setPlafonne] = useState(false)
  if (mode === 'avoir' && !plafonne && !a.chargement) {
    setPlafonne(true)
    if (a.solde > 0) setMontant(Math.min(montant || Math.round(reste), reste, a.solde))
    else setMode('especes')
  }
  const avoirEnRoute = mode === 'avoir' && a.chargement
  const max = mode === 'avoir' && !a.chargement ? Math.min(reste, a.solde) : reste
  const trop = !avoirEnRoute && montant > max + 0.5
  const plusieurs = usePlusieursModes({ max: reste, avoir: a })
  const bloque = plusieurs.actif ? plusieurs.total <= 0 || !!plusieurs.erreur : montant <= 0 || trop || avoirEnRoute

  const m = useMutation({
    mutationFn: async () => (await api.post(`/demandes-visa/${d.id}/encaisser`, {
      ...(plusieurs.actif ? { modes: plusieurs.corps() } : { montant, mode_paiement: mode, reference: reference.trim() || null }), date_paiement: new Date().toISOString().slice(0, 10),
    })).data as DemandeVisa,
    onSuccess: (next) => {
      qc.setQueryData(visaKeys.one(d.id), next)
      qc.invalidateQueries({ queryKey: visaKeys.list })
      rafraichir()
      setOpen(false); setMontant(0); setReference(''); plusieurs.fermer()
      toast.push({ title: 'Paiement enregistré', tone: 'success' })
    },
    onError: (err) => toast.push(toastErreur("Le paiement n'a pas pu être enregistré", err)),
  })

  const pdf = async () => {
    if (!d.facture) return
    try {
      const res = await api.get(`/factures/${d.facture.id}/pdf`, { responseType: 'blob' })
      downloadBlob(res.data, `${d.facture.numero || `facture-${d.facture.id}`}.pdf`.replace(/[^\w\-.]+/g, '_'))
    } catch (err) {
      toast.push(toastErreur("Le document PDF n'a pas pu être ouvert", err))
    }
  }

  return (
    <SectionFiche titre="Facturation" Icone={CreditCard}
      actions={d.facture && <Button size="small" onClick={pdf} startIcon={<FileDown size={16} />} title="Télécharger la facture">{d.facture.numero}</Button>}>
      <div className="space-y-4">
        <p className="text-[13px] text-gray-500 dark:text-gray-400">
          {n} demandeur{n > 1 ? 's' : ''}, {money(d.frais_consulaires)} de frais consulaires et {money(d.frais_service)} de service par personne.
          {Number(d.montant_tva) > 0 && <> TVA{d.tva_taux ? ` ${tauxTexte(d.tva_taux)}` : ''} sur les frais de service : {money(d.montant_tva)}.</>}
        </p>
        {peutAcheter && (
          <div className="flex flex-wrap items-center justify-between gap-x-3 text-[13px]">
            {vente.prix_achat === null && <span className="font-medium text-[var(--ut-orange-texte)]">Prix d'achat non renseigné</span>}
            <Button size="small" onClick={() => setPrixAchat(true)} startIcon={<Tag size={16} />} sx={{ ml: 'auto' }}>{vente.prix_achat === null ? 'Renseigner' : "Corriger le prix d'achat"}</Button>
            <PrixAchatModal vente={prixAchat ? vente : null} onClose={() => setPrixAchat(false)} />
          </div>
        )}
        <LignesInfos className="tabular-nums">
          <LigneInfo label="Total" className="font-bold">{money(total)}</LigneInfo>
          <LigneInfo label="Encaissé" className="!text-emerald-700 dark:!text-emerald-300">{money(paye)}</LigneInfo>
          <LigneInfo label="Reste à payer" className={reste > 0 ? '!text-red-700 dark:!text-red-400' : '!text-gray-500'}>{money(reste)}</LigneInfo>
        </LignesInfos>
        <LinearProgress variant="determinate" value={pct} color="success" aria-label={`Payé à ${pct} %`} sx={{ height: 6, borderRadius: 3 }} />
        {!d.facture && d.statut !== 'annule' && total > 0 && (
          <p className="text-[13px] text-gray-500 dark:text-gray-400">
            Sans facture (visa importé) : il n'entre pas encore dans le reste à encaisser. Déjà payé ? Dites-le dans <Link to="/factures/tri" className="font-semibold underline">Ventes sans facture</Link>. Sinon, le premier paiement crée sa facture.
          </p>
        )}

        {(d.paiements ?? []).length > 0 && (
          <ul className="divide-y divide-[#052468]/[0.07] text-[13px] dark:divide-white/[0.07]">
            {(d.paiements ?? []).map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-2 py-2">
                <span className="flex min-w-0 items-center gap-2 text-gray-600 dark:text-gray-300">
                  <LogoMode mode={p.mode_paiement} taille={18} />
                  <span className="min-w-0">{[
                    p.date_paiement ? formatDateShort(p.date_paiement) : 'Date non précisée',
                    `${Number(p.montant) < 0 ? 'rendu en ' : ''}${modeLabel(String(p.mode_paiement ?? ''))}`,
                    p.reference,
                  ].filter(Boolean).join(', ')}</span>
                </span>
                <span className={cx('font-semibold tabular-nums', p.statut === 'recu' ? 'text-gray-900 dark:text-gray-100' : 'text-gray-500 line-through')}>{money(p.montant)}</span>
              </li>
            ))}
          </ul>
        )}

        {reste > 0 && d.statut !== 'annule' && (open ? (
          <form noValidate className="space-y-4 rounded-xl border border-[#052468]/[0.1] p-3 dark:border-white/[0.1]"
            onSubmit={(e) => { e.preventDefault(); if (!bloque && !m.isPending) m.mutate() }}>
            {plusieurs.actif ? <PlusieursModes p={plusieurs} /> : <>
            <ChampMontant label="Montant" requis autoFocus zeroVide value={montant} onChange={(v) => setMontant(v ?? 0)}
              actions={<ActionLibelle onClick={() => setMontant(Math.round(max))}>{mode === 'avoir' && max < reste ? "Tout l'avoir" : 'Tout le reste'}</ActionLibelle>}
              erreur={trop && (mode === 'avoir' ? `L'avoir disponible est de ${money(a.solde)}.` : 'Le montant dépasse le reste à payer.')} />
            <div className="grid grid-cols-2 gap-3">
              <ChampListe label="Mode" value={mode} onChange={(v) => { setMode(v); if (v === 'avoir') setPlafonne(false) }} options={a.options}
                aide={avoirEnRoute ? "Recherche de l'avoir du client…" : a.solde > 0 && mode !== 'avoir' ? `Ce client a ${money(a.solde)} d'avoir à utiliser.` : undefined} />
              <Champ label="Référence" placeholder="Facultatif" value={reference} onChange={setReference} />
            </div>
            <LienPlusieursModes p={plusieurs} montant={montant} mode={mode} />
            </>}
            <div className="grid grid-cols-2 gap-2">
              <Button variant="outlined" onClick={() => { setOpen(false); plusieurs.fermer() }} disabled={m.isPending} sx={{ minHeight: 42 }}>Annuler</Button>
              <Button type="submit" variant="contained" color="primary" disabled={m.isPending || bloque} sx={{ minHeight: 42 }}
                startIcon={m.isPending ? <CircularProgress size={16} color="inherit" /> : <Check size={18} />}>
                Enregistrer
              </Button>
            </div>
          </form>
        ) : (
          <Button variant="contained" color="primary" fullWidth onClick={() => setOpen(true)} startIcon={<CreditCard size={18} />} sx={{ minHeight: 44 }}>
            Encaisser un paiement
          </Button>
        ))}
      </div>
    </SectionFiche>
  )
}

export default function VisaDetailsPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const toast = useToast()
  const [editOpen, setEditOpen] = useState(false)
  const lecture = useLectureSeule()
  const [confirm, setConfirm] = useState<'delete' | 'cancel' | null>(null)

  const q = useQuery({
    queryKey: visaKeys.one(id ?? ''),
    queryFn: async () => (await api.get(`/demandes-visa/${id}`)).data as DemandeVisa,
    enabled: !!id,
  })
  const d = q.data

  const mStatut = useMutation({
    mutationFn: async (statut: VisaStatut) => (await api.patch(`/demandes-visa/${id}/statut`, { statut })).data as DemandeVisa,
    onSuccess: (next) => {
      qc.setQueryData(visaKeys.one(id ?? ''), next)
      qc.invalidateQueries({ queryKey: visaKeys.list })
      toast.push({ title: `Dossier : ${STATUTS.find((s) => s.value === next.statut)?.label ?? next.statut}`, tone: 'success' })
    },
    onError: (err) => toast.push(toastErreur("L'étape n'a pas pu être modifiée", err)),
  })

  const mDelete = useMutation({
    mutationFn: async () => { await api.delete(`/demandes-visa/${id}`) },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: visaKeys.list })
      toast.push({ title: 'Demande supprimée', tone: 'success' })
      navigate('/visas')
    },
    onError: (err) => toast.push(toastErreur("La demande de visa n'a pas pu être supprimée", err)),
  })

  const mSave = useSaveDemandeVisa(d?.id)
  const ajoutTache = useAjoutTache()


  if (q.isError) {
    const notFound = (q.error as any)?.response?.status === 404
    return (
      <div className="space-y-4">
        {notFound
          ? <p className="text-sm text-gray-600 dark:text-gray-300">Cette demande de visa n'existe pas ou a été supprimée.</p>
          : <LoadError what="la demande de visa" erreur={q.error} onRetry={() => q.refetch()} />}
      </div>
    )
  }
  if (q.isLoading || !d) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-16 w-full" />
        <div className="grid lg:grid-cols-3 gap-4"><Skeleton className="h-48 lg:col-span-2" /><Skeleton className="h-48" /></div>
      </div>
    )
  }

  const alertes = new Map((d.alertes ?? []).map((a) => [a.demandeur_id, a.message]))
  const paye = Number(d.paye || 0)
  const sujetTache = { type: 'visa' as const, id: d.id, client: d.client ? { id: d.client.id, label: fullName(d.client) } : null }

  return (
    <div className="space-y-4">
      {/* En-tête */}
      <div className="space-y-3">
        <EnteteFiche niveau={1} Icone={Stamp}
          titre={<span className="inline-flex flex-wrap items-center gap-2">{d.reference || `Demande ${d.id}`}<StatutBadge statut={d.statut} /></span>}
          sousTitre={(
            <>
              {d.client ? <Link to={`/clients?voir=${d.client.id}`} className="hover:underline">{fullName(d.client)}</Link> : 'Client supprimé'}
              {', '}{d.pays_destination}{d.type_visa ? `, ${typeVisaLabel(d.type_visa)}` : ''}{d.createur ? `, créée par ${nomMembre(d.createur)}` : ''}
              <DossierBloc type="visa" id={d.id} clientId={d.client_id} dossier={d.dossier} className="mt-1" />
            </>
          )}
          actions={(
            <>
              {d.statut !== 'annule' && !lecture && (
                <Button variant="contained" onClick={() => setEditOpen(true)} startIcon={<Pencil size={18} />} sx={{ minHeight: 40 }}>Modifier</Button>
              )}
              {d.statut !== 'annule' && !lecture && (
                <Button variant="outlined" onClick={() => setConfirm('cancel')} startIcon={<Ban size={18} />} sx={{ minHeight: 40 }}>Annuler la demande</Button>
              )}
              {d.statut === 'annule' && !lecture && (
                <Button variant="outlined" onClick={() => mStatut.mutate('constitution')} disabled={mStatut.isPending} startIcon={<RotateCcw size={18} />} sx={{ minHeight: 40 }}>Rouvrir le dossier</Button>
              )}
              <IconButton onClick={() => ajoutTache.ouvrir(sujetTache)} aria-label="Ajouter une tâche" title="Ajouter une tâche"><ListChecks size={20} /></IconButton>
              {paye <= 0 && !lecture && (
                <IconButton onClick={() => setConfirm('delete')} aria-label="Supprimer la demande" title="Supprimer la demande" sx={{ '&:hover': { color: 'error.main' } }}>
                  <Trash2 size={20} />
                </IconButton>
              )}
            </>
          )} />
      </div>

      <TachesFiche sujet={sujetTache} />
      {ajoutTache.fenetre}

      {/* Étapes */}
      {d.statut === 'annule' ? (
        <Alert severity="error" icon={<Ban size={20} />} sx={{ borderRadius: '10px' }}>Demande annulée.</Alert>
      ) : (
        <section className="rounded-xl border border-[#052468]/[0.1] bg-white px-2 py-4 dark:border-white/[0.1] dark:bg-transparent" aria-label="Étapes du dossier">
          <Etapes d={d} busy={mStatut.isPending} onChange={(s) => mStatut.mutate(s)} />
        </section>
      )}

      {/* Alertes passeport */}
      {(d.alertes ?? []).length > 0 && (
        <Alert severity="warning" role="status" sx={{ borderRadius: '10px' }}>
          <AlertTitle sx={{ fontWeight: 700 }}>Passeport à vérifier</AlertTitle>
          <ul className="list-disc space-y-0.5 pl-5">
            {(d.alertes ?? []).map((a) => <li key={a.demandeur_id}>{a.message}</li>)}
          </ul>
        </Alert>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        {/* Demandeurs + pièces */}
        <div className="lg:col-span-2 space-y-4 min-w-0">
          <section aria-label="Demandeurs">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-[15px] font-bold text-[var(--ut-navy)] dark:text-white">
                <Users size={18} className="text-[var(--ut-navy)] dark:text-[var(--ut-bleu)]" /> Demandeurs ({d.demandeurs.length})
              </h2>
              <span className="text-[13px] text-gray-500 dark:text-gray-400">{decisionsSummary(d.demandeurs)}</span>
            </div>
            <div className="grid gap-3 xl:grid-cols-2">
              {d.demandeurs.map((p, i) => <DemandeurCard key={p.id} demande={d} d={p} index={i} alerte={alertes.get(p.id!)} />)}
            </div>
          </section>
          <VisaDocumentsPanel demande={d} />
        </div>

        {/* Voyage + facturation */}
        <div className="space-y-4">
          <SectionFiche titre="Voyage" Icone={Globe}>
            <InfosFiche cols={1}>
              <Info Icone={Globe} label="Destination" valeur={d.pays_destination} />
              {d.type_visa && <Info Icone={Stamp} label="Visa" valeur={typeVisaLabel(d.type_visa)} />}
              <Info Icone={Calendar} label="Départ" valeur={d.date_voyage ? formatDateLong(d.date_voyage) : null} />
              <Info Icone={CalendarCheck} label="Retour" valeur={d.date_retour ? formatDateLong(d.date_retour) : null} />
              {d.duree_sejour && <Info Icone={Clock} label="Séjour" valeur={d.duree_sejour} />}
              {d.fournisseur_nom && <Info Icone={Building2} label="Fournisseur (interne)" valeur={d.fournisseur_nom} />}
              {d.notes && <Info Icone={StickyNote} label="Notes" valeur={<span className="whitespace-pre-line">{d.notes}</span>} />}
            </InfosFiche>
          </SectionFiche>
          <Encaissement d={d} />
          <SuiviAgencePanel type="visa" id={d.id} onPaiement={() => {
            qc.invalidateQueries({ queryKey: visaKeys.one(id ?? '') })
            qc.invalidateQueries({ queryKey: visaKeys.list })
          }} />
        </div>
      </div>

      <Modal open={editOpen} onClose={() => setEditOpen(false)} title={`Modifier ${d.reference ?? 'la demande'}`} widthClass="max-w-2xl">
        <DemandeVisaForm
          defaultValues={d}
          submitting={mSave.isPending}
          onCancel={() => setEditOpen(false)}
          onSubmit={(data) => mSave.mutate(data, {
            onSuccess: () => {
              setEditOpen(false)
              toast.push({ title: 'Demande enregistrée', tone: 'success' })
            },
            onError: (err) => toast.push(toastErreur("La demande n'a pas pu être enregistrée", err)),
          })}
        />
      </Modal>

      <ConfirmDialog
        open={confirm === 'delete'}
        itemName={d.reference ?? undefined}
        message="La demande, ses demandeurs et ses pièces seront supprimés. La facture sera annulée."
        onCancel={() => setConfirm(null)}
        onConfirm={() => { setConfirm(null); mDelete.mutate() }}
      />
      <Modal open={confirm === 'cancel'} onClose={() => setConfirm(null)} title="Annuler cette demande ?" widthClass="max-w-md">
        {confirm === 'cancel' && (
          <AnnulationDossier prix={Number(d.montant_total || 0)} paye={paye} quoi="Le dossier passe en « Annulé ». Vous pourrez le rouvrir."
            envoyer={async (b) => { const { data } = await api.patch(`/demandes-visa/${id}/statut`, { statut: 'annule', ...b }); qc.setQueryData(visaKeys.one(id ?? ''), data) }}
            onDone={() => setConfirm(null)} onCancel={() => setConfirm(null)} />
        )}
      </Modal>
    </div>
  )
}
