// src/features/dossiers/DossierDetailsPage.tsx
// Un dossier : ses éléments (billets, hôtel, visa, voyage), ce qui est facturé, encaissé
// et reste à payer. Chaque élément garde sa facture ; l'agence peut les réunir en une
// facture du dossier, encaissée en une fois ou par échéances, et envoyer un seul lien de suivi.
import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useParams } from 'react-router-dom'
import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'
import Checkbox from '@mui/material/Checkbox'
import CircularProgress from '@mui/material/CircularProgress'
import IconButton from '@mui/material/IconButton'
import { BookOpen, CalendarDays, ChevronLeft, CreditCard, FolderOpen, Layers, ListChecks, Mail, Pencil, Plus, ReceiptText, StickyNote, Trash2, Wallet, X } from '../../ui/icons'
import { api } from '../../lib/axios'
import { cx, money } from '../../lib/helpers'
import { ActionsMenu } from '../../ui/ActionsMenu'
import { ConfirmDialog } from '../../ui/ConfirmDialog'
import { LoadError } from '../../ui/LoadError'
import { Modal } from '../../ui/Modal'
import { useToast } from '../../ui/Toasts'
import { Champ, ErreurFormulaire, PiedFenetre, PiedFormulaire } from '../../ui/Champs'
import { EnteteFiche, SectionFiche, menuFiche } from '../../ui/Fiche'
import { errorMessage } from '../visas/visaShared'
import { TachesFiche, useAjoutTache } from '../taches/TachesFiche'
import { carte, dateFr, delai, ouvrirPdf, pluriel, useRetour } from '../voyages/voyageShared'
import { EnvoyerCarnet } from '../voyages/CarnetVoyage'
import { dk, ElementLigne, nomClient, nomDossier, TotauxDossier, useRafraichirDossiers, type DossierDetail, type ElementDossier } from './dossierShared'
import { nomMembre } from '../../ui/Createur'
import { FactureDetails } from '../factures/FactureDetails'
import { EtatPoint, MessageFacture, type FactureLigne, type ModeleFacture } from '../factures/factureShared'
import { resumeEcheancier } from '../factures/echeancier'
import { SuiviAgencePanel } from '../suivi/SuiviAgencePanel'


/* ── Ajouter des éléments ────────────────────────────────────────────────── */
function AjouterElements({ d, onDone }: { d: DossierDetail; onDone: (n: DossierDetail) => void }) {
  const [choix, setChoix] = useState<Record<string, boolean>>({})
  const [erreur, setErreur] = useState('')
  const q = useQuery({ queryKey: [...dk.un(d.id), 'a-ajouter'], queryFn: async () => (await api.get(`/dossiers/${d.id}/a-ajouter`)).data.data as ElementDossier[] })
  const m = useMutation({
    mutationFn: async (elements: { type: string; id: number }[]) => (await api.post(`/dossiers/${d.id}/elements`, { elements })).data as DossierDetail,
    onSuccess: onDone,
    onError: (e) => setErreur(errorMessage(e, "L'ajout n'a pas abouti.")),
  })
  const liste = q.data ?? []
  const choisis = liste.filter((e) => choix[e.type + e.id])
  const deplaces = choisis.filter((e) => e.dossier)

  return (
    <div>
      <div className="space-y-4 text-sm">
        <p className="text-gray-600 dark:text-gray-300">Les autres achats de {nomClient(d.client)}, hors annulés. Leurs factures ne changent pas.</p>
        {q.isError ? <LoadError what="les achats du client" onRetry={() => q.refetch()} /> : q.isLoading ? (
          <p className="inline-flex items-center gap-2 text-gray-500 dark:text-gray-400"><CircularProgress size={16} color="inherit" /> Chargement</p>
        ) : liste.length === 0 ? (
          <Alert severity="info" sx={{ borderRadius: '10px' }}>
            Ce client n'a pas d'autre achat à ajouter. Créez d'abord la réservation, la demande de visa ou l'inscription, puis rangez-la ici depuis sa fiche.
          </Alert>
        ) : (
          <ul className="max-h-[50vh] divide-y divide-[#052468]/[0.07] overflow-y-auto rounded-xl border border-[#052468]/[0.1] dark:divide-white/[0.07] dark:border-white/[0.1]">
            {liste.map((e) => {
              const k = e.type + e.id
              return (
                <li key={k}>
                  <label className={cx('flex cursor-pointer items-center gap-1 pl-1.5 hover:bg-[#052468]/[0.03] dark:hover:bg-white/[0.03]', choix[k] && 'bg-[#052468]/[0.04] dark:bg-white/[0.04]')}>
                    <Checkbox size="small" checked={!!choix[k]} onChange={(ev) => setChoix({ ...choix, [k]: ev.target.checked })} slotProps={{ input: { 'aria-label': `${e.nature} ${e.reference}` } }} />
                    <span className="min-w-0 flex-1">
                      <ElementLigne e={e} lien={false} />
                      {e.dossier && <span className="-mt-2 block pb-2 pl-[3.75rem] pr-4 text-[13px] text-[var(--ut-orange-texte)] dark:text-[#fdba74]">Déjà dans {e.dossier.titre || e.dossier.reference} : il changera de dossier.</span>}
                    </span>
                  </label>
                </li>
              )
            })}
          </ul>
        )}
        {deplaces.length > 0 && (
          <Alert severity="warning" sx={{ borderRadius: '10px' }}>
            {pluriel(deplaces.length, 'élément')} {deplaces.length > 1 ? 'quitteront' : 'quittera'} {deplaces.length > 1 ? 'leur' : 'son'} dossier actuel.
          </Alert>
        )}
        <ErreurFormulaire>{erreur}</ErreurFormulaire>
      </div>
      <PiedFenetre>
        <Button variant="contained" disabled={m.isPending || choisis.length === 0} onClick={() => m.mutate(choisis.map((e) => ({ type: e.type, id: e.id })))} sx={{ minHeight: 40, px: 2.5 }}
          startIcon={m.isPending ? <CircularProgress size={16} color="inherit" /> : <Plus size={18} />}>
          {choisis.length ? `Ajouter ${pluriel(choisis.length, 'élément')}` : 'Ajouter'}
        </Button>
      </PiedFenetre>
    </div>
  )
}

