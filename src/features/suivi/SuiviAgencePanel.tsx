// src/features/suivi/SuiviAgencePanel.tsx
// Côté agence, sur une réservation, une demande de visa ou un dossier client : envoyer
// le lien de suivi, remettre des documents au client, vérifier ses justificatifs.
import React, { useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import IconButton from '@mui/material/IconButton'
import {
  Smartphone, MessageCircle, Copy, Check, Mail, Eye, RefreshCw, Ban, Upload, Download, Trash2, Receipt, FileText, Send,
} from '../../ui/icons'
import { Champ, ChampListe, ChampMontant } from '../../ui/Champs'
import { SectionFiche } from '../../ui/Fiche'
import { BlocPro } from '../../ui/ModulePro'
import { Etat } from '../../ui/Liste'
import { api } from '../../lib/axios'
import { money, formatDateShort } from '../../lib/helpers'
import { openWhatsApp } from '../../lib/whatsapp'
import { useAgency } from '../../hooks/useAgency'
import { useToast } from '../../ui/Toasts'
import { Modal } from '../../ui/Modal'
import { ConfirmDialog } from '../../ui/ConfirmDialog'
import { ActionsMenu } from '../../ui/ActionsMenu'
import { Skeleton } from '../../ui/Skeleton'
import { LoadError } from '../../ui/LoadError'
import { timeAgo } from '../notifications/notifMeta'
import { MODES_SANS_AVOIR } from '../voyages/voyageShared'

type Doc = {
  id: number; categorie: string; label: string | null; original_name: string | null; mime_type: string | null
  montant: number | null; statut: 'en_verification' | 'valide' | 'refuse' | null; motif: string | null; created_at: string; traite_le: string | null
}
type Suivi = {
  reference: string | null
  annule: boolean
  client: { id: number; nom: string | null; prenom: string | null; telephone: string | null; email: string | null } | null
  reglement: { total: number; paye: number; reste: number }
  /** L'argent d'un justificatif validé va sur la facture du dossier. */
  facture_dossier?: { id: number; numero: string } | null
  /** Dossier sans facture unique : les factures entre lesquelles choisir. */
  factures_a_regler?: { id: number; numero: string; reste: number }[] | null
  lien: {
    token: string; utilisable: boolean; expire_le: string; envoye_le: string | null; envoye_par_canal: string | null
    premiere_ouverture: string | null; derniere_ouverture: string | null; ouvertures: number
  } | null
  documents: Doc[]
  justificatifs: Doc[]
}

const CATEGORIES = [
  { value: 'billet', label: 'Billet' }, { value: 'voucher', label: 'Voucher' }, { value: 'assurance', label: "Attestation d'assurance" },
  { value: 'visa', label: 'Visa' }, { value: 'programme', label: 'Programme de voyage' }, { value: 'autre', label: 'Autre document' },
]
const CANAL: Record<string, string> = { whatsapp: 'par WhatsApp', copie: '(lien copié)', email: 'par email' }

const erreur = (e: any, defaut: string) => {
  const errs = e?.response?.data?.errors
  return (errs ? (Object.values(errs).flat()[0] as string) : null) || e?.response?.data?.message || defaut
}

type Props = { type: 'reservation' | 'visa' | 'dossier'; id: number; onPaiement?: () => void }

/** Le lien de suivi est dans la formule Pro et plus (module « suivi_client » côté API). */
export function SuiviAgencePanel(props: Props) {
  const { agency, hasModule } = useAgency()
  if (!agency) return null
  if (!hasModule('suivi_client')) {
    return <BlocPro titreBloc="Suivi client" Icone={Smartphone} titre="Le lien de suivi client est dans la formule Pro"
      texte="Votre client suit son dossier depuis son téléphone, reçoit ses documents et vous envoie ses justificatifs de paiement." />
  }
  return <PanneauSuivi {...props} />
}

function PanneauSuivi({ type, id, onPaiement }: Props) {
  const qc = useQueryClient()
  const toast = useToast()
  const { agency: agence } = useAgency()
  const cle = ['suivi', type, id]
  const base = `/dossiers/${type}/${id}/suivi`
  const fileRef = useRef<HTMLInputElement>(null)
  const [categorie, setCategorie] = useState(type === 'visa' ? 'visa' : type === 'dossier' ? 'programme' : 'billet')
  const [confirm, setConfirm] = useState<'nouveau' | 'desactiver' | null>(null)
  const [aSupprimer, setASupprimer] = useState<Doc | null>(null)
  const [verif, setVerif] = useState<Doc | null>(null)
  const [busyDoc, setBusyDoc] = useState<number | null>(null)
  const [copie, setCopie] = useState(false)

  const q = useQuery<Suivi>({ queryKey: cle, queryFn: async () => (await api.get(base)).data, enabled: !!id })
  const s = q.data
  const lien = s?.lien ?? null
  const url = lien ? `${window.location.origin}/suivi/${lien.token}` : ''
  const maj = (next: Suivi) => qc.setQueryData(cle, next)
  const echec = (defaut: string) => (e: unknown) => toast.push({ title: erreur(e, defaut), tone: 'error' })

  const mCreer = useMutation({
    mutationFn: async (nouveau: boolean) => (await api.post(`${base}/lien`, { nouveau })).data as Suivi,
    onSuccess: (n, nouveau) => { maj(n); if (nouveau) toast.push({ title: "Nouveau lien créé, l'ancien ne fonctionne plus", tone: 'success' }) },
    onError: echec("Le lien n'a pas pu être créé."),
  })
  const mEnvoye = useMutation({ mutationFn: async (canal: 'whatsapp' | 'copie') => (await api.post(`${base}/lien/envoye`, { canal })).data as Suivi, onSuccess: maj })
  const mEmail = useMutation({
    mutationFn: async () => (await api.post(`${base}/lien/email`)).data as Suivi,
    onSuccess: (n) => { maj(n); toast.push({ title: 'Lien envoyé par email', tone: 'success' }) },
    onError: echec("L'email n'a pas pu être envoyé."),
  })
  const mDesactiver = useMutation({
    mutationFn: async () => (await api.delete(`${base}/lien`)).data as Suivi,
    onSuccess: (n) => { maj(n); toast.push({ title: 'Lien désactivé', tone: 'success' }) },
    onError: echec('Désactivation impossible.'),
  })
  const mDoc = useMutation({
    mutationFn: async (f: File) => {
      const fd = new FormData()
      fd.append('file', f)
      fd.append('categorie', categorie)
      return (await api.post(`${base}/documents`, fd)).data as Suivi
    },
    onSuccess: (n) => { maj(n); toast.push({ title: 'Document ajouté au suivi du client', tone: 'success' }) },
    onError: echec("Le document n'a pas pu être ajouté."),
  })
  const mSuppr = useMutation({
    mutationFn: async (docId: number) => { await api.delete(`/suivi-documents/${docId}`) },
    onSuccess: () => { qc.invalidateQueries({ queryKey: cle }); toast.push({ title: 'Document retiré', tone: 'success' }) },
    onError: echec('Suppression impossible.'),
  })

  const message = () => `Bonjour ${s?.client?.prenom || s?.client?.nom || ''}`.trim()
    + `,\n\nVous pouvez suivre votre dossier ${s?.reference ?? ''} (avancement, documents, règlement) ici :\n${url}\n\nCe lien est personnel.\n${agence?.name ?? ''}`
  const whatsapp = () => {
    if (!s?.client?.telephone) { toast.push({ title: "Ce client n'a pas de téléphone : copiez le lien.", tone: 'error' }); return }
    if (openWhatsApp(s.client.telephone, message())) mEnvoye.mutate('whatsapp')
    else toast.push({ title: 'Numéro de téléphone invalide : copiez le lien.', tone: 'error' })
  }
  const copier = async () => {
    try {
      await navigator.clipboard.writeText(url)
      setCopie(true); setTimeout(() => setCopie(false), 1800)
      mEnvoye.mutate('copie')
    } catch { toast.push({ title: 'Copie impossible : ' + url, tone: 'error' }) }
  }
  const telecharger = async (d: Doc) => {
    setBusyDoc(d.id)
    try {
      const res = await api.get(`/suivi-documents/${d.id}/download`, { responseType: 'blob' })
      const u = URL.createObjectURL(res.data)
      const a = document.createElement('a')
      a.href = u; a.download = d.original_name || `document-${d.id}`
      a.click(); URL.revokeObjectURL(u)
    } catch { toast.push({ title: 'Téléchargement impossible.', tone: 'error' }) } finally { setBusyDoc(null) }
  }

  const aVerifier = s?.justificatifs.filter((j) => j.statut === 'en_verification') ?? []
  const traites = s?.justificatifs.filter((j) => j.statut !== 'en_verification') ?? []

  return (
    <SectionFiche titre="Suivi client" Icone={Smartphone}
      actions={
        <>
          {aVerifier.length > 0 && <Etat ton="orange">{aVerifier.length} à vérifier</Etat>}
          {lien && (
            <ActionsMenu label="Actions du lien" items={[
              { label: 'Aperçu', icon: <Eye size={15} />, onClick: () => window.open(`${url}?apercu=1`, '_blank', 'noopener') },
              { label: 'Envoyer par email', icon: <Mail size={15} />, disabled: !s?.client?.email || !lien.utilisable || mEmail.isPending, onClick: () => mEmail.mutate() },
              { label: 'Nouveau lien', icon: <RefreshCw size={15} />, onClick: () => setConfirm('nouveau') },
              { label: 'Désactiver', icon: <Ban size={15} />, tone: 'danger', onClick: () => setConfirm('desactiver') },
            ]} />
          )}
        </>
      }>
      <div className="space-y-5">
        {q.isLoading ? <Skeleton className="h-16 w-full" /> : q.isError ? <LoadError what="le suivi client" onRetry={() => q.refetch()} /> : s && (
          <>
            {/* Lien */}
            {!lien ? (
              <div>
                <p className="text-sm text-gray-600 dark:text-gray-300">{type === 'dossier'
                  ? 'Un seul lien pour tout le voyage : chaque achat, ses documents, le règlement et les échéances. Le client le suit depuis son téléphone, sans compte.'
                  : 'Le client suit son dossier depuis son téléphone, sans compte : avancement, documents, règlement.'}</p>
                <Button variant="contained" color="secondary" fullWidth disabled={mCreer.isPending} onClick={() => mCreer.mutate(false)} sx={{ mt: 1.5, minHeight: 44 }}
                  startIcon={mCreer.isPending ? <CircularProgress size={16} color="inherit" /> : <Send size={18} />}>
                  Créer le lien de suivi
                </Button>
              </div>
            ) : (
              <div className="space-y-2">
                {lien.utilisable ? (
                  <div className="grid grid-cols-2 gap-2">
                    <Button variant="contained" color="secondary" onClick={whatsapp} startIcon={<MessageCircle size={18} />} sx={{ minHeight: 42 }}>WhatsApp</Button>
                    <Button variant="outlined" onClick={copier} startIcon={copie ? <Check size={18} /> : <Copy size={18} />} sx={{ minHeight: 42 }}>{copie ? 'Copié' : 'Copier le lien'}</Button>
                  </div>
                ) : (
                  <Button variant="contained" color="secondary" fullWidth disabled={mCreer.isPending} onClick={() => mCreer.mutate(false)} sx={{ minHeight: 42 }}
                    startIcon={mCreer.isPending ? <CircularProgress size={16} color="inherit" /> : <RefreshCw size={18} />}>
                    Lien expiré : en créer un nouveau
                  </Button>
                )}
                <p className="text-[0.8rem] text-gray-500 dark:text-gray-400">
                  {[
                    lien.envoye_le ? `Envoyé ${timeAgo(lien.envoye_le)} ${CANAL[lien.envoye_par_canal ?? ''] ?? ''}`.trim() : 'Pas encore envoyé',
                    lien.derniere_ouverture ? `ouvert ${lien.ouvertures} fois, ${timeAgo(lien.derniere_ouverture)}` : 'jamais ouvert',
                    lien.utilisable ? `valable jusqu'au ${formatDateShort(lien.expire_le)}` : null,
                  ].filter(Boolean).join(', ')}
                </p>
              </div>
            )}

            {/* Justificatifs à vérifier */}
            {aVerifier.length > 0 && (
              <div>
                <h4 className="mb-2 text-[0.8rem] font-semibold text-gray-600 dark:text-gray-300">Justificatifs de paiement reçus</h4>
                <ul className="space-y-2">
                  {aVerifier.map((j) => (
                    <li key={j.id} className="flex items-center justify-between gap-3 rounded-[10px] border border-[#F07A1C]/30 bg-[#F07A1C]/[0.05] p-3">
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold tabular-nums text-gray-900 dark:text-gray-100">{j.montant ? money(j.montant) : 'Montant non précisé'}</span>
                        <span className="block truncate text-[0.8rem] text-gray-500 dark:text-gray-400">{[timeAgo(j.created_at), j.original_name].filter(Boolean).join(', ')}</span>
                      </span>
                      <Button size="small" variant="contained" onClick={() => setVerif(j)} sx={{ flexShrink: 0, minHeight: 36 }}>Vérifier</Button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {traites.length > 0 && (
              <ul className="space-y-0.5 text-[0.8rem] text-gray-500 dark:text-gray-400">
                {traites.slice(0, 5).map((j) => (
                  <li key={j.id} className="flex items-center justify-between gap-2">
                    <span className="inline-flex min-w-0 items-center gap-1.5 truncate">
                      <Receipt size={16} className="shrink-0" />
                      {`Justificatif${j.montant ? ` de ${money(j.montant)}` : ''}, ${j.statut === 'valide' ? 'encaissé' : `refusé${j.motif ? ` : ${j.motif}` : ''}`}`}
                    </span>
                    <IconButton size="small" aria-label="Télécharger le justificatif" disabled={busyDoc === j.id} onClick={() => telecharger(j)}><Download size={18} /></IconButton>
                  </li>
                ))}
              </ul>
            )}

            {/* Documents remis */}
            <div>
              <h4 className="mb-2 text-[0.8rem] font-semibold text-gray-600 dark:text-gray-300">Documents remis au client</h4>
              {s.documents.length > 0 && (
                <ul className="mb-3 divide-y divide-[#052468]/[0.07] rounded-xl border border-[#052468]/[0.1] dark:divide-white/[0.07] dark:border-white/[0.1]">
                  {s.documents.map((d) => (
                    <li key={d.id} className="flex items-center gap-3 py-1.5 pl-3 pr-1.5">
                      <FileText size={18} className="shrink-0 text-[var(--ut-navy)] dark:text-[var(--ut-bleu)]" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-gray-900 dark:text-gray-100">{d.label || CATEGORIES.find((c) => c.value === d.categorie)?.label || 'Document'}</span>
                        <span className="block truncate text-[0.8rem] text-gray-500 dark:text-gray-400">{d.original_name}</span>
                      </span>
                      <IconButton aria-label="Télécharger" disabled={busyDoc === d.id} onClick={() => telecharger(d)}><Download size={20} /></IconButton>
                      <IconButton aria-label="Retirer ce document" onClick={() => setASupprimer(d)} sx={{ '&:hover': { color: 'error.main' } }}><Trash2 size={20} /></IconButton>
                    </li>
                  ))}
                </ul>
              )}
              <div className="flex items-end gap-2">
                <ChampListe className="flex-1" label="Type de document" value={categorie} onChange={setCategorie} options={CATEGORIES} />
                <input ref={fileRef} type="file" accept=".pdf,.jpg,.jpeg,.png" className="sr-only" tabIndex={-1}
                  onChange={(e) => {
                    const f = e.target.files?.[0]
                    e.target.value = ''
                    if (!f) return
                    if (f.size > 10 * 1024 * 1024) { toast.push({ title: 'Le fichier dépasse 10 Mo.', tone: 'error' }); return }
                    mDoc.mutate(f)
                  }} />
                <Button variant="outlined" disabled={mDoc.isPending} onClick={() => fileRef.current?.click()} sx={{ flexShrink: 0, minHeight: 46 }}
                  startIcon={mDoc.isPending ? <CircularProgress size={16} color="inherit" /> : <Upload size={18} />}>
                  Ajouter
                </Button>
              </div>
            </div>
          </>
        )}
      </div>

      <ConfirmDialog open={confirm === 'nouveau'} tone="primary" title="Créer un nouveau lien ?" confirmLabel="Créer" message="L'ancien lien cessera de fonctionner. Vous devrez envoyer le nouveau au client."
        onCancel={() => setConfirm(null)} onConfirm={() => { setConfirm(null); mCreer.mutate(true) }} />
      <ConfirmDialog open={confirm === 'desactiver'} title="Désactiver le lien ?" confirmLabel="Désactiver" message="Le client ne pourra plus ouvrir son suivi avec ce lien."
        onCancel={() => setConfirm(null)} onConfirm={() => { setConfirm(null); mDesactiver.mutate() }} />
      <ConfirmDialog open={!!aSupprimer} title="Retirer ce document ?" confirmLabel="Retirer" message="Le fichier sera supprimé et le client ne le verra plus."
        onCancel={() => setASupprimer(null)} onConfirm={() => { if (aSupprimer) mSuppr.mutate(aSupprimer.id); setASupprimer(null) }} />

      {verif && s && (
        <VerifierModal key={verif.id} doc={verif} reste={s.reglement.reste} factures={s.factures_a_regler ?? null} factureDossier={s.facture_dossier ?? null} onClose={() => setVerif(null)}
          onDone={(n) => { maj(n); setVerif(null); qc.invalidateQueries({ queryKey: ['factures'] }); qc.invalidateQueries({ queryKey: ['paiements'] }); onPaiement?.() }} />
      )}
    </SectionFiche>
  )
}

/** Aperçu du justificatif, puis encaisser ou refuser. */
function VerifierModal({ doc, reste, factures, factureDossier, onClose, onDone }: {
  doc: Doc; reste: number; factures: Suivi['factures_a_regler']; factureDossier: Suivi['facture_dossier']; onClose: () => void; onDone: (n: Suivi) => void
}) {
  const toast = useToast()
  // Dossier sans facture unique : l'agent dit quelle facture ce paiement règle
  const choix = factures && factures.length > 1 ? factures : null
  const [factureId, setFactureId] = useState(choix ? String(choix[0].id) : '')
  const resteVise = choix ? (choix.find((f) => String(f.id) === factureId)?.reste ?? reste) : reste
  const [montant, setMontant] = useState<number | null>(Math.round(doc.montant ?? reste))
  const [mode, setMode] = useState('wave')
  const [reference, setReference] = useState('')
  const [refus, setRefus] = useState(false)
  const [motif, setMotif] = useState('')

  const apercu = useQuery({
    queryKey: ['suivi-justificatif', doc.id],
    queryFn: async () => {
      const res = await api.get(`/suivi-documents/${doc.id}/download`, { responseType: 'blob' })
      return URL.createObjectURL(new Blob([res.data], { type: doc.mime_type || 'application/octet-stream' }))
    },
    staleTime: Infinity, gcTime: 0,
  })
  const m = useMutation({
    mutationFn: async (action: 'valider' | 'refuser') => (await api.post(`/suivi-documents/${doc.id}/${action}`,
      action === 'valider' ? { montant: Number(montant), mode_paiement: mode, reference: reference.trim() || null, facture_id: choix ? Number(factureId) : null } : { motif: motif.trim() })).data as Suivi,
    onSuccess: (n, action) => { toast.push({ title: action === 'valider' ? 'Paiement enregistré' : 'Justificatif refusé, le client voit le motif', tone: 'success' }); onDone(n) },
    onError: (e) => toast.push({ title: erreur(e, 'Enregistrement impossible.'), tone: 'error' }),
  })
  const image = (doc.mime_type || '').startsWith('image/')

  return (
    <Modal open onClose={onClose} title="Vérifier le justificatif" widthClass="max-w-3xl">
      <div className="grid gap-5 md:grid-cols-2">
        <div className="flex min-h-[14rem] items-center justify-center overflow-hidden rounded-xl border border-[#052468]/[0.1] bg-[#F3F6FB] dark:border-white/[0.1] dark:bg-[#151f35]">
          {apercu.isLoading ? <CircularProgress size={24} />
            : apercu.isError ? <p className="p-4 text-sm text-gray-500 dark:text-gray-400">Aperçu indisponible.</p>
              : image ? <img src={apercu.data} alt="Justificatif envoyé par le client" className="max-h-[60vh] w-auto object-contain" />
                : <iframe src={apercu.data} title="Justificatif envoyé par le client" className="h-[60vh] w-full" />}
        </div>
        {refus ? (
          <form noValidate className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (motif.trim()) m.mutate('refuser') }}>
            <Champ label="Motif du refus" requis lignes={4} maxLength={300} autoFocus aide="Le client le verra." placeholder="Ex. Paiement non reçu sur notre compte, merci de vérifier."
              value={motif} onChange={setMotif} />
            <div className="grid grid-cols-2 gap-2">
              <Button variant="outlined" onClick={() => setRefus(false)} disabled={m.isPending} sx={{ minHeight: 42 }}>Retour</Button>
              <Button type="submit" variant="contained" color="error" disabled={!motif.trim() || m.isPending} sx={{ minHeight: 42 }}
                startIcon={m.isPending ? <CircularProgress size={16} color="inherit" /> : <Ban size={18} />}>
                Refuser
              </Button>
            </div>
          </form>
        ) : (
          <form noValidate className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (Number(montant) > 0) m.mutate('valider') }}>
            <p className="text-sm text-gray-600 dark:text-gray-300">Vérifiez que l'argent est bien arrivé sur le compte de l'agence avant d'encaisser.</p>
            {choix && (
              <ChampListe label="Facture réglée" value={factureId} onChange={setFactureId}
                options={choix.map((f) => ({ value: String(f.id), label: `${f.numero}, reste ${money(f.reste)}` }))} />
            )}
            <ChampMontant label="Montant reçu" requis grand value={montant} onChange={setMontant}
              aide={factureDossier ? `Reste à payer sur la facture du dossier ${factureDossier.numero} : ${money(reste)}. Le paiement se répartit sur ses achats.` : `Reste à payer : ${money(resteVise)}.`} />
            {Number(montant) > resteVise && <Alert severity="warning" sx={{ borderRadius: '10px' }}>Le montant dépasse le reste à payer.</Alert>}
            <div className="grid grid-cols-2 gap-3">
              <ChampListe label="Mode" value={mode} onChange={setMode} options={MODES_SANS_AVOIR} />
              <Champ label="Référence" maxLength={255} placeholder="Facultatif" value={reference} onChange={setReference} />
            </div>
            <div className="space-y-2 pt-1">
              <Button type="submit" variant="contained" color="secondary" fullWidth disabled={m.isPending || !(Number(montant) > 0)} sx={{ minHeight: 44 }}
                startIcon={m.isPending ? <CircularProgress size={16} color="inherit" /> : <Check size={18} />}>
                Valider l'encaissement
              </Button>
              <Button color="error" fullWidth onClick={() => setRefus(true)} disabled={m.isPending} sx={{ minHeight: 42 }}>Refuser le justificatif</Button>
            </div>
          </form>
        )}
      </div>
    </Modal>
  )
}
