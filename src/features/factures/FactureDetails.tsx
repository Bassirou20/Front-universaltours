// src/features/factures/FactureDetails.tsx — une facture : son argent, son dossier, ses paiements
import React, { useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'
import LinearProgress from '@mui/material/LinearProgress'
import { ArrowRight, Ban, CalendarDays, CheckCircle2, Clock, CreditCard, FileDown, FolderOpen, Layers, MessageCircle, Pencil, ReceiptText, Send, StickyNote, Wallet } from '../../ui/icons'
import { api } from '../../lib/axios'
import { cx, money } from '../../lib/helpers'
import { tauxTexte } from '../../lib/tva'
import { useRole } from '../../hooks/useRole'
import { LoadError } from '../../ui/LoadError'
import { Skeleton } from '../../ui/Skeleton'
import { useToast } from '../../ui/Toasts'
import { ActionsMenu } from '../../ui/ActionsMenu'
import { Champ, ErreurFormulaire, PiedFormulaire } from '../../ui/Champs'
import { SectionFiche, TuileFiche } from '../../ui/Fiche'
import { errorMessage } from '../visas/visaShared'
import { modeLabel, ouvrirPdf } from '../voyages/voyageShared'
import { LogoMode } from '../../ui/Logos'
import { AnnulerPaiementForm, EncaisserForm, EtatBadge, jour, ModifierPaiementForm, useRafraichirArgent, type FactureLigne, type PaiementLigne, mentionVersement } from './factureShared'
import { SaisieDate } from '../../ui/DatePickerInput'
import { nomMembre } from '../../ui/Createur'
import { EcheancesForm, EcheancesSection } from './echeancier'
import { toastErreur } from '../../lib/erreurs'

const STATUT: Record<string, string> = { recu: '', en_attente: 'En attente', annule: 'Annulé', echoue: 'Échoué' }
type Vue = { v: 'fiche' } | { v: 'encaisser' } | { v: 'annuler' } | { v: 'echeances' } | { v: 'modifier' | 'annulerPaiement'; p: PaiementLigne }

export function FactureDetails({ id: idInitial, encaisser, onClose, onRelancer }: { id: number; encaisser?: boolean; onClose: () => void; onRelancer: (f: FactureLigne, modele?: 'invoiceReminder' | 'factureEnvoi') => void }) {
  const toast = useToast()
  const rafraichir = useRafraichirArgent()
  // Responsables et comptable : annulations, corrections, tri, chiffre d'affaires
  const { peutFinances: isAdmin } = useRole()
  // Un achat regroupé mène à la facture de son dossier
  const [id, setId] = useState(idInitial)
  const [vue, setVue] = useState<Vue>({ v: encaisser ? 'encaisser' : 'fiche' })
  const [echeance, setEcheance] = useState<string | null>(null)
  const q = useQuery({ queryKey: ['factures', 'une', id], queryFn: async () => (await api.get(`/factures/${id}`)).data as FactureLigne })
  const mEcheance = useMutation({
    mutationFn: (d: string) => api.patch(`/factures/${id}`, { due_date: d || null }),
    onSuccess: () => { setEcheance(null); rafraichir() },
    onError: (e) => toast.push(toastErreur("L'échéance n'a pas pu être enregistrée", e)),
  })
  if (q.isError) return <LoadError what="la facture" erreur={q.error} onRetry={() => q.refetch()} />
  const f = q.data
  if (!f) return <div className="space-y-3"><Skeleton className="h-16 w-full" /><Skeleton className="h-20 w-full" /><Skeleton className="h-32 w-full" /></div>

  const retour = () => setVue({ v: 'fiche' })
  const regroupee = !!f.groupe
  const groupe = f.dossier.kind === 'dossier'
  if (vue.v === 'encaisser' && f.reste > 0.5 && !regroupee) return <EncaisserForm facture={f} onDone={retour} onCancel={retour} />
  if (vue.v === 'annuler') return <AnnulerFacture f={f} onDone={retour} onCancel={retour} />
  if (vue.v === 'echeances') return <EcheancesForm factureId={f.id} total={Number(f.montant_total)} paye={f.paye} echeances={f.echeances ?? []} onDone={retour} onCancel={retour} />
  if (vue.v === 'modifier') return <ModifierPaiementForm p={vue.p} onDone={retour} onCancel={retour} />
  if (vue.v === 'annulerPaiement') return <AnnulerPaiementForm p={vue.p} onDone={retour} onCancel={retour} />

  const total = Number(f.montant_total)
  const pct = total > 0 ? Math.min(100, Math.floor((f.paye / total) * 100)) : 0
  const active = f.etat !== 'annulee' && f.etat !== 'brouillon'
  const paiements = [...(f.paiements ?? [])].sort((a, b) => String(b.date_paiement).localeCompare(String(a.date_paiement)) || b.id - a.id)
  const rendus = paiements.some((p) => Number(p.montant) < 0)
  const echeances = f.echeances ?? []
  // Les échéances se règlent sur la facture que le client a reçue
  const planifiable = active && !regroupee
  return (
    <div className="space-y-4">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-xl font-bold text-gray-900 dark:text-white">{f.numero}</h3>
          <EtatBadge etat={f.etat} />
          {f.nature === 'penalite' && <span className="text-xs font-semibold text-gray-500 dark:text-gray-400">Pénalité</span>}
          {groupe && <span className="text-xs font-semibold text-gray-500 dark:text-gray-400">Facture du dossier</span>}
        </div>
        <p className="mt-0.5 text-sm text-gray-600 dark:text-gray-300">{f.client ? <Link to={`/clients?voir=${f.client.id}`} onClick={onClose} className="font-semibold text-gray-900 hover:underline dark:text-gray-100">{f.client.nom}</Link> : 'Sans client'}{f.client?.telephone && <>, <span className="tabular-nums">{f.client.telephone}</span></>}</p>
        {f.dossier.kind && <Link to={f.dossier.url} onClick={onClose} className="mt-0.5 inline-flex items-center gap-1 text-sm font-medium text-[var(--ut-navy)] hover:underline dark:text-[var(--ut-bleu)]">{[f.dossier.type, f.dossier.libelle].filter(Boolean).join(', ')} <ArrowRight size={14} /></Link>}
        <div className="mt-1 flex flex-wrap items-center gap-x-1 gap-y-2 text-xs text-gray-500 dark:text-gray-400">
          <span>Émise le {jour(f.date_facture)}{f.createur ? `, créée par ${nomMembre(f.createur)}` : ''}</span>
          {active && f.reste > 0.5 && echeances.length === 0 && !regroupee && (echeance === null
            ? <>{', '}<button type="button" className="font-medium text-[var(--ut-navy)] hover:underline dark:text-[var(--ut-bleu)]" onClick={() => setEcheance(f.due_date?.slice(0, 10) ?? '')}>{f.due_date ? `à payer avant le ${jour(f.due_date)}` : 'fixer une échéance'}</button></>
            : (
              <div className="ml-1 inline-flex items-center gap-1.5">
                <SaisieDate size="small" autoFocus fullWidth={false} ariaLabel="Échéance" value={echeance} onChange={setEcheance} sx={{ width: 170, '& .MuiInputBase-input': { py: '5px', fontSize: 13 } }} />
                <Button size="small" variant="contained" disabled={mEcheance.isPending} onClick={() => mEcheance.mutate(echeance)}>Enregistrer</Button>
                <Button size="small" onClick={() => setEcheance(null)}>Annuler</Button>
              </div>
            ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <TuileFiche Icone={ReceiptText} label="Montant" valeur={money(total)}
          sous={Number(f.montant_tva) > 0 ? `Dont TVA${f.tva_taux ? ` ${tauxTexte(f.tva_taux)}` : ''} : ${money(f.montant_tva)}` : undefined} />
        <TuileFiche Icone={Wallet} label="Payé" valeur={money(f.paye)} ton={f.paye > 0.5 ? 'ok' : 'neutre'} />
        {active && <TuileFiche className="col-span-2 sm:col-span-1" Icone={f.reste > 0.5 ? Clock : CheckCircle2} label="Reste à payer" valeur={f.reste > 0.5 ? money(f.reste) : 'Soldée'} ton={f.reste > 0.5 ? 'alerte' : 'ok'} />}
      </div>
      {active && <LinearProgress variant="determinate" value={pct} color={f.reste <= 0.5 ? 'success' : 'secondary'} aria-label={`Payée à ${pct} %`} sx={{ height: 8, borderRadius: 4 }} />}
      {regroupee && (
        <Alert severity="info" icon={<Layers size={20} />} sx={{ borderRadius: '10px', alignItems: 'center' }}
          action={<Button size="small" onClick={() => { setVue({ v: 'fiche' }); setId(f.groupe!.id) }}>Ouvrir</Button>}>
          Cette facture fait partie de la facture du dossier {f.groupe!.numero}. Le client reçoit et règle celle-ci.
        </Alert>
      )}
      {f.etat === 'annulee' && <Alert severity="info" sx={{ borderRadius: '10px' }}>Annulée{f.annulee_le ? ` le ${jour(f.annulee_le)}` : ''}{f.motif_annulation ? ` : ${f.motif_annulation}` : ''}.</Alert>}
      {active && f.dossier.annule && f.nature !== 'penalite' && f.reste > 0.5 && <Alert severity="warning" sx={{ borderRadius: '10px' }}>Son dossier est annulé mais cette facture compte encore dans votre reste à encaisser. {isAdmin ? 'Annulez-la si rien n\'est dû.' : 'Signalez-le à un responsable.'}</Alert>}

      <div className="flex flex-wrap gap-2">
        {active && f.reste > 0.5 && !regroupee && !(f.dossier.annule && f.nature !== 'penalite') && <Button variant="contained" color="primary" startIcon={<CreditCard size={18} />} sx={{ minHeight: 40 }} onClick={() => setVue({ v: 'encaisser' })}>Encaisser</Button>}
        {f.etat !== 'annulee' && <Button variant="outlined" startIcon={<FileDown size={18} />} sx={{ minHeight: 40 }} onClick={() => ouvrirPdf(`/factures/${f.id}/pdf`).catch((e) => toast.push(toastErreur("La facture PDF n'a pas pu être ouverte", e)))}>PDF</Button>}
        {f.etat !== 'annulee' && f.client && !regroupee && <Button variant="outlined" startIcon={<Send size={18} />} sx={{ minHeight: 40 }} onClick={() => onRelancer(f, 'factureEnvoi')}>Envoyer</Button>}
        {active && f.reste > 0.5 && f.client && <Button variant="outlined" startIcon={<MessageCircle size={18} />} sx={{ minHeight: 40 }} onClick={() => onRelancer(f)}>Relancer</Button>}
        {planifiable && f.reste > 0.5 && echeances.length === 0 && <Button variant="outlined" startIcon={<CalendarDays size={18} />} sx={{ minHeight: 40 }} onClick={() => setVue({ v: 'echeances' })}>Payer en plusieurs fois</Button>}
        {isAdmin && f.etat !== 'annulee' && !f.inscription_id && (groupe || Math.abs(f.paye) <= 0.5) && <Button color="error" startIcon={<Ban size={18} />} sx={{ minHeight: 40 }} onClick={() => setVue({ v: 'annuler' })}>{groupe ? 'Défaire la facture' : 'Annuler la facture'}</Button>}
      </div>

      {echeances.length > 0 && <EcheancesSection echeances={echeances} onModifier={planifiable ? () => setVue({ v: 'echeances' }) : undefined} />}

      {groupe && (f.lignes?.length ?? 0) > 0 && (
        <SectionFiche titre="Achats du dossier" Icone={FolderOpen} sansMarge>
          <ul className="divide-y divide-[#052468]/[0.07] dark:divide-white/[0.07]">
            {f.lignes!.map((l) => (
              <li key={l.facture_id} className={cx('flex items-center gap-3 px-4 py-3', l.annulee && 'opacity-60')}>
                <div className="min-w-0 flex-1">
                  {l.lien
                    ? <Link to={l.lien} onClick={onClose} className="text-sm font-semibold text-gray-900 hover:underline dark:text-gray-100">{l.libelle}</Link>
                    : <span className="text-sm font-semibold text-gray-900 dark:text-gray-100">{l.libelle}</span>}
                  <div className="text-xs text-gray-500 dark:text-gray-400">{l.reference}{l.annulee ? ', annulé' : l.reste > 0.5 ? `, reste ${money(l.reste)}` : ', réglé'}</div>
                </div>
                <span className={cx('whitespace-nowrap text-sm font-bold tabular-nums', l.annulee ? 'text-gray-500 line-through' : 'text-gray-900 dark:text-gray-100')}>{money(l.montant)}</span>
              </li>
            ))}
          </ul>
        </SectionFiche>
      )}

      <SectionFiche titre="Paiements" Icone={Wallet} sansMarge>
        {paiements.length === 0 ? <p className="px-4 py-6 text-center text-sm text-gray-500 dark:text-gray-400">Aucun paiement pour l'instant.</p> : (
          <ul className="divide-y divide-[#052468]/[0.07] dark:divide-white/[0.07]">
            {paiements.map((p) => {
              const n = Number(p.montant)
              const compte = p.statut === 'recu'
              // Réglé en plusieurs modes : les autres lignes reçues du même versement
              const freres = compte && p.versement ? paiements.filter((x) => x.versement === p.versement && x.statut === 'recu') : []
              const mention = freres.length > 1 ? mentionVersement({ versement_total: freres.reduce((s, x) => s + Number(x.montant), 0), versement_modes: freres.length }) : ''
              const items = [
                ...(compte ? [{ label: 'Reçu PDF', icon: <FileDown size={15} />, onClick: () => { ouvrirPdf(`/paiements/${p.id}/recu`).catch((e) => toast.push(toastErreur("Le reçu n'a pas pu être ouvert", e))) } }] : []),
                ...(isAdmin && p.statut !== 'annule' && n > 0 && !rendus ? [
                  { label: 'Corriger', icon: <Pencil size={15} />, onClick: () => setVue({ v: 'modifier', p }) },
                  { label: 'Annuler', icon: <Ban size={15} />, tone: 'danger' as const, onClick: () => setVue({ v: 'annulerPaiement', p }) }] : []),
              ]
              return (
                <li key={p.id} className="flex items-center gap-3 px-4 py-3">
                  <LogoMode mode={p.mode_paiement} taille={24} />
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold text-gray-900 dark:text-gray-100">{n < 0 ? (p.mode_paiement === 'avoir' ? 'Mis en avoir' : `Remboursé (${modeLabel(p.mode_paiement)})`) : modeLabel(p.mode_paiement)}{p.reference ? `, ${p.reference}` : ''}{STATUT[p.statut] && <span className="ml-2 text-xs font-semibold text-gray-500 dark:text-gray-400">{STATUT[p.statut]}</span>}</div>
                    <div className="text-xs text-gray-500 dark:text-gray-400">{jour(p.date_paiement)}{p.user ? `, par ${[p.user.prenom, p.user.nom].filter(Boolean).join(' ')}` : ''}{mention && `, ${mention}`}{(p.parts ?? 0) > 1 ? `, réparti sur ${p.parts} achats` : ''}{p.motif_annulation ? `. ${p.motif_annulation}` : p.notes ? `. ${p.notes}` : ''}</div>
                  </div>
                  <span className={cx('whitespace-nowrap text-sm font-bold tabular-nums', !compte ? 'text-gray-500 line-through' : n < 0 ? 'text-red-700 dark:text-red-400' : 'text-emerald-700 dark:text-emerald-300')}>{money(n)}</span>
                  {items.length > 0 && <ActionsMenu label="Actions du paiement" items={items} />}
                </li>
              )
            })}
          </ul>
        )}
      </SectionFiche>
    </div>
  )
}

function AnnulerFacture({ f, onDone, onCancel }: { f: FactureLigne; onDone: () => void; onCancel: () => void }) {
  const toast = useToast()
  const rafraichir = useRafraichirArgent()
  const [motif, setMotif] = useState('')
  const [erreur, setErreur] = useState('')
  const m = useMutation({
    mutationFn: () => api.post(`/factures/${f.id}/annuler`, { motif: motif.trim() || null }),
    onSuccess: () => { rafraichir(); toast.push({ title: f.dossier.kind === 'dossier' ? 'Facture du dossier défaite' : 'Facture annulée', tone: 'success' }); onDone() },
    onError: (e) => setErreur(errorMessage(e, "La facture n'a pas pu être annulée.")),
  })
  return (
    <form noValidate onSubmit={(e) => { e.preventDefault(); if (!m.isPending) m.mutate() }}>
      <div className="space-y-4">
        <p className="text-sm text-gray-700 dark:text-gray-300">{f.dossier.kind === 'dossier'
          ? `La facture ${f.numero} est défaite : chaque achat retrouve sa propre facture, avec les paiements déjà reçus et ses échéances. Son numéro reste dans votre suite.`
          : `La facture ${f.numero} (${money(f.montant_total)}) ne sera plus due. Son numéro reste dans votre suite, et le dossier lui-même n'est pas annulé.`}</p>
        <Champ label="Motif" Icone={StickyNote} autoFocus maxLength={500} value={motif} onChange={setMotif} />
        <ErreurFormulaire>{erreur}</ErreurFormulaire>
      </div>
      <PiedFormulaire onAnnuler={onCancel} annuler="Retour" enCours={m.isPending} danger libelle={f.dossier.kind === 'dossier' ? 'Défaire la facture' : 'Annuler la facture'} />
    </form>
  )
}