/* ── Page ────────────────────────────────────────────────────────────────── */
export default function DossierDetailsPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const toast = useToast()
  const qc = useQueryClient()
  const rafraichir = useRafraichirDossiers()
  const retour = useRetour('/dossiers')
  const [ajouter, setAjouter] = useState(false)
  const [renommer, setRenommer] = useState<string | null>(null)
  const [supprimer, setSupprimer] = useState(false)
  const [carnet, setCarnet] = useState(false)
  const ajoutTache = useAjoutTache()
  const [notes, setNotes] = useState<string | null>(null)
  const [facture, setFacture] = useState<{ id: number; encaisser?: boolean } | null>(null)
  const [ecrireFacture, setEcrireFacture] = useState<{ f: FactureLigne; modele: ModeleFacture } | null>(null)

  const q = useQuery({ queryKey: dk.un(id!), queryFn: async () => (await api.get(`/dossiers/${id}`)).data as DossierDetail, retry: (n, e: any) => e?.response?.status !== 404 && n < 2 })
  const d = q.data
  useEffect(() => { setNotes(null); setRenommer(null) }, [id])
  const recu = (n: DossierDetail) => { qc.setQueryData(dk.un(id!), n); rafraichir() }

  const modifier = useMutation({
    mutationFn: async (body: { titre?: string | null; notes?: string | null }) => (await api.put(`/dossiers/${id}`, body)).data as DossierDetail,
    onSuccess: (n) => { recu(n); setRenommer(null); setNotes(null); toast.push({ title: 'Dossier enregistré', tone: 'success' }) },
    onError: (e) => toast.push({ title: errorMessage(e, "L'enregistrement n'a pas abouti."), tone: 'error' }),
  })
  const retirer = useMutation({
    mutationFn: async (e: ElementDossier) => (await api.delete(`/dossiers/${id}/elements/${e.type}/${e.id}`)).data as DossierDetail,
    onSuccess: (n) => { recu(n); toast.push({ title: 'Retiré du dossier', tone: 'success' }) },
    onError: (e) => toast.push({ title: errorMessage(e, "Le retrait n'a pas abouti."), tone: 'error' }),
  })
  const mFacturer = useMutation({
    mutationFn: async () => (await api.post(`/dossiers/${id}/facture`)).data as DossierDetail,
    onSuccess: (n) => { recu(n); toast.push({ title: n.facture ? `Facture ${n.facture.numero} créée` : 'Facture créée', tone: 'success' }) },
    onError: (e) => toast.push({ title: errorMessage(e, "La facture du dossier n'a pas pu être créée."), tone: 'error' }),
  })
  const mSupprimer = useMutation({
    mutationFn: async () => api.delete(`/dossiers/${id}`),
    onSuccess: () => { rafraichir(); toast.push({ title: 'Dossier supprimé, ses éléments sont intacts', tone: 'success' }); navigate('/dossiers') },
    onError: (e) => toast.push({ title: errorMessage(e, "La suppression n'a pas abouti."), tone: 'error' }),
  })

  if (q.isError) return (q.error as any)?.response?.status === 404
    ? <div className={cx(carte, 'p-10 text-center text-sm text-gray-600 dark:text-gray-300')}>Ce dossier n'existe plus. <button className="font-semibold underline" onClick={() => navigate('/dossiers')}>Voir les dossiers</button></div>
    : <LoadError what="ce dossier" onRetry={() => q.refetch()} />
  if (!d) return <div className="space-y-3">{[0, 1, 2].map((k) => <div key={k} className="h-24 rounded-xl bg-black/[0.05] dark:bg-white/[0.06] animate-pulse" />)}</div>

  const sujetTache = { type: 'dossier' as const, id: d.id, client: d.client ? { id: d.client_id, label: nomClient(d.client) } : null }
  const t = d.totaux
  const actifs = d.elements.filter((e) => !e.annule)
  const annules = d.elements.filter((e) => e.annule)
  const ouvrirCarnet = () => ouvrirPdf(`/dossiers/${d.id}/carnet`)
    .catch(() => toast.push({ title: "Le carnet se fait dès qu'un achat du dossier est confirmé.", tone: 'error' }))
  const notesModifiees = notes !== null && notes !== (d.notes ?? '')

  return (
    <div className="space-y-4">
      <div className="space-y-3">
        <button type="button" onClick={retour} className="group inline-flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-100">
          <ChevronLeft size={18} className="transition-transform group-hover:-translate-x-0.5" /> Dossiers
        </button>
        <EnteteFiche niveau={1} Icone={FolderOpen} titre={<span className="break-words">{nomDossier(d)}</span>}
          sousTitre={(
            <>
              <Link to={`/clients?voir=${d.client_id}`} className="font-medium text-gray-700 hover:underline dark:text-gray-200">{nomClient(d.client)}</Link>
              {d.client?.telephone && <>{', '}<a className="hover:underline" href={`tel:${d.client.telephone}`}>{d.client.telephone}</a></>}
              {', '}{d.reference}{d.createur && `, créé par ${nomMembre(d.createur)}`}
            </>
          )}
          actions={(
            <>
              <Button variant="contained" color="primary" onClick={() => setAjouter(true)} startIcon={<Plus size={18} />} sx={{ minHeight: 40 }}>Ajouter</Button>
              <ActionsMenu buttonClassName={menuFiche} items={[
                ...(actifs.length ? [
                  { label: 'Carnet de voyage (PDF)', icon: <BookOpen size={15} />, onClick: ouvrirCarnet },
                  { label: 'Envoyer le carnet', icon: <Mail size={15} />, onClick: () => setCarnet(true) },
                ] : []),
                { label: 'Ajouter une tâche', icon: <ListChecks size={15} />, onClick: () => ajoutTache.ouvrir(sujetTache) },
                { label: 'Renommer', icon: <Pencil size={15} />, onClick: () => setRenommer(d.titre ?? '') },
                { label: 'Supprimer le dossier', icon: <Trash2 size={15} />, tone: 'danger', onClick: () => setSupprimer(true) },
              ]} />
            </>
          )} />
      </div>

      <TachesFiche sujet={sujetTache} />
      {ajoutTache.fenetre}

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <SectionFiche titre="Dans ce dossier" Icone={FolderOpen} sansMarge
          actions={(
            <span className="text-[13px] text-gray-500 dark:text-gray-400">
              {pluriel(actifs.length, 'élément')}{t.premier_depart ? `, départ le ${dateFr(t.premier_depart)} (${delai(t.premier_depart)})` : ''}
            </span>
          )}>
          {d.elements.length === 0 ? (
            <div className="p-8 text-center text-sm text-gray-600 dark:text-gray-300">
              Ce dossier est vide.
              <div><Button variant="contained" onClick={() => setAjouter(true)} startIcon={<Plus size={18} />} sx={{ mt: 1.5, minHeight: 40 }}>Ajouter des achats du client</Button></div>
            </div>
          ) : (
            <ul className="divide-y divide-[#052468]/[0.07] dark:divide-white/[0.07]">
              {[...actifs, ...annules].map((e) => (
                <li key={e.type + e.id}>
                  <ElementLigne e={e} apres={
                    <IconButton aria-label={`Retirer ${e.reference} du dossier`} title="Retirer du dossier" disabled={retirer.isPending}
                      onClick={() => retirer.mutate(e)} sx={{ mr: -1, flexShrink: 0, '&:hover': { color: 'error.main' } }}><X size={20} /></IconButton>
                  } />
                </li>
              ))}
            </ul>
          )}
        </SectionFiche>

        <div className="space-y-4">
          <SectionFiche titre="Argent du dossier" Icone={Wallet}>
            <div className="space-y-3">
              <TotauxDossier t={t} />
              {d.facture ? (
                <div className="rounded-xl border border-[#052468]/[0.12] p-3 dark:border-white/[0.12]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button type="button" onClick={() => setFacture({ id: d.facture!.id })} className="inline-flex items-center gap-2 text-sm font-semibold text-gray-900 hover:underline dark:text-gray-100">
                      <ReceiptText size={18} className="text-[var(--ut-navy)] dark:text-[var(--ut-bleu)]" /> Facture du dossier {d.facture.numero}
                    </button>
                    <EtatPoint etat={d.facture.etat} />
                  </div>
                  <p className="mt-1 text-[13px] text-gray-500 dark:text-gray-400">
                    {pluriel(d.facture.lignes, 'achat')}, {money(d.facture.total)}{d.facture.reste > 0.5 ? `, reste ${money(d.facture.reste)}` : ', réglée'}
                  </p>
                  {d.facture.echeancier && (
                    <p className={cx('mt-0.5 inline-flex items-center gap-1 text-[13px]', d.facture.echeancier.en_retard.nombre > 0 ? 'font-semibold text-red-700 dark:text-red-400' : 'text-gray-500 dark:text-gray-400')}>
                      <CalendarDays size={14} /> {resumeEcheancier(d.facture.echeancier)}
                    </p>
                  )}
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    {d.facture.reste > 0.5 && <Button size="small" variant="contained" color="primary" startIcon={<CreditCard size={16} />} onClick={() => setFacture({ id: d.facture!.id, encaisser: true })}>Encaisser</Button>}
                    <Button size="small" variant="outlined" onClick={() => setFacture({ id: d.facture!.id })}>{d.facture.echeancier ? 'Voir la facture et les échéances' : 'Voir la facture'}</Button>
                  </div>
                </div>
              ) : (d.a_regrouper ?? 0) >= 2 && (
                <div className="rounded-xl border border-dashed border-[#052468]/25 p-3 dark:border-white/20">
                  <p className="text-sm text-gray-700 dark:text-gray-200">Le client peut recevoir une seule facture pour ses {d.a_regrouper} achats, et la régler en une fois ou par échéances.</p>
                  <Button size="small" variant="contained" disabled={mFacturer.isPending} onClick={() => mFacturer.mutate()} sx={{ mt: 1.5 }}
                    startIcon={mFacturer.isPending ? <CircularProgress size={16} color="inherit" /> : <Layers size={16} />}>
                    Faire une seule facture
                  </Button>
                </div>
              )}
              {t.sans_facture.nombre > 0 && (
                <Alert severity="warning" sx={{ borderRadius: '10px' }}>
                  {pluriel(t.sans_facture.nombre, 'réservation')} sans facture ({money(t.sans_facture.montant)}) : non comptée{t.sans_facture.nombre > 1 ? 's' : ''} ici. <Link to="/factures/tri" className="font-semibold underline">Dire ce qui est payé</Link>
                </Alert>
              )}
              {t.devis.nombre > 0 && <p className="text-[13px] text-gray-500 dark:text-gray-400">{pluriel(t.devis.nombre, 'élément')} en devis ou en attente ({money(t.devis.montant)}), compté{t.devis.nombre > 1 ? 's' : ''} à la confirmation.</p>}
              <p className="text-[13px] text-gray-500 dark:text-gray-400">{d.facture
                ? 'Un paiement sur la facture du dossier se répartit sur ses achats, du plus ancien au plus récent.'
                : "Chaque élément garde sa facture : pour encaisser, ouvrez l'élément."}</p>
            </div>
          </SectionFiche>

          <SuiviAgencePanel type="dossier" id={d.id} onPaiement={() => qc.invalidateQueries({ queryKey: dk.un(id!) })} />

          <SectionFiche titre="Notes internes" Icone={StickyNote}>
            <Champ label={<span className="sr-only">Notes internes</span>} lignes={3} maxLength={5000} placeholder="Ce qu'il faut retenir sur ce voyage"
              value={notes ?? d.notes ?? ''} onChange={setNotes} />
            {notesModifiees && (
              <div className="mt-3 flex justify-end gap-2">
                <Button onClick={() => setNotes(null)} disabled={modifier.isPending}>Annuler</Button>
                <Button variant="contained" disabled={modifier.isPending} onClick={() => modifier.mutate({ notes: (notes ?? '').trim() || null })}
                  startIcon={modifier.isPending ? <CircularProgress size={16} color="inherit" /> : undefined}>
                  Enregistrer
                </Button>
              </div>
            )}
          </SectionFiche>
        </div>
      </div>

      <EnvoyerCarnet open={carnet} onClose={() => setCarnet(false)} client={d.client} type="carnet_dossier" id={d.id} reference={d.reference} voyage={d.titre} date={t.premier_depart} />
      <Modal open={!!facture} onClose={() => { setFacture(null); qc.invalidateQueries({ queryKey: dk.un(id!) }) }} title="Facture du dossier" widthClass="max-w-2xl" guardUnsaved={false}>
        {facture && <FactureDetails key={`${facture.id}${facture.encaisser ? 'e' : ''}`} id={facture.id} encaisser={facture.encaisser}
          onClose={() => setFacture(null)}
          onRelancer={(f, modele) => { setFacture(null); setEcrireFacture({ f, modele: modele ?? 'invoiceReminder' }) }} />}
      </Modal>
      {ecrireFacture && <MessageFacture facture={ecrireFacture.f} modele={ecrireFacture.modele} onClose={() => setEcrireFacture(null)} />}
      <Modal open={ajouter} onClose={() => setAjouter(false)} title="Ajouter au dossier" widthClass="max-w-2xl" guardUnsaved={false}>
        {ajouter && <AjouterElements d={d} onDone={(n) => { recu(n); setAjouter(false); toast.push({ title: 'Dossier mis à jour', tone: 'success' }) }} />}
      </Modal>
      <Modal open={renommer !== null} onClose={() => setRenommer(null)} title="Renommer le dossier" widthClass="max-w-md">
        <form noValidate onSubmit={(e) => { e.preventDefault(); modifier.mutate({ titre: (renommer ?? '').trim() || null }) }}>
          <Champ label="Nom du dossier" Icone={FolderOpen} autoFocus maxLength={150} placeholder="Par exemple « Famille Diop, Paris août »"
            aide="Laissé vide, le dossier prend le nom du client." value={renommer ?? ''} onChange={setRenommer} />
          <PiedFormulaire onAnnuler={() => setRenommer(null)} enCours={modifier.isPending} />
        </form>
      </Modal>
      <ConfirmDialog
        open={supprimer}
        title="Supprimer ce dossier ?"
        message={d.elements.length === 0 ? 'Le dossier est vide.' : d.elements.length === 1
          ? "Son élément reste tel quel, avec sa facture et ses paiements : il sort seulement du dossier."
          : `Ses ${d.elements.length} éléments restent tels quels, avec leurs factures et leurs paiements : ils sortent seulement du dossier.`}
        confirmLabel="Supprimer le dossier"
        onCancel={() => setSupprimer(false)}
        onConfirm={() => { setSupprimer(false); mSupprimer.mutate() }}
      />
    </div>
  )
}
