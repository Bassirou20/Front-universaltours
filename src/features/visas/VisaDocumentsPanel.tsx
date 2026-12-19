// src/features/visas/VisaDocumentsPanel.tsx
// Pièces justificatives d'une demande de visa, rangées par demandeur.
// Stockage privé : aperçu et téléchargement passent par l'API authentifiée.
import React, { useRef, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import IconButton from '@mui/material/IconButton'
import TextField from '@mui/material/TextField'
import Tooltip from '@mui/material/Tooltip'
import { FolderArchive, Upload, Download, Trash2, FileText, Eye } from '../../ui/icons'
import { Champ, ChampListe, PiedFormulaire } from '../../ui/Champs'
import { SectionFiche } from '../../ui/Fiche'
import { api } from '../../lib/axios'
import { cx } from '../../lib/helpers'
import { useToast } from '../../ui/Toasts'
import { Modal } from '../../ui/Modal'
import { ConfirmDialog } from '../../ui/ConfirmDialog'
import { visaKeys } from './visaApi'
import {
  DOC_TYPE_LABEL, DOC_STATUT_LABEL, DOC_STATUT_TONE, fullName, formatBytes, downloadBlob, 
  type DemandeVisa, type DocStatut, type DocType, type VisaDoc,
} from './visaShared'
import { toastErreur, toastTropLourd } from '../../lib/erreurs'

const MAX_BYTES = 5 * 1024 * 1024

export function VisaDocumentsPanel({ demande }: { demande: DemandeVisa }) {
  const qc = useQueryClient()
  const toast = useToast()
  const fileRef = useRef<HTMLInputElement>(null)
  const demandeurs = demande.demandeurs ?? []
  const docs = demande.documents ?? []
  const seul = demandeurs.length === 1

  const [demandeurId, setDemandeurId] = useState<string>(() => String(demandeurs[0]?.id ?? ''))
  const [type, setType] = useState<DocType>('passeport')
  const [busyId, setBusyId] = useState<number | null>(null)
  const [preview, setPreview] = useState<{ doc: VisaDoc; url: string } | null>(null)
  const [toDelete, setToDelete] = useState<VisaDoc | null>(null)
  // Rejet : le motif est montré au client sur son lien de suivi
  const [toReject, setToReject] = useState<VisaDoc | null>(null)
  const [motif, setMotif] = useState('')

  const refresh = () => {
    qc.invalidateQueries({ queryKey: visaKeys.one(demande.id) })
    qc.invalidateQueries({ queryKey: visaKeys.list })
  }

  const mUpload = useMutation({
    mutationFn: async (file: File) => {
      const fd = new FormData()
      fd.append('file', file)
      fd.append('type', type)
      if (demandeurId) fd.append('demandeur_id', demandeurId)
      await api.post(`/demandes-visa/${demande.id}/documents`, fd, { headers: { 'Content-Type': 'multipart/form-data' } })
    },
    onSuccess: () => { refresh(); toast.push({ title: 'Pièce ajoutée', tone: 'success' }) },
    onError: (err) => toast.push(toastErreur("Le document n'a pas pu être ajouté", err)),
  })

  const mPatch = useMutation({
    mutationFn: async ({ id, body }: { id: number; body: Record<string, any> }) => { await api.patch(`/evisa-documents/${id}`, body) },
    onMutate: ({ id }) => setBusyId(id),
    onSettled: () => setBusyId(null),
    onSuccess: refresh,
    onError: (err) => toast.push(toastErreur("Votre réponse sur le document n'a pas pu être enregistrée", err)),
  })

  const mDelete = useMutation({
    mutationFn: async (id: number) => { await api.delete(`/evisa-documents/${id}`) },
    onMutate: (id) => setBusyId(id),
    onSettled: () => setBusyId(null),
    onSuccess: () => { refresh(); toast.push({ title: 'Pièce supprimée', tone: 'success' }) },
    onError: (e) => toast.push(toastErreur("Le document n'a pas pu être supprimé", e)),
  })

  const fetchBlob = async (doc: VisaDoc) => {
    const res = await api.get(`/evisa-documents/${doc.id}/download`, { responseType: 'blob' })
    return doc.mime_type ? new Blob([res.data], { type: doc.mime_type }) : (res.data as Blob)
  }
  const download = async (doc: VisaDoc) => {
    setBusyId(doc.id)
    try { downloadBlob(await fetchBlob(doc), (doc.original_name || `piece-${doc.id}`).replace(/[^\w\-.]+/g, '_')) }
    catch (e) { toast.push(toastErreur("Le document n'a pas pu être téléchargé", e)) }
    finally { setBusyId(null) }
  }
  const openPreview = async (doc: VisaDoc) => {
    setBusyId(doc.id)
    try {
      const url = URL.createObjectURL(await fetchBlob(doc))
      setPreview((p) => { if (p) URL.revokeObjectURL(p.url); return { doc, url } })
    } catch (e) { toast.push(toastErreur("Le document n'a pas pu être affiché", e)) }
    finally { setBusyId(null) }
  }
  const closePreview = () => setPreview((p) => { if (p) URL.revokeObjectURL(p.url); return null })

  // Groupes : un par demandeur, puis les pièces communes au dossier
  const groups = [
    ...demandeurs.map((d) => ({ key: String(d.id), title: fullName(d) || d.nom, items: docs.filter((x) => x.demandeur_id === d.id) })),
    { key: 'commun', title: 'Pièces communes au dossier', items: docs.filter((x) => !x.demandeur_id || !demandeurs.some((d) => d.id === x.demandeur_id)) },
  ].filter((g) => g.items.length > 0)

  return (
    <SectionFiche titre="Pièces justificatives" Icone={FolderArchive}
      actions={<span className="text-xs font-medium text-gray-600 dark:text-gray-300">{docs.length} pièce{docs.length > 1 ? 's' : ''}</span>}>
      <div className="space-y-4">
        {demande.statut !== 'annule' && (
          <div className="grid grid-cols-1 items-end gap-3 rounded-xl border-2 border-dashed border-[#052468]/[0.14] bg-[#F8FAFD] p-3.5 dark:border-white/[0.14] dark:bg-white/[0.02] sm:grid-cols-[1fr_1fr_auto]">
            {!seul && (
              <ChampListe label="Pour" value={demandeurId} onChange={setDemandeurId}
                options={[...demandeurs.map((d) => ({ value: String(d.id), label: fullName(d) || d.nom })), { value: '', label: 'Tout le dossier' }]} />
            )}
            <ChampListe className={cx(seul && 'sm:col-span-2')} label="Type de pièce" value={type} onChange={(v) => setType(v as DocType)}
              options={(Object.keys(DOC_TYPE_LABEL) as DocType[]).map((t) => ({ value: t, label: DOC_TYPE_LABEL[t] }))} />
            <div>
              <input ref={fileRef} type="file" accept=".pdf,.jpg,.jpeg,.png" className="sr-only" tabIndex={-1} aria-label="Fichier à ajouter"
                onChange={(e) => {
                  const f = e.target.files?.[0]
                  e.target.value = ''
                  if (!f) return
                  if (f.size > MAX_BYTES) { toast.push(toastTropLourd(f, MAX_BYTES / 1024 / 1024)); return }
                  mUpload.mutate(f)
                }} />
              <Button variant="contained" fullWidth onClick={() => fileRef.current?.click()} disabled={mUpload.isPending} sx={{ minHeight: 40, whiteSpace: 'nowrap' }}
                startIcon={mUpload.isPending ? <CircularProgress size={16} color="inherit" /> : <Upload size={18} />}>Ajouter un fichier</Button>
            </div>
            <p className="text-xs text-gray-500 dark:text-gray-400 sm:col-span-3">PDF, JPG ou PNG, 5 Mo maximum.</p>
          </div>
        )}

        {groups.length === 0 ? (
          <p className="py-2 text-sm text-gray-500 dark:text-gray-400">Aucune pièce déposée pour le moment.</p>
        ) : groups.map((g) => (
          <div key={g.key}>
            {!seul && <h4 className="mb-2 text-[13px] font-semibold text-gray-600 dark:text-gray-300">{g.title}</h4>}
            <ul className="divide-y divide-[#052468]/[0.07] overflow-hidden rounded-xl border border-[#052468]/[0.1] dark:divide-white/[0.07] dark:border-white/[0.1]">
              {g.items.map((doc) => (
                <li key={doc.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2.5">
                  <span aria-hidden className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[#052468]/[0.06] text-[var(--ut-navy)] dark:bg-white/[0.07] dark:text-[var(--ut-bleu)]"><FileText size={18} /></span>
                  <div className="min-w-0 flex-1 basis-40">
                    <div className="truncate text-sm font-semibold text-gray-900 dark:text-gray-100">{doc.label || DOC_TYPE_LABEL[doc.type]}</div>
                    <div className="truncate text-xs text-gray-500 dark:text-gray-400">
                      {doc.depose_par_client && <span className="font-semibold text-[var(--ut-orange-texte)] dark:text-[#fdba74]">Envoyée par le client, </span>}
                      {doc.original_name || 'Fichier'}, {formatBytes(doc.size)}
                    </div>
                    {doc.statut === 'rejete' && doc.motif_rejet && <div className="text-xs text-red-700 dark:text-red-300">Motif : {doc.motif_rejet}</div>}
                  </div>
                  <div className="flex w-full items-center justify-end gap-1 sm:w-auto">
                    <TextField select size="small" value={doc.statut} disabled={busyId === doc.id}
                      onChange={(e) => {
                        const statut = e.target.value as DocStatut
                        if (statut === 'rejete') { setMotif(doc.motif_rejet ?? ''); setToReject(doc) }
                        else mPatch.mutate({ id: doc.id, body: { statut } })
                      }}
                      slotProps={{ select: { native: true, inputProps: { 'aria-label': 'Statut de la pièce', className: cx('font-semibold', DOC_STATUT_TONE[doc.statut]) } } }}
                      sx={{ '& .MuiNativeSelect-select': { py: '5px', fontSize: 13, borderRadius: '10px' } }}>
                      {(Object.keys(DOC_STATUT_LABEL) as DocStatut[]).map((s) => <option key={s} value={s}>{DOC_STATUT_LABEL[s]}</option>)}
                    </TextField>
                    {!seul && (
                      <TextField select size="small" value={String(doc.demandeur_id ?? '')} disabled={busyId === doc.id}
                        onChange={(e) => mPatch.mutate({ id: doc.id, body: { demandeur_id: e.target.value ? Number(e.target.value) : null } })}
                        slotProps={{ select: { native: true, inputProps: { 'aria-label': 'Demandeur concerné' } } }}
                        sx={{ maxWidth: 160, '& .MuiNativeSelect-select, & .MuiSelect-select': { py: '5px', fontSize: 13 } }}>
                        {demandeurs.map((d) => <option key={d.id} value={String(d.id)}>{fullName(d) || d.nom}</option>)}
                        <option value="">Tout le dossier</option>
                      </TextField>
                    )}
                    <Tooltip title="Aperçu"><span><IconButton size="small" onClick={() => openPreview(doc)} disabled={busyId === doc.id} aria-label="Aperçu">
                      {busyId === doc.id ? <CircularProgress size={16} color="inherit" /> : <Eye size={18} />}
                    </IconButton></span></Tooltip>
                    <Tooltip title="Télécharger"><span><IconButton size="small" onClick={() => download(doc)} disabled={busyId === doc.id} aria-label="Télécharger"><Download size={18} /></IconButton></span></Tooltip>
                    <Tooltip title="Supprimer"><span><IconButton size="small" onClick={() => setToDelete(doc)} disabled={busyId === doc.id} aria-label="Supprimer" sx={{ '&:hover': { color: 'error.main' } }}><Trash2 size={18} /></IconButton></span></Tooltip>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <Modal open={!!preview} onClose={closePreview} title={preview ? (preview.doc.label || DOC_TYPE_LABEL[preview.doc.type]) : 'Aperçu'} widthClass="max-w-4xl">
        {preview && ((preview.doc.mime_type || '').startsWith('image/') ? (
          <div className="flex justify-center bg-gray-50 dark:bg-black/20 rounded-xl p-2">
            <img src={preview.url} alt={preview.doc.original_name || 'Aperçu'} className="max-h-[70vh] w-auto object-contain rounded-lg" />
          </div>
        ) : (
          <iframe src={preview.url} title="Aperçu du document" className="w-full h-[70vh] rounded-xl border border-black/[0.06] dark:border-white/[0.08]" />
        ))}
      </Modal>

      <Modal open={!!toReject} onClose={() => setToReject(null)} title="Rejeter cette pièce" widthClass="max-w-md" guardUnsaved={false}>
        <form noValidate onSubmit={(e) => {
          e.preventDefault()
          if (toReject) mPatch.mutate({ id: toReject.id, body: { statut: 'rejete', motif_rejet: motif.trim() || null } })
          setToReject(null)
        }}>
          <Champ label="Motif" aide="Le client le verra sur son lien de suivi." lignes={3} maxLength={300} autoFocus value={motif} onChange={setMotif}
            placeholder="Par exemple : fond non blanc, merci de refaire la photo." />
          <PiedFormulaire onAnnuler={() => setToReject(null)} danger libelle="Rejeter" />
        </form>
      </Modal>

      <ConfirmDialog
        open={!!toDelete}
        itemName={toDelete ? (toDelete.label || DOC_TYPE_LABEL[toDelete.type]) : undefined}
        message="Le fichier sera définitivement supprimé du dossier."
        onCancel={() => setToDelete(null)}
        onConfirm={() => { if (toDelete) mDelete.mutate(toDelete.id); setToDelete(null) }}
      />
    </SectionFiche>
  )
}

export default VisaDocumentsPanel
