// src/features/voyages/AnnonceModal.tsx
// Annonce d'un voyage ou d'un départ : l'affiche de l'agence et un texte à jour,
// à partager (téléphone), à coller dans WhatsApp (ordinateur) ou à télécharger.
import React, { useEffect, useMemo, useRef, useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'
import { CalendarDays, Check, Copy, Download, Image as ImageIcon, MessageCircle, Phone, RefreshCw, Save, Share } from '../../ui/icons'
import { ActionLibelle, Champ, ChampListe, Pastilles, PiedFenetre } from '../../ui/Champs'
import { api } from '../../lib/axios'
import { cx, money } from '../../lib/helpers'
import { normalizePhone } from '../../lib/whatsapp'
import { useAgency } from '../../hooks/useAgency'
import { useAuth } from '../../store/auth'
import { LoadError } from '../../ui/LoadError'
import { Modal } from '../../ui/Modal'
import { useToast } from '../../ui/Toasts'
import { downloadBlob } from '../visas/visaShared'
import { accroches } from './accroches'
import { dateFr, pluriel, useRafraichir, vk, type Depart, type Tarif, type Voyage } from './voyageShared'
import { AfficheImage, AjouterAffiche, nomFichier, useAffiche, useAjouterAffiches } from './affiches'
import { toastCopie, toastErreur } from '../../lib/erreurs'

const prixDe = (t: Tarif, d?: Depart | null) => Number(d?.prix?.[String(t.id)] ?? t.prix)

type Contact = 'moi' | 'agence' | 'deux'
type Agence = { name?: string; phone?: string | null } | null | undefined
type Agent = { nom: string; telephone: string | null }

/** Fin de l'annonce : à qui réserver, avec un lien direct vers le WhatsApp de l'agent. */
function piedAnnonce(v: Voyage, contact: Contact, agent: Agent, agence: Agence) {
  const ligneAgence = [agence?.name, agence?.phone].filter(Boolean).join(', ')
  if (contact === 'agence' || !agent.telephone) return `Réservez votre place : ${ligneAgence}`
  const lien = `https://wa.me/${normalizePhone(agent.telephone)}?text=${encodeURIComponent(`Bonjour, je souhaite des informations : ${v.nom}`)}`
  return [
    `Réservez votre place : ${[agent.nom, contact === 'moi' ? agence?.name : '', agent.telephone].filter(Boolean).join(', ')}`,
    `WhatsApp : ${lien}`, ...(contact === 'deux' && ligneAgence ? [`Agence : ${ligneAgence}`] : []),
  ].join('\n')
}

function texteAnnonce(v: Voyage, depart: Depart | null, accroche: string, pied: string) {
  const inclus = (v.inclus ?? '').split(/\r?\n/).map((l) => l.replace(/^\s*[-*•–]\s*/, '').trim()).filter(Boolean).map((l) => `- ${l}`)
  const tarifs = v.tarifs.filter((t) => t.actif)
  const reste = (d: Depart) => (d.restantes !== null && d.restantes > 0 && d.restantes <= 5 ? `plus que ${pluriel(d.restantes, 'place')}` : '')
  // Un départ qui a ses propres prix les montre à côté de sa date
  const propres = (d: Depart) => tarifs.filter((t) => prixDe(t, d) !== t.prix).map((t) => `${t.libelle} : ${money(prixDe(t, d))}`).join(', ')
  const dates = depart ? [] : (v.departs ?? []).filter((d) => !d.passe && d.statut === 'ouvert' && !d.prive && d.restantes !== 0).slice(0, 6)
  return [
    accroche, '', `*${v.nom}*`, [v.duree, v.destination].filter(Boolean).join(', '), '',
    ...(depart ? [`Départ : ${dateFr(depart.date_depart)}${depart.date_retour ? `, retour ${dateFr(depart.date_retour)}` : ''}`, ...[depart.rendez_vous && `Rendez-vous : ${depart.rendez_vous}`,
      depart.date_limite && `Inscriptions jusqu'au ${dateFr(depart.date_limite)}`, reste(depart).replace(/^p/, 'P')].filter((l): l is string => !!l), ''] : []),
    ...(dates.length ? ['Prochains départs :', ...dates.map((d) => { const x = [reste(d), propres(d)].filter(Boolean).join(' ; '); return `- ${dateFr(d.date_depart)}${x ? ` (${x})` : ''}` }), ''] : []),
    'Tarifs :', ...tarifs.map((t) => `- ${t.libelle} : ${money(prixDe(t, depart))}`), '',
    ...(inclus.length ? ['Ce qui est inclus :', ...inclus, ''] : []),
    pied,
  ].filter((l, i, a) => !(l === '' && (a[i - 1] === '' || i === 0))).join('\n').replace(/\n{3,}/g, '\n\n')
}

/** Le presse-papiers n'accepte que le PNG. */
async function enPng(b: Blob): Promise<Blob> {
  const img = await createImageBitmap(b)
  const c = document.createElement('canvas')
  c.width = img.width; c.height = img.height
  c.getContext('2d')!.drawImage(img, 0, 0)
  return new Promise((ok, non) => c.toBlob((x) => (x ? ok(x) : non(new Error('png'))), 'image/png'))
}
const partageFichiers = () => {
  try { return !!navigator.canShare?.({ files: [new File(['x'], 'a.jpg', { type: 'image/jpeg' })] }) } catch { return false }
}

export function AnnonceModal({ voyageId, departId, open, onClose }: { voyageId: number; departId?: number; open: boolean; onClose: () => void }) {
  const { agency } = useAgency()
  const toast = useToast()
  const q = useQuery({ queryKey: vk.voyage(voyageId), queryFn: async () => (await api.get(`/voyages/${voyageId}`)).data as Voyage, enabled: open })
  const v = q.data
  const [dep, setDep] = useState<number | null>(null)
  const [choix, setChoix] = useState<number | null>(null)
  const [texte, setTexte] = useState('')
  const [accroche, setAccroche] = useState('')
  const { user, refreshMe } = useAuth()
  const permis = agency?.voyage_reglages?.numero_agent !== false && user?.role !== 'super_admin'
  const agent: Agent = { nom: [user?.prenom, user?.nom].filter(Boolean).join(' '), telephone: user?.telephone?.trim() || null }
  const [contact, setContact] = useState<Contact>('agence')
  const [numero, setNumero] = useState('')
  const [erreur, setErreur] = useState('')
  const champAccroche = useRef<HTMLInputElement>(null)
  const rafraichir = useRafraichir()
  const [modifie, setModifie] = useState(false)
  const [copie, setCopie] = useState(false)
  const depart = v?.departs?.find((d) => d.id === dep) ?? null
  const pied = v ? piedAnnonce(v, permis ? contact : 'agence', agent, agency) : ''
  const ajout = useAjouterAffiches(voyageId, dep)
  const affiches = useMemo(() => v?.affiches ?? [], [v?.affiches])

  useEffect(() => { if (open) { setDep(departId ?? null); setModifie(false); setCopie(false) } }, [open, departId])
  // Son numéro d'abord s'il l'a renseigné, sinon celui de l'agence
  useEffect(() => { if (open) { setContact(permis && agent.telephone ? 'moi' : 'agence'); setNumero('') } }, [open, permis]) // eslint-disable-line react-hooks/exhaustive-deps
  // Affiche proposée : celle du départ choisi, sinon une affiche générale
  useEffect(() => {
    if (!open || !v) return
    const p = affiches.find((x) => dep && x.depart_id === dep) ?? affiches.find((x) => !x.depart_id) ?? (dep ? null : affiches[0]) ?? null
    setChoix(p?.id ?? null)
  }, [open, dep, v?.id]) // eslint-disable-line react-hooks/exhaustive-deps
  const { phrases: idees, ponctuelles } = useMemo(() => (v ? accroches(v, depart) : { phrases: [], ponctuelles: [] }), [v, dep]) // eslint-disable-line react-hooks/exhaustive-deps
  // Nouvelle annonce : la meilleure accroche du moment
  useEffect(() => { if (open && v && !modifie) { setAccroche(idees[0] ?? ''); setErreur('') } }, [open, v?.id, dep]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (open && v && !modifie) setTexte(texteAnnonce(v, depart, accroche.trim(), pied)) }, [open, v, dep, pied, accroche]) // eslint-disable-line react-hooks/exhaustive-deps

  /** Change l'accroche ; dans un texte déjà retouché, seule la première ligne est remplacée. */
  const changerAccroche = (a: string) => {
    if (modifie) setTexte((t) => (accroche.trim() && t.startsWith(accroche.trim()) ? a.trim() + t.slice(accroche.trim().length) : `${a.trim()}\n\n${t}`))
    setAccroche(a); setErreur(''); setCopie(false)
  }
  /** Dans un texte déjà retouché, seule la ligne de réservation change. */
  const changerContact = (c: Contact, a: Agent = agent) => {
    if (modifie && v) { const nouveau = piedAnnonce(v, c, a, agency); setTexte((t) => (pied && t.includes(pied) ? t.replace(pied, () => nouveau) : `${t}\n\n${nouveau}`)) }
    setContact(c); setCopie(false)
  }
  const mNumero = useMutation({
    mutationFn: async () => api.put('/profile', { telephone: numero.trim() }),
    onSuccess: async () => { changerContact(contact, { ...agent, telephone: numero.trim() }); await refreshMe(); toast.push({ title: 'Numéro enregistré dans votre profil', tone: 'success' }) },
    onError: (e) => toast.push(toastErreur("Le numéro n'a pas pu être enregistré", e)),
  })
  const autreIdee = () => changerAccroche(idees[(idees.indexOf(accroche) + 1) % Math.max(1, idees.length)] ?? accroche)
  const garder = useMutation({
    mutationFn: async () => api.put(`/voyages/${voyageId}`, { accroche: accroche.trim() }),
    onSuccess: () => { rafraichir(); toast.push({ title: 'Accroche gardée pour ce voyage', tone: 'success' }) },
    onError: (e) => toast.push(toastErreur("L'accroche n'a pas pu être enregistrée", e)),
  })
  /** Une annonce ne part jamais sans accroche ni texte. */
  const pret = () => {
    if (permis && contact !== 'agence' && !agent.telephone) { setErreur(''); toast.push({ title: 'Il manque votre numéro WhatsApp', description: "Les clients l'utilisent pour vous répondre. Enregistrez-le, ou choisissez le numéro de l'agence.", tone: 'warning' }); return false }
    if (accroche.trim() && texte.trim()) return true
    setErreur(accroche.trim() ? 'Ajoutez un texte à votre annonce.' : "Ajoutez une accroche : c'est la première ligne que le client lit.")
    champAccroche.current?.focus()
    return false
  }

  const affiche = affiches.find((x) => x.id === choix) ?? null
  const fichier = useAffiche(open ? affiche?.id : null).data
  const alerte = !depart ? null : depart.statut === 'annule' ? 'Ce départ est annulé.' : depart.passe ? 'Ce départ est déjà passé.' : depart.statut === 'ferme' ? 'Les inscriptions à ce départ sont fermées.' : depart.restantes === 0 ? 'Ce départ est complet.' : null
  const autreDate = affiche?.depart_id && affiche.depart_id !== dep ? v?.departs?.find((d) => d.id === affiche.depart_id) : null

  const copierTexte = async () => {
    if (!pret()) return
    try { await navigator.clipboard.writeText(texte); setCopie(true) } catch { toast.push(toastCopie()) }
  }
  // L'image est déjà chargée : le partage part dans le geste de l'utilisateur
  const partager = async () => {
    if (!fichier || !v || !pret()) return
    navigator.clipboard?.writeText(texte).catch(() => undefined) // certaines applications ne gardent que l'image
    try { await navigator.share({ files: [new File([fichier], nomFichier(v), { type: 'image/jpeg' })], text: texte, title: v.nom }) }
    catch (e: any) { if (e?.name !== 'AbortError') toast.push({ title: "Le partage n'a pas marché", description: "Votre téléphone ou votre navigateur l'a refusé. Téléchargez l'affiche, copiez le texte, puis envoyez-les vous-même.", tone: 'warning' }) }
  }
  // L'affiche ne part pas seule : le texte est copié avec elle
  const telecharger = async () => {
    if (!fichier || !v || !pret()) return
    let ok = false
    try { await navigator.clipboard.writeText(texte); ok = true } catch { /* presse-papiers indisponible */ }
    downloadBlob(fichier, nomFichier(v))
    toast.push({ title: ok ? 'Affiche téléchargée, texte copié' : 'Affiche téléchargée : copiez aussi le texte', tone: 'success' })
  }
  const whatsapp = async () => {
    if (!pret()) return
    let collee = false
    if (fichier && v) {
      try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': enPng(fichier) })]); collee = true }
      catch { downloadBlob(fichier, nomFichier(v)) }
    }
    window.open(`https://wa.me/?text=${encodeURIComponent(texte)}`, '_blank', 'noopener')
    if (fichier) toast.push({ title: collee ? 'Affiche copiée : collez-la dans la conversation (Ctrl + V)' : "Affiche téléchargée : joignez-la à la conversation", tone: 'info' })
  }

  return (
    <Modal open={open} onClose={onClose} title="Annonce" widthClass="max-w-3xl" guardUnsaved={false}>
      {q.isError ? <LoadError what="ce voyage" erreur={q.error} onRetry={() => q.refetch()} /> : !v ? <div className="h-64 rounded-xl bg-black/[0.05] dark:bg-white/[0.06] animate-pulse" /> : (
        <div className="space-y-4">
          <div className="grid gap-4 md:grid-cols-[260px_minmax(0,1fr)]">
            <div className="space-y-2">
              {affiche ? <AfficheImage key={affiche.id} id={affiche.id} apercu={false} alt={`Affiche ${affiche.nom}`} className="w-full max-h-[340px] min-h-[180px] object-contain rounded-xl bg-black/[0.04] dark:bg-white/[0.04]" />
                : <AjouterAffiche pending={ajout.isPending} onFichiers={(f) => ajout.mutate(f, { onSuccess: (n) => n[0] && setChoix(n[0].id) })} className="w-full h-[220px]">{ajout.isPending ? 'Envoi…' : <><span>Ajouter votre affiche</span><span className="font-normal text-gray-500 dark:text-gray-400">JPG, PNG ou WebP, 15 Mo</span></>}</AjouterAffiche>}
              {affiches.length > 0 && (
                <div className="flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" role="group" aria-label="Choisir l'affiche">
                  {affiches.map((x) => (
                    <button key={x.id} type="button" aria-pressed={x.id === choix} aria-label={`Affiche ${x.nom}`} onClick={() => setChoix(x.id)} className={cx('shrink-0 rounded-lg overflow-hidden border-2', x.id === choix ? 'border-[#265EF2] dark:border-[#7D9CF7]' : 'border-transparent opacity-70 hover:opacity-100')}><AfficheImage id={x.id} alt="" className="w-12 h-14 object-cover" /></button>
                  ))}
                  <button type="button" aria-pressed={choix === null} title="Texte seul" aria-label="Sans affiche" onClick={() => setChoix(null)} className={cx('shrink-0 w-12 h-[60px] rounded-lg border-2 flex items-center justify-center text-gray-500', choix === null ? 'border-[#265EF2] dark:border-[#7D9CF7]' : 'border-black/10 dark:border-white/10')}><span className="relative"><ImageIcon size={18} /><span className="absolute left-[-3px] top-1/2 h-0.5 w-6 -rotate-45 bg-current" /></span></button>
                  {affiches.length < 10 && affiche && <AjouterAffiche pending={ajout.isPending} onFichiers={(f) => ajout.mutate(f, { onSuccess: (n) => n[0] && setChoix(n[0].id) })} className="shrink-0 w-12 h-[60px]"><span className="sr-only">Ajouter une affiche</span></AjouterAffiche>}
                </div>
              )}
            </div>
            <div className="space-y-3 min-w-0">
              <ChampListe label="Annoncer" Icone={CalendarDays} value={dep ? String(dep) : ''} vide="Toutes les prochaines dates"
                onChange={(x) => { setDep(Number(x) || null); setModifie(false); setCopie(false) }}
                options={(v.departs ?? []).filter((d) => (!d.passe && d.statut === 'ouvert' && !d.prive) || d.id === dep).map((d) => ({ value: String(d.id), label: `Le départ du ${dateFr(d.date_depart)}${d.restantes === 0 ? ' (complet)' : ''}` }))} />
              {(alerte || autreDate) && <Alert severity="warning" sx={{ borderRadius: '10px' }}>{alerte ?? `Cette affiche annonce le départ du ${dateFr(autreDate!.date_depart)}. Vérifiez qu'elle convient.`}</Alert>}
              <div>
                <Champ label="Accroche" inputRef={champAccroche} maxLength={200} value={accroche} onChange={changerAccroche} erreur={erreur || undefined}
                  fin={<Button size="small" startIcon={<RefreshCw size={16} />} onClick={autreIdee} sx={{ whiteSpace: 'nowrap', mr: -0.5 }}>Autre idée</Button>} />
                {!erreur && accroche.trim() && !ponctuelles.includes(accroche.trim()) && accroche.trim() !== (v.accroche ?? '').trim() && (
                  <Button size="small" startIcon={<Save size={16} />} disabled={garder.isPending} onClick={() => garder.mutate()} sx={{ mt: 0.5, ml: -0.5 }}>Garder cette accroche pour ce voyage</Button>
                )}
              </div>
              {permis && (
                <div className="space-y-3">
                  <Pastilles label="Réservation auprès de" value={contact} onChange={changerContact}
                    options={[{ value: 'moi', label: 'Moi' }, { value: 'agence', label: "L'agence" }, { value: 'deux', label: 'Les deux' }]} />
                  {contact !== 'agence' && !agent.telephone && (
                    <Champ label="Votre numéro WhatsApp" Icone={Phone} type="tel" inputMode="tel" maxLength={30} value={numero} onChange={setNumero}
                      onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (numero.trim()) mNumero.mutate() } }}
                      fin={<Button size="small" variant="contained" disabled={!numero.trim() || mNumero.isPending} onClick={() => mNumero.mutate()} sx={{ mr: -0.5 }}>Enregistrer</Button>} />
                  )}
                </div>
              )}
              <Champ label="Texte" lignes={9} value={texte} onChange={(x) => { setTexte(x); setModifie(true); setCopie(false); setErreur('') }}
                actions={modifie ? <ActionLibelle onClick={() => { setModifie(false); setTexte(texteAnnonce(v, depart, accroche.trim(), pied)) }}>Revenir au texte proposé</ActionLibelle> : undefined} />
            </div>
          </div>
          <PiedFenetre>
            <Button variant="outlined" sx={{ minHeight: 40 }} startIcon={copie ? <Check size={18} /> : <Copy size={18} />} onClick={copierTexte}>{copie ? 'Texte copié' : 'Copier le texte'}</Button>
            {affiche && <Button variant="outlined" sx={{ minHeight: 40 }} startIcon={<Download size={18} />} disabled={!fichier} onClick={telecharger}>Télécharger l'affiche</Button>}
            {affiche && partageFichiers() && <Button variant="outlined" sx={{ minHeight: 40 }} startIcon={<Share size={18} />} disabled={!fichier} onClick={partager}>Partager</Button>}
            <Button variant="contained" color="primary" sx={{ minHeight: 40, px: 2.5 }} startIcon={<MessageCircle size={18} />} disabled={!!affiche && !fichier} onClick={whatsapp}>WhatsApp</Button>
          </PiedFenetre>
        </div>
      )}
    </Modal>
  )
}
