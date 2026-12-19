// src/features/cotations/CotationEditorPage.tsx
// Une cotation en trois questions : pour qui, ce que ça coûte, ce qu'on gagne.
// Le prix se calcule en direct et se modifie librement. Seules les options
// activées par l'agence (Paramètres > Cotations) apparaissent. Les coûts se comptent
// par personne, par chambre, par véhicule ou pour le groupe, en nuits, jours ou repas ;
// enfants et chambres seules ont leur prix ; 2 à 4 formules peuvent être proposées.
import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import IconButton from '@mui/material/IconButton'
import MenuItem from '@mui/material/MenuItem'
import TextField from '@mui/material/TextField'
import {
  ArrowLeft, Save, Plus, X, FileText, Copy, CalendarCheck, CalendarDays, ChevronDown, Hotel, Layers, Link2, MapPin, Plane,
  ListChecks, Receipt, Route, Send, Settings, Ticket, TrendingUp, User, Users,
} from '../../ui/icons'
import { ActionLibelle, CartesChoix, Champ, ChampListe, ChampMontant, Depliant, GrilleChamps, PiedFenetre } from '../../ui/Champs'
import { LigneInfo, LignesInfos, menuFiche, SectionFiche } from '../../ui/Fiche'
import { api } from '../../lib/axios'
import { money, nombreFr, cx } from '../../lib/helpers'
import { useAgency } from '../../hooks/useAgency'
import { useRole } from '../../hooks/useRole'
import { useToast } from '../../ui/Toasts'
import { ActionsMenu } from '../../ui/ActionsMenu'
import { ConfirmDialog } from '../../ui/ConfirmDialog'
import { LoadError } from '../../ui/LoadError'
import { Modal } from '../../ui/Modal'
import { Skeleton } from '../../ui/Skeleton'
import WhatsAppSendModal, { type Template } from '../../ui/WhatsAppSendModal'
import { TachesFiche, useAjoutTache } from '../taches/TachesFiche'
import { ClientPicker, type NewClient } from '../visas/ClientPicker'
import { vk } from '../voyages/voyageShared'
import { computeCotation, type CalculFormule } from './calcul'
import { openCotationPdf } from './CotationsPage'
import { LigneCout } from './LigneCout'
import { NouvelleVersion } from './NouvelleVersion'
import { PhotoProposition } from './PhotoProposition'
import { ProgrammeJours } from './ProgrammeJours'
import { AccordClient, apercuProposition, AutresVersions, PageClient, QuestionsClient } from './SuiviProposition'
import { duree, dureeTexte, voyageursTexte } from './texte'
import {
  GAIN_MODES, REGLAGES_DEFAUT, STATUT_LABELS, emptyLigne, nouvelleCotation,
  type Cotation, type CotationLigne, type CotationReglages, type CotationStatut, type Formule, type GainMode, type LienProposition, type OptionCotation, type Unite,
} from './types'
import { nomMembre } from '../../ui/Createur'

const day = (v: unknown) => (v ? String(v).slice(0, 10) : '')
const nomClient = (c?: { nom?: string | null; prenom?: string | null } | null) => [c?.prenom, c?.nom].filter(Boolean).join(' ').trim()
const dateFr = (d?: string | null) => (d ? new Date(`${d}T00:00:00`).toLocaleDateString('fr-FR') : '')
const vide = (l: CotationLigne) => !l.prestation.trim() && !Number(l.cout_unitaire)
const nombre = (v: unknown) => (v === null || v === undefined || v === '' ? null : Number(v))
const UNITES_OK: Unite[] = ['nuit', 'jour', 'repas', 'trajet', 'heure']
const nomFormule = (f: { nom?: string | null }, k: number) => f.nom?.trim() || `Formule ${k + 1}`
const CLES = 'abcdefgh'.split('')

function fromServer(c: any): Cotation {
  const lignes = (c.lignes ?? []).map((l: any): CotationLigne => ({
    categorie: l.categorie ?? '', prestation: l.prestation, fournisseur: l.fournisseur ?? '', quantite: Number(l.quantite ?? 1),
    unite: UNITES_OK.includes(l.unite) ? l.unite : null, cout_unitaire: Number(l.cout_unitaire ?? 0), devise: l.devise === 'EUR' ? 'EUR' : 'XOF',
    type: l.type, capacite: nombre(l.capacite), cout_enfant: nombre(l.cout_enfant), cout_individuelle: nombre(l.cout_individuelle),
    formule: l.formule ?? null, note: l.note ?? '',
  }))
  const formules: Formule[] | null = Array.isArray(c.formules) && c.formules.length >= 2
    ? c.formules.map((f: any) => ({ cle: String(f.cle), nom: f.nom ?? '', prix_impose: nombre(f.prix_impose) }))
    : null
  return {
    ...c,
    date_debut: day(c.date_debut), date_fin: day(c.date_fin), valide_jusqu_au: day(c.valide_jusqu_au),
    destination: c.destination ?? '', inclus: c.inclus ?? '', conditions: c.conditions ?? '', notes: c.notes ?? '',
    enfants: Number(c.enfants ?? 0), individuelles: Number(c.individuelles ?? 0),
    gain_mode: c.gain_mode ?? 'pct', prix_impose: nombre(c.prix_impose), formules,
    programme: Array.isArray(c.programme) ? c.programme.map((j: any) => ({ titre: j.titre ?? '', texte: j.texte ?? '' })) : [],
    lignes: lignes.length ? lignes : [emptyLigne()],
  }
}

/** Ce qu'un voyage du catalogue apporte à un devis : tout ce que lira le client, sauf le prix. */
type VoyageModele = { id: number; nom: string; destination: string | null; inclus: string | null; conditions: string | null; programme: { titre: string; texte: string }[] | null }

export default function CotationEditorPage() {
  const { id } = useParams()
  const isNew = !id
  const [sp] = useSearchParams()
  const depuis = isNew ? Number(sp.get('voyage')) || 0 : 0
  const qVoyage = useQuery({
    queryKey: vk.voyage(depuis),
    queryFn: async () => (await api.get(`/voyages/${depuis}`)).data as VoyageModele,
    enabled: depuis > 0,
  })
  const { agency, isLoading: agenceCharge } = useAgency()

  const q = useQuery({
    queryKey: ['cotation', Number(id)],
    queryFn: async () => (await api.get(`/cotations/${id}`)).data,
    enabled: !isNew,
    staleTime: 0,
  })

  if (!isNew && q.isError) return <LoadError what="la cotation" onRetry={() => q.refetch()} />
  if (agenceCharge || (!isNew && !q.data) || (depuis > 0 && qVoyage.isLoading)) {
    return <div className="space-y-4"><Skeleton className="h-9 w-64" /><Skeleton className="h-40 w-full" /><Skeleton className="h-56 w-full" /></div>
  }
  const r = agency?.cotation_reglages
  const reglages: CotationReglages = { ...REGLAGES_DEFAUT, ...(r ?? {}), options: { ...REGLAGES_DEFAUT.options, ...(r?.options ?? {}) } }
  const v = qVoyage.data
  const vierge = nouvelleCotation(reglages)
  const neuve: Cotation = v ? {
    ...vierge, titre: v.nom, destination: v.destination ?? '', inclus: v.inclus ?? '', conditions: v.conditions || vierge.conditions, programme: v.programme ?? [],
  } : vierge
  return <Editeur key={id ?? `nouvelle-${depuis}`} id={id} initial={isNew ? neuve : fromServer(q.data)} serveur={isNew ? null : q.data} reglages={reglages} />
}

function Editeur({ id, initial, serveur, reglages }: {
  id?: string; initial: Cotation; reglages: CotationReglages
  /** La cotation telle que l'API la connaît : le client peut l'accepter pendant qu'on la lit */
  serveur: any | null
}) {
  const isNew = !id
  const navigate = useNavigate()
  const { state } = useLocation() as { state: { envoyer?: boolean } | null }
  const qc = useQueryClient()
  const toast = useToast()
  const { agency, hasModule } = useAgency()
  const { isAdmin } = useRole()
  const lignesRef = useRef<HTMLDivElement>(null)

  const [form, setForm] = useState<Cotation>(initial)
  const [newClient, setNewClient] = useState<NewClient | null>(null)
  const [dirty, setDirty] = useState(false)
  const [tried, setTried] = useState(false)
  const [ouvertes, setOuvertes] = useState<Set<number>>(new Set())
  const [details, setDetails] = useState(false)
  const [simulation, setSimulation] = useState(false)
  const [confirm, setConfirm] = useState<'convertir' | 'quitter' | 'lien' | null>(null)
  const [envoi, setEnvoi] = useState<Template | null>(state?.envoyer && serveur?.client ? 'proposition' : null)
  const [version, setVersion] = useState(false)
  const ajoutTache = useAjoutTache()
  const [retrait, setRetrait] = useState<string | null>(null)
  const [enCours, setEnCours] = useState<string | null>(null)
  const [vue, setVue] = useState<string | null>(initial.formule_choisie ?? initial.formules?.[0]?.cle ?? null)
  const [choix, setChoix] = useState<string | null>(null)
  const [photoVersion, setPhotoVersion] = useState(0)

  useEffect(() => {
    if (!dirty) return
    const h = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = '' }
    window.addEventListener('beforeunload', h)
    return () => window.removeEventListener('beforeunload', h)
  }, [dirty])

  // Accord du client ou autre onglet : on reprend ce que l'API connaît, sans écraser une saisie en cours
  const dirtyRef = useRef(dirty)
  dirtyRef.current = dirty
  const statutConnu = useRef(serveur?.statut)
  useEffect(() => {
    if (!serveur) return
    const nouveauStatut = serveur.statut !== statutConnu.current
    statutConnu.current = serveur.statut
    if (!dirtyRef.current) setForm(fromServer(serveur))
    else setForm((f) => ({ ...f, lien: serveur.lien, reponses: serveur.reponses, versions: serveur.versions, ...(nouveauStatut ? { statut: serveur.statut } : {}) }))
  }, [serveur])

  const maj = (patch: Partial<Cotation>) => { setForm((f) => ({ ...f, ...patch })); setDirty(true) }
  const majLigne = (i: number, patch: Partial<CotationLigne>) => maj({ lignes: form.lignes.map((l, j) => (j === i ? { ...l, ...patch } : l)) })
  const focusLigne = (i: number, col: string) => setTimeout(() => lignesRef.current?.querySelector<HTMLInputElement>(`[data-l="${i}"][data-c="${col}"]`)?.focus(), 0)
  const ajouter = () => {
    const der = form.lignes[form.lignes.length - 1]
    maj({ lignes: [...form.lignes, emptyLigne(der?.type, der?.formule ?? null)] })
    focusLigne(form.lignes.length, 'nom')
  }
  const retirer = (i: number) => {
    const reste = form.lignes.filter((_, j) => j !== i)
    maj({ lignes: reste.length ? reste : [emptyLigne()] })
    setOuvertes(new Set())
  }
  const entree = (i: number) => (e: React.KeyboardEvent) => {
    if (e.key !== 'Enter') return
    e.preventDefault()
    if (i < form.lignes.length - 1) focusLigne(i + 1, 'nom')
    else if (!vide(form.lignes[i])) ajouter()
  }

  // ── Formules ──
  const formules = form.formules && form.formules.length >= 2 ? form.formules : null
  const fVue = formules ? formules.find((f) => f.cle === vue) ?? formules[0] : null
  const proposerFormules = () => {
    maj({ formules: [{ cle: 'a', nom: '', prix_impose: form.prix_impose }, { cle: 'b', nom: '', prix_impose: null }], prix_impose: null })
    setVue('a')
  }
  const ajouterFormule = () => {
    if (!formules) return
    const cle = CLES.find((c) => !formules.some((f) => f.cle === c)) ?? String(Date.now() % 1e6)
    maj({ formules: [...formules, { cle, nom: '', prix_impose: null }] })
    setVue(cle)
  }
  const retirerFormule = (cle: string) => {
    if (!formules) return
    const reste = formules.filter((f) => f.cle !== cle)
    const lignes = form.lignes.filter((l) => l.formule !== cle)
    if (reste.length < 2) {
      maj({ formules: null, prix_impose: reste[0]?.prix_impose ?? null, lignes: (lignes.length ? lignes : [emptyLigne()]).map((l) => ({ ...l, formule: null })) })
      setVue(null)
    } else {
      maj({ formules: reste, lignes: lignes.length ? lignes : [emptyLigne()] })
      if (vue === cle) setVue(reste[0].cle)
    }
    setOuvertes(new Set())
  }
  const demanderRetrait = (cle: string) => (form.lignes.some((l) => l.formule === cle && !vide(l)) ? setRetrait(cle) : retirerFormule(cle))
  // Changer le gain recalcule tous les prix
  const sansImpose = (): Partial<Cotation> => ({ prix_impose: null, formules: formules ? formules.map((f) => ({ ...f, prix_impose: null })) : null })

  const calc = useMemo(() => computeCotation(form, form.lignes), [form])
  const affiche: CalculFormule = calc.formules.length ? calc.formules.find((f) => f.cle === fVue?.cle) ?? calc.formules[0] : calc
  const imposeVue = fVue ? fVue.prix_impose : form.prix_impose
  const setImpose = (n: number | null) => (fVue && formules
    ? maj({ formules: formules.map((f) => (f.cle === fVue.cle ? { ...f, prix_impose: n } : f)) })
    : maj({ prix_impose: n }))
  // Montant d'une ligne pour le voyage, dans sa propre formule
  const montantDe = (i: number) => {
    for (const f of calc.formules.length ? [affiche, ...calc.formules] : [calc]) {
      const m = f.montants[i]
      if (m !== null && m !== undefined) return m
    }
    return null
  }

  const convertie = !!(form.inscription_id || form.reservation_id)
  const client = form.client ?? null
  const perte = affiche.benefice < -0.5 && affiche.cout_complet > 0
  const impose = imposeVue !== null && imposeVue !== undefined
  const d = duree(form.date_debut, form.date_fin)

  // Une option désactivée reste visible si cette cotation s'en sert déjà
  const valeurOption: Record<OptionCotation, number> = {
    frais_dossier: form.frais_dossier, imprevus: form.imprevus, commission: form.commission_pct, gratuites: form.gratuites, arrondi: form.arrondi, euros: form.taux_eur,
    enfants: form.enfants, individuelles: form.individuelles,
  }
  const opt = (o: OptionCotation) => !!reglages.options[o] || Number(valeurOption[o]) > 0

  // ── Validation ──
  const lignesUtiles = form.lignes.filter((l) => !vide(l))
  const erreurs: Record<string, string> = {}
  if (!form.titre.trim()) erreurs.titre = 'Indiquez le nom du voyage.'
  if (!(Number(form.pax_payants) >= 1)) erreurs.pax = 'Indiquez le nombre de voyageurs.'
  if (Number(form.individuelles) > Number(form.pax_payants)) erreurs.individuelles = "Pas plus que d'adultes."
  if (newClient && !newClient.nom.trim()) erreurs.client = 'Indiquez le nom du client.'
  if (form.date_debut && form.date_fin && form.date_fin < form.date_debut) erreurs.date_fin = 'Le retour précède le départ.'
  if (lignesUtiles.some((l) => !l.prestation.trim())) erreurs.lignes = 'Donnez un nom à chaque coût.'
  const montre = (k: string) => (tried ? erreurs[k] : undefined)

  const entier = (v: unknown, max: number) => Math.min(max, Math.max(0, Math.floor(Number(v) || 0)))
  const corps = (clientId: number | null) => ({
    titre: form.titre.trim(), client_id: clientId, destination: form.destination?.trim() || null,
    date_debut: form.date_debut || null, date_fin: form.date_fin || null, valide_jusqu_au: form.valide_jusqu_au || null,
    // Seulement s'il change : un accord reçu entre-temps n'est pas effacé par un enregistrement
    ...(form.statut !== serveur?.statut ? { statut: form.statut } : {}), inclus: form.inclus?.trim() || null, conditions: form.conditions?.trim() || null, notes: form.notes?.trim() || null,
    programme: (form.programme ?? []).filter((j) => j.titre.trim() || j.texte.trim()).map((j) => ({ titre: j.titre.trim(), texte: j.texte.trim() })),
    pax_payants: Math.max(1, Math.floor(Number(form.pax_payants) || 1)), enfants: entier(form.enfants, 1000),
    individuelles: Math.min(entier(form.individuelles, 1000), Math.max(1, Math.floor(Number(form.pax_payants) || 1))), gratuites: entier(form.gratuites, 200),
    gain_mode: form.gain_mode, marge_pct: Number(form.marge_pct) || 0, gain_montant: Number(form.gain_montant) || 0, prix_impose: formules ? null : form.prix_impose,
    formules: formules ? formules.map((f) => ({ cle: f.cle, nom: f.nom.trim() || null, prix_impose: f.prix_impose })) : null,
    commission_pct: Number(form.commission_pct) || 0, frais_dossier: Number(form.frais_dossier) || 0, imprevus: Number(form.imprevus) || 0,
    arrondi: Math.max(0, Math.floor(Number(form.arrondi) || 0)), taux_eur: Number(form.taux_eur) || 0,
    lignes: lignesUtiles.map((l) => ({
      categorie: l.categorie?.trim() || null, prestation: l.prestation.trim(), fournisseur: l.fournisseur?.trim() || null,
      quantite: Number(l.quantite) || 1, unite: l.unite || null, cout_unitaire: Number(l.cout_unitaire) || 0, devise: l.devise ?? 'XOF',
      type: l.type, capacite: l.capacite || null, cout_enfant: l.cout_enfant ?? null, cout_individuelle: l.cout_individuelle ?? null,
      formule: formules ? l.formule ?? null : null, note: l.note?.trim() || null,
    })),
  })

  /** Enregistre si besoin et rend la cotation à jour ; null si la saisie est incomplète ou en échec. */
  const enregistrer = async (): Promise<any | null> => {
    setTried(true)
    if (Object.keys(erreurs).length > 0) {
      toast.push({ tone: 'error', title: Object.values(erreurs)[0] })
      return null
    }
    try {
      let clientId = client?.id ?? null
      if (newClient) {
        const res = await api.post('/clients', { nom: newClient.nom.trim(), prenom: newClient.prenom.trim() || undefined, telephone: newClient.telephone.trim() || undefined })
        const c = res.data?.data ?? res.data
        clientId = Number(c.id)
        // Retenu tout de suite : un échec plus loin ne crée pas le client deux fois
        setForm((f) => ({ ...f, client_id: clientId, client: { id: Number(c.id), nom: c.nom, prenom: c.prenom, telephone: c.telephone } }))
        setNewClient(null)
        qc.invalidateQueries({ queryKey: ['clients'] })
      }
      const saved = isNew ? (await api.post('/cotations', corps(clientId))).data : (await api.put(`/cotations/${id}`, corps(clientId))).data
      for (const k of ['cotations', 'cotation-prestations', 'taches']) qc.invalidateQueries({ queryKey: [k] })
      qc.setQueryData(['cotation', Number(saved.id)], saved)
      setForm(fromServer(saved)); setDirty(false); setTried(false); setOuvertes(new Set())
      return saved
    } catch (err: any) {
      const e = err?.response?.data
      toast.push({ tone: 'error', title: (e?.errors ? (Object.values(e.errors).flat()[0] as string) : null) || e?.message || "L'enregistrement a échoué." })
      return null
    }
  }

  /** Enregistre puis enchaîne (PDF, envoi, inscription, photo) : pas besoin de deux clics. */
  const avec = async (nom: string, suite: (c: any) => Promise<void> | void, etat?: { envoyer: boolean }) => {
    if (enCours) return
    setEnCours(nom)
    try {
      const c = dirty || isNew ? await enregistrer() : { ...form, ...serveur }
      if (!c) return
      await suite(c)
      if (isNew) navigate(`/cotations/${c.id}`, { replace: true, state: etat })
    } finally { setEnCours(null) }
  }

  const sauver = () => avec('sauver', () => { toast.push({ tone: 'success', title: 'Cotation enregistrée' }) })
  const pdf = () => avec('pdf', (c) => openCotationPdf(Number(c.id), (m) => toast.push({ tone: 'error', title: m })))
  // ── Page du client ──
  const majServeur = (patch: Partial<Cotation>, cid: unknown = id) => qc.setQueryData(['cotation', Number(cid)], (x: any) => (x ? { ...x, ...patch } : x))
  const obtenirLien = async (c: { id?: number; lien?: LienProposition | null }, nouveau = false): Promise<LienProposition | null> => {
    if (c.lien && !nouveau) return c.lien
    try {
      const l = (await api.post(`/cotations/${c.id}/lien`, { nouveau })).data as LienProposition
      majServeur({ lien: l })
      return l
    } catch {
      toast.push({ tone: 'error', title: "Le lien n'a pas pu être créé." })
      return null
    }
  }
  /** Un brouillon qui part chez le client devient « Envoyée » : sa page s'ouvre, la relance se programme. */
  const marquerEnvoyee = async () => {
    if ((serveur?.statut ?? form.statut) !== 'brouillon') return
    try {
      const c = (await api.put(`/cotations/${id}`, { statut: 'envoyee' })).data
      qc.setQueryData(['cotation', Number(id)], c)
      for (const k of ['cotations', 'taches']) qc.invalidateQueries({ queryKey: [k] })
    } catch {
      toast.push({ tone: 'error', title: 'Le statut « Envoyée » n\'a pas pu être enregistré : choisissez-le en haut de la page.' })
    }
  }
  const envoyer = (modele: Template = 'proposition') => avec('envoyer', async (c) => {
    if (isNew) return // la fenêtre s'ouvre sur la page de la cotation enregistrée
    if (await obtenirLien(c)) setEnvoi(modele)
  }, { envoyer: true })
  const copierLien = () => avec('lien', async (c) => {
    const l = await obtenirLien(c)
    if (!l) return
    try { await navigator.clipboard.writeText(l.url) } catch { toast.push({ tone: 'error', title: `Copie impossible : ${l.url}` }); return }
    const brouillon = c.statut === 'brouillon'
    await marquerEnvoyee()
    toast.push({ tone: 'success', title: brouillon ? 'Lien copié, la cotation passe « Envoyée »' : 'Lien copié' })
  })
  const voirPage = async () => {
    // Ouvert tout de suite : après une attente, le navigateur bloquerait la fenêtre
    const onglet = window.open('', '_blank')
    let ouverte = false
    await avec('lien', async (c) => {
      const l = await obtenirLien(c)
      if (l && onglet) { onglet.location.href = apercuProposition(l); ouverte = true }
    })
    if (!ouverte) onglet?.close()
  }
  const convertir = (formule: string | null) => avec('convertir', async (c) => {
    try {
      const res = (await api.post(`/cotations/${c.id}/convertir`, formule ? { formule } : {})).data
      for (const k of ['cotations', 'inscriptions', 'departs', 'depenses', 'factures', 'taches', 'dashboard-v2']) qc.invalidateQueries({ queryKey: [k] })
      qc.setQueryData(['cotation', Number(c.id)], res.cotation)
      setForm(fromServer(res.cotation))
      toast.push({ tone: 'success', title: `Inscription ${res.inscription?.reference ?? ''} créée${res.depenses ? `, ${res.depenses} dépense${res.depenses > 1 ? 's' : ''} à payer` : ''}` })
    } catch (err: any) {
      toast.push({ tone: 'error', title: err?.response?.data?.message || 'L’inscription n’a pas pu être créée.' })
    }
  })
  const choisirPhoto = (f: File) => avec('photo', async (c) => {
    const fd = new FormData()
    fd.append('photo', f)
    try {
      await api.post(`/cotations/${c.id}/photo`, fd, { headers: { 'Content-Type': 'multipart/form-data' } })
      setForm((x) => ({ ...x, a_photo: true }))
      majServeur({ a_photo: true }, c.id)
      setPhotoVersion((v) => v + 1)
      toast.push({ tone: 'success', title: 'Photo ajoutée à la proposition' })
    } catch (err: any) {
      const e = err?.response?.data
      toast.push({ tone: 'error', title: (e?.errors ? (Object.values(e.errors).flat()[0] as string) : null) || e?.message || "La photo n'a pas pu être envoyée." })
    }
  })
  const retirerPhoto = () => avec('photo', async (c) => {
    await api.delete(`/cotations/${c.id}/photo`)
    setForm((x) => ({ ...x, a_photo: false }))
    majServeur({ a_photo: false }, c.id)
  })
  // Arrivée depuis « Envoyer » sur une nouvelle cotation : le lien n'existe pas encore
  useEffect(() => {
    if (envoi && serveur && !serveur.lien) obtenirLien(serveur)
    if (state?.envoyer) navigate('.', { replace: true, state: null })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const accord = convertie || form.statut === 'acceptee' ? form.reponses?.find((r) => r.type === 'accord') : undefined
  const questions = (form.reponses ?? []).filter((r) => r.type === 'question')
  const sujetTache = { type: 'cotation' as const, id: Number(id), client: client ? { id: client.id, label: nomClient(client) } : null }
  const periode = form.date_debut && form.date_fin ? `du ${dateFr(form.date_debut)} au ${dateFr(form.date_fin)}` : form.date_debut ? `départ le ${dateFr(form.date_debut)}` : null

  const quitter = () => (dirty ? setConfirm('quitter') : navigate('/cotations'))
  const modeInfo = GAIN_MODES.find((m) => m.value === form.gain_mode)!
  const pctGain = affiche.cout_complet > 0 ? Math.round((affiche.benefice / affiche.cout_complet) * 100) : null
  const icone = (nom: string, i: React.ReactNode) => (enCours === nom ? <CircularProgress size={16} color="inherit" /> : i)
  const categories = affiche.enfants > 0 || affiche.individuelles > 0
  const choisie = choix ? calc.formules.find((f) => f.cle === choix) : null

  const champsVoyageurs = [
    <Champ key="a" label={opt('enfants') ? 'Adultes' : opt('gratuites') ? 'Payants' : 'Voyageurs'} requis Icone={Users} inputMode="numeric" maxLength={4}
      value={Number(form.pax_payants) > 0 ? String(form.pax_payants) : ''} onChange={(v) => maj({ pax_payants: Math.min(1000, Number(v.replace(/\D/g, '')) || 0) })} erreur={montre('pax')} />,
    opt('enfants') && (
      <Champ key="e" label="Enfants" Icone={User} inputMode="numeric" maxLength={4} placeholder="0" aide="Ils paient leur place."
        value={Number(form.enfants) > 0 ? String(form.enfants) : ''} onChange={(v) => maj({ enfants: Math.min(1000, Number(v.replace(/\D/g, '')) || 0) })} />
    ),
    opt('individuelles') && (
      <Champ key="i" label="En chambre seule" Icone={Hotel} inputMode="numeric" maxLength={4} placeholder="0" aide="Parmi les adultes."
        value={Number(form.individuelles) > 0 ? String(form.individuelles) : ''} erreur={montre('individuelles')}
        onChange={(v) => maj({ individuelles: Math.min(1000, Number(v.replace(/\D/g, '')) || 0) })} />
    ),
    opt('gratuites') && (
      <Champ key="g" label="Gratuités" Icone={Ticket} inputMode="numeric" maxLength={3} placeholder="0" aide="Voyagent sans payer."
        value={Number(form.gratuites) > 0 ? String(form.gratuites) : ''} onChange={(v) => maj({ gratuites: Math.min(200, Number(v.replace(/\D/g, '')) || 0) })} />
    ),
  ].filter(Boolean)

  return (
    <div className="space-y-4">
      {/* En-tête */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-3">
        <IconButton onClick={quitter} aria-label="Retour aux cotations" sx={{ ml: -1 }}><ArrowLeft size={22} /></IconButton>
        <div className="min-w-0 flex-1 basis-48">
          <h1 className="truncate text-xl font-bold text-gray-900 dark:text-white">{isNew ? 'Nouvelle cotation' : form.titre || 'Cotation'}</h1>
          <p className="mt-0.5 text-sm text-gray-500 dark:text-gray-400">
            {form.reference || 'Non enregistrée'}{form.createur ? `, créée par ${nomMembre(form.createur)}` : ''}{dirty && !isNew && <span className="font-medium text-[var(--ut-orange-texte)] dark:text-[#fdba74]">, modifications non enregistrées</span>}
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {!isNew && (
            <TextField select size="small" label="Statut" value={form.statut} disabled={convertie} onChange={(e) => maj({ statut: e.target.value as CotationStatut })} sx={{ minWidth: 150 }}>
              {(Object.keys(STATUT_LABELS) as CotationStatut[]).map((s) => <MenuItem key={s} value={s}>{STATUT_LABELS[s]}</MenuItem>)}
            </TextField>
          )}
          <Button variant="contained" onClick={sauver} disabled={!!enCours || (!isNew && !dirty)} startIcon={icone('sauver', <Save size={18} />)} sx={{ minHeight: 40, px: 2.5 }}>
            {!isNew && !dirty ? 'Enregistrée' : 'Enregistrer'}
          </Button>
          {(!isNew || isAdmin) && (
            <ActionsMenu buttonClassName={menuFiche} items={[
              ...(!isNew ? [{ label: 'Créer une autre version', icon: <Copy size={15} />, disabled: dirty, onClick: () => setVersion(true) }] : []),
              ...(!isNew ? [{ label: 'Ajouter une tâche', icon: <ListChecks size={15} />, onClick: () => ajoutTache.ouvrir(sujetTache) }] : []),
              ...(form.lien ? [{ label: 'Remplacer le lien du client', icon: <Link2 size={15} />, onClick: () => setConfirm('lien') }] : []),
              ...(isAdmin ? [{ label: 'Régler mes calculs', icon: <Settings size={15} />, disabled: dirty, onClick: () => navigate('/agency/settings#cotations') }] : []),
            ]} />
          )}
        </div>
      </div>

      {accord && <AccordClient accord={accord} prixActuel={(calc.formules.find((f) => f.cle === accord.formule) ?? calc).prix_total} />}

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-4">
          {questions.length > 0 && <QuestionsClient questions={questions} onRepondre={client ? () => envoyer('custom') : undefined} />}
          {!isNew && <TachesFiche sujet={sujetTache} />}

          {/* 1. Le voyage */}
          <SectionFiche titre="Le voyage" Icone={Plane}>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-6">
              <Champ className="sm:col-span-6" label="Nom du voyage" requis Icone={Route} maxLength={200} placeholder="Circuit Saloum, 3 jours"
                value={form.titre} autoFocus={isNew} onChange={(v) => maj({ titre: v })} erreur={montre('titre')} />
              <div className={cx('grid grid-cols-2 gap-4 sm:col-span-6', champsVoyageurs.length > 2 ? 'sm:grid-cols-4' : 'sm:grid-cols-2')}>{champsVoyageurs}</div>
              <div className="sm:col-span-6">
                <ClientPicker label="Client (facultatif pour chiffrer)"
                  value={client ? { id: client.id, label: nomClient(client) || `Client ${client.id}`, telephone: client.telephone } : null}
                  newClient={newClient}
                  onSelect={(c) => maj({ client_id: c?.id ?? null, client: c ? { id: c.id, nom: c.label, prenom: null, telephone: c.telephone } : null })}
                  onNewClient={(c) => { setNewClient(c); setDirty(true) }} error={montre('client')} />
              </div>
              <Champ className="sm:col-span-3" label="Départ" type="date" Icone={CalendarDays} value={form.date_debut ?? ''} onChange={(v) => maj({ date_debut: v })} />
              <Champ className="sm:col-span-3" label="Retour" type="date" Icone={CalendarDays} min={form.date_debut || undefined} value={form.date_fin ?? ''}
                onChange={(v) => maj({ date_fin: v })} erreur={montre('date_fin')} aide={d ? dureeTexte(d) : undefined} />
            </div>
          </SectionFiche>

          {/* 2. Les coûts */}
          <SectionFiche titre="Ce que ça vous coûte" Icone={Receipt}
            actions={<span className="text-[15px] font-bold tabular-nums text-[var(--ut-navy)] dark:text-white">{money(affiche.lignes_total)}</span>}>
            {formules && (
              <div className="mb-4 rounded-[10px] bg-[#F3F6FB] p-3 dark:bg-[#151f35]">
                <p className="mb-2 text-[13px] text-gray-600 dark:text-gray-400">
                  Chaque coût vaut pour toutes les formules, sauf si vous lui en donnez une. Le client voit le prix de chacune.
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  {formules.map((f, k) => (
                    <div key={f.cle} className="flex items-center">
                      <TextField size="small" label={`Formule ${k + 1}`} placeholder={k === 0 ? 'Confort' : k === 1 ? 'Prestige' : ''} value={f.nom}
                        onChange={(e) => maj({ formules: formules.map((x) => (x.cle === f.cle ? { ...x, nom: e.target.value.slice(0, 80) } : x)) })}
                        slotProps={{ inputLabel: { shrink: true } }} sx={{ width: 170, bgcolor: 'background.paper' }} />
                      <IconButton size="small" aria-label={`Retirer la formule ${nomFormule(f, k)}`} onClick={() => demanderRetrait(f.cle)}
                        sx={{ '&:hover': { color: 'error.main' } }}><X size={18} /></IconButton>
                    </div>
                  ))}
                  {formules.length < 4 && <Button size="small" startIcon={<Plus size={16} />} onClick={ajouterFormule}>Formule</Button>}
                </div>
              </div>
            )}
            <div ref={lignesRef} className="space-y-3">
              {form.lignes.map((l, i) => (
                <LigneCout key={i} i={i} l={l} montant={montantDe(i)}
                  ctx={{ enfants: Number(form.enfants) > 0, individuelles: Number(form.individuelles) > 0, formules: formules ?? [], nuits: d?.nuits ?? 0, jours: d?.jours ?? 0, tried }}
                  ouvert={ouvertes.has(i)}
                  onBasculer={() => setOuvertes((s) => { const n = new Set(s); if (n.has(i)) n.delete(i); else n.add(i); return n })}
                  onChange={(p) => majLigne(i, p)} onRetirer={() => retirer(i)} onEntree={entree(i)} focusCout={() => focusLigne(i, 'cout')} />
              ))}
            </div>
            {montre('lignes') && <p role="alert" className="mx-0.5 mt-2 text-[13px] text-red-700 dark:text-red-400">{erreurs.lignes}</p>}
            <div className="mt-1.5 flex flex-wrap gap-x-2">
              <Button startIcon={<Plus size={18} />} onClick={ajouter} sx={{ ml: -1 }}>Ajouter un coût</Button>
              {!formules && !convertie && <Button startIcon={<Layers size={18} />} onClick={proposerFormules} color="inherit" sx={{ color: 'text.secondary' }}>Proposer plusieurs formules</Button>}
            </div>
          </SectionFiche>

          {/* Programme */}
          <ProgrammeJours jours={form.programme ?? []} debut={form.date_debut} nbJours={d?.jours ?? 0} onChange={(programme) => maj({ programme })}
            sauf={id ? { cotation: Number(id) } : undefined} onInclus={(inclus) => { if (!form.inclus?.trim()) setForm((f) => ({ ...f, inclus })) }} />

          {/* Détails facultatifs */}
          <SectionFiche titre="Proposition au client" Icone={FileText}
            actions={
              <Button size="small" aria-expanded={details} onClick={() => setDetails((v) => !v)}
                endIcon={<ChevronDown size={18} className={cx('transition-transform', details && 'rotate-180')} />}>
                {details ? 'Replier' : 'Remplir'}
              </Button>
            }>
            {details ? (
              <GrilleChamps>
                <PhotoProposition id={form.id ? Number(form.id) : undefined} aPhoto={!!form.a_photo} version={photoVersion} enCours={enCours === 'photo'}
                  onChoisir={choisirPhoto} onRetirer={retirerPhoto} />
                <Champ className="sm:col-span-2" label="Ce qui est inclus" lignes={4} maxLength={5000} aide="Visible par le client, une ligne par élément."
                  placeholder={'Hébergement en hôtel 4 étoiles\nTransferts et transport\nGuide francophone'} value={form.inclus ?? ''} onChange={(v) => maj({ inclus: v })} />
                <Champ label="Destination" Icone={MapPin} maxLength={150} value={form.destination ?? ''} onChange={(v) => maj({ destination: v })} />
                <Champ label="Prix valable jusqu'au" type="date" Icone={CalendarDays} value={form.valide_jusqu_au ?? ''} onChange={(v) => maj({ valide_jusqu_au: v })}
                  aide="Envoyée et pas acceptée à cette date : elle passe « Expirée »." />
                <Champ label="Conditions" lignes={3} maxLength={5000} aide="Visibles par le client." placeholder="Acompte de 30 % à la réservation…"
                  value={form.conditions ?? ''} onChange={(v) => maj({ conditions: v })} />
                <Champ label="Notes internes" lignes={3} maxLength={5000} aide="Jamais montrées au client." value={form.notes ?? ''} onChange={(v) => maj({ notes: v })} />
              </GrilleChamps>
            ) : (
              <p className="text-sm text-gray-600 dark:text-gray-400">
                {[form.a_photo && 'Photo ajoutée', form.inclus?.trim() && 'inclus décrit', form.destination, form.valide_jusqu_au && `valable jusqu'au ${dateFr(form.valide_jusqu_au)}`, form.conditions && 'conditions renseignées']
                  .filter(Boolean).join(', ').replace(/^./, (c) => c.toUpperCase())
                  || 'Facultatif : une photo, ce qui est inclus, la destination, la validité du prix et vos conditions.'}
              </p>
            )}
          </SectionFiche>
        </div>

        {/* 3. Le prix */}
        <aside className="space-y-4 lg:sticky lg:top-4">
          <SectionFiche titre="Votre gain et votre prix" Icone={TrendingUp}>
            <div className="space-y-4">
              {formules && fVue && (
                <ChampListe label="Formule affichée" Icone={Layers} value={fVue.cle} onChange={(v) => setVue(v)}
                  options={formules.map((f, k) => ({ value: f.cle, label: nomFormule(f, k) }))} />
              )}
              <ChampListe label="Je gagne" value={form.gain_mode} onChange={(v) => maj({ gain_mode: v as GainMode, ...sansImpose() })} options={GAIN_MODES} />
              {form.gain_mode === 'pct'
                ? <ChampMontant key="pct" label={modeInfo.champ} devise="%" decimales={2} zeroVide value={form.marge_pct} onChange={(n) => maj({ marge_pct: Math.min(500, n ?? 0), ...sansImpose() })} />
                : <ChampMontant key="montant" label={modeInfo.champ} zeroVide value={form.gain_montant} onChange={(n) => maj({ gain_montant: n ?? 0, ...sansImpose() })} />}
            </div>

            {(['frais_dossier', 'imprevus', 'commission', 'arrondi', 'euros'] as const).some(opt) && (
              <div className="mt-4 grid grid-cols-2 gap-x-3 gap-y-4 border-t border-[#052468]/[0.08] pt-4 dark:border-white/[0.08]">
                {opt('frais_dossier') && <ChampMontant label="Frais de dossier" zeroVide value={form.frais_dossier} onChange={(n) => maj({ frais_dossier: n ?? 0 })} />}
                {opt('imprevus') && <ChampMontant label="Imprévus" zeroVide value={form.imprevus} onChange={(n) => maj({ imprevus: n ?? 0 })} />}
                {opt('commission') && <ChampMontant label="Commission" devise="%" decimales={2} zeroVide value={form.commission_pct} onChange={(n) => maj({ commission_pct: Math.min(100, n ?? 0) })} />}
                {opt('arrondi') && <ChampMontant label="Arrondir aux" zeroVide value={form.arrondi} onChange={(n) => maj({ arrondi: Math.min(1000000, n ?? 0) })} />}
                {opt('euros') && <ChampMontant label="1 euro vaut" decimales={3} zeroVide value={form.taux_eur} onChange={(n) => maj({ taux_eur: n ?? 0 })} />}
              </div>
            )}

            <LignesInfos className="mt-4 tabular-nums">
              <LigneInfo label="Coût total">{money(affiche.cout_complet)}</LigneInfo>
              {affiche.commission > 0 && <LigneInfo label="Commission">{money(affiche.commission)}</LigneInfo>}
              <LigneInfo label="Votre gain" className={cx('font-bold', perte ? '!text-red-700 dark:!text-red-400' : '!text-emerald-700 dark:!text-emerald-300')}>
                {money(affiche.benefice)}{pctGain !== null && ` (${pctGain} %)`}
              </LigneInfo>
            </LignesInfos>

            <ChampMontant key={fVue?.cle ?? 'prix'} className="mt-4" label={categories ? 'Prix par adulte' : 'Prix par personne'} grand
              value={impose ? imposeVue : affiche.prix_par_pax} zeroVide={!impose} onChange={setImpose}
              actions={impose ? <ActionLibelle onClick={() => setImpose(null)}>Revenir au prix calculé</ActionLibelle> : undefined}
              aide={[affiche.prix_par_pax_eur > 0 ? `Soit ${nombreFr(affiche.prix_par_pax_eur)} EUR` : null, impose ? 'saisi à la main' : 'calculé, modifiable', categories ? 'en chambre partagée' : null].filter(Boolean).join(', ').replace(/^./, (c) => c.toUpperCase())} />

            {categories && (
              <LignesInfos className="mt-3 tabular-nums">
                {affiche.individuelles > 0 && <LigneInfo label="Supplément chambre seule">{money(affiche.supplement_individuelle)}</LigneInfo>}
                {affiche.enfants > 0 && <LigneInfo label="Prix par enfant">{money(affiche.prix_enfant)}</LigneInfo>}
              </LignesInfos>
            )}

            <div className="mt-4 rounded-[10px] bg-[#F3F6FB] px-4 py-3 dark:bg-[#151f35]">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-sm font-semibold text-[var(--ut-navy)] dark:text-white">Total à facturer</span>
                <strong className="text-xl font-bold tabular-nums text-[var(--ut-navy)] dark:text-white">{money(affiche.prix_total)}</strong>
              </div>
              <p className="mt-0.5 text-[13px] text-gray-600 dark:text-gray-400">Pour {voyageursTexte(affiche)}{fVue ? `, ${nomFormule(fVue, formules!.indexOf(fVue))}` : ''}</p>
            </div>
            {perte && <Alert severity="error" sx={{ mt: 2, borderRadius: '10px' }}>Vous vendez à perte : il manque {money(-affiche.benefice)}.</Alert>}

            {calc.formules.length > 0 && (
              <div className="mt-3 overflow-hidden rounded-[10px] border border-[#052468]/[0.1] dark:border-white/[0.1]">
                <table className="w-full text-[13px] tabular-nums">
                  <thead className="bg-[#F3F6FB] text-gray-600 dark:bg-[#151f35] dark:text-gray-400">
                    <tr><th className="px-3 py-2 text-left font-semibold">Formule</th><th className="px-3 py-2 text-right font-semibold">Total</th><th className="px-3 py-2 text-right font-semibold">Gain</th></tr>
                  </thead>
                  <tbody>
                    {calc.formules.map((f, k) => (
                      <tr key={f.cle} onClick={() => setVue(f.cle)} className={cx('cursor-pointer border-t border-[#052468]/[0.07] dark:border-white/[0.07]', f.cle === fVue?.cle && 'bg-[#052468]/[0.04] font-bold dark:bg-white/[0.04]')}>
                        <td className="max-w-[110px] truncate px-3 py-1.5">{nomFormule(f, k)}</td>
                        <td className="px-3 py-1.5 text-right">{money(f.prix_total)}</td>
                        <td className={cx('px-3 py-1.5 text-right', f.benefice < 0 && 'text-red-700 dark:text-red-400')}>{money(f.benefice)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="mt-2">
              <Depliant label={simulation ? 'Masquer la simulation' : 'Et si le groupe changeait de taille ?'} ouvert={simulation} onBasculer={() => setSimulation((v) => !v)}>
                <div className="overflow-hidden rounded-[10px] border border-[#052468]/[0.1] dark:border-white/[0.1]">
                  <table className="w-full text-[13px] tabular-nums">
                    <thead className="bg-[#F3F6FB] text-gray-600 dark:bg-[#151f35] dark:text-gray-400">
                      <tr><th className="px-3 py-2 text-left font-semibold">{opt('enfants') ? 'Adultes' : 'Payants'}</th><th className="px-3 py-2 text-right font-semibold">{categories ? 'Prix adulte' : 'Prix par personne'}</th><th className="px-3 py-2 text-right font-semibold">Gain</th></tr>
                    </thead>
                    <tbody>
                      {affiche.simulation.map((s) => (
                        <tr key={s.pax_payants} className={cx('border-t border-[#052468]/[0.07] dark:border-white/[0.07]', s.pax_payants === affiche.pax_payants && 'bg-[#052468]/[0.04] font-bold dark:bg-white/[0.04]')}>
                          <td className="px-3 py-1.5">{s.pax_payants}</td><td className="px-3 py-1.5 text-right">{money(s.prix_par_pax)}</td>
                          <td className={cx('px-3 py-1.5 text-right', s.benefice < 0 && 'text-red-700 dark:text-red-400')}>{money(s.benefice)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Depliant>
            </div>
          </SectionFiche>

          {/* Suites */}
          <div className="space-y-3">
            <p className="text-[13px] text-gray-500 dark:text-gray-400">Votre client reçoit le service, son programme et son prix total. Vos coûts, votre gain et les prix par personne restent internes.</p>
            <div className="grid grid-cols-2 gap-2">
              <Button variant="outlined" onClick={pdf} disabled={!!enCours} startIcon={icone('pdf', <FileText size={18} />)} sx={{ minHeight: 42 }}>PDF</Button>
              <Button variant={form.statut === 'brouillon' ? 'contained' : 'outlined'} onClick={() => envoyer()} disabled={!!enCours || (!client && !newClient)} startIcon={icone('envoyer', <Send size={18} />)} sx={{ minHeight: 42 }}>Envoyer</Button>
            </div>
            {convertie ? (
              form.inscription_id
                ? <Button component={Link} to={`/inscriptions/${form.inscription_id}`} variant="contained" fullWidth startIcon={<CalendarCheck size={18} />} sx={{ minHeight: 44 }}>Voir l'inscription {form.inscription?.reference ?? ''}</Button>
                : <Button component={Link} to={`/reservations/${form.reservation_id}`} variant="contained" fullWidth startIcon={<CalendarCheck size={18} />} sx={{ minHeight: 44 }}>Voir la réservation {form.reservation?.reference ?? ''}</Button>
            ) : (
              <Button variant={form.statut === 'brouillon' ? 'outlined' : 'contained'} color="primary" fullWidth onClick={() => { setChoix(accord?.formule ?? fVue?.cle ?? null); setConfirm('convertir') }} disabled={!!enCours || (!client && !newClient)}
                startIcon={icone('convertir', <CalendarCheck size={18} />)} sx={{ minHeight: 44 }}>
                {accord ? "Créer l'inscription" : "Le client accepte : créer l'inscription"}
              </Button>
            )}
            {!convertie && !client && !newClient && <p className="text-[13px] text-gray-500 dark:text-gray-400">Choisissez un client pour lui envoyer le prix ou créer son inscription.</p>}
            {!convertie && (client || newClient) && !form.date_debut && <p className="text-[13px] text-gray-500 dark:text-gray-400">Indiquez la date de départ pour créer l'inscription.</p>}
            {convertie && dirty && <Alert severity="warning" sx={{ borderRadius: '10px' }}>Le client a déjà accepté : ces modifications ne changeront pas son dossier.</Alert>}
          </div>

          {!isNew && !convertie && <PageClient lien={form.lien} statut={form.statut} enCours={!!enCours} onCopier={copierLien} onVoir={voirPage} />}
          {!!form.versions?.length && <AutresVersions versions={form.versions} />}
        </aside>
      </div>

      {formules ? (
        <Modal open={confirm === 'convertir'} onClose={() => setConfirm(null)} title="Le client accepte quelle formule ?" widthClass="max-w-lg" guardUnsaved={false}>
          <div className="space-y-4">
            <CartesChoix label="Formule choisie" cols={1} value={choix ?? ''} onChange={(v) => setChoix(v)}
              options={calc.formules.map((f, k) => ({ value: f.cle ?? '', label: nomFormule(f, k), aide: `${money(f.prix_total)} pour ${voyageursTexte(f)}` }))} />
            <p className="text-sm text-gray-600 dark:text-gray-400">
              Son inscription et sa facture seront créées au prix de cette formule.
              {hasModule('suppliers_expenses') && lignesUtiles.length ? ' Les coûts de la formule seront enregistrés en dépenses à payer.' : ''}
              {choisie && choisie.benefice < -0.5 ? ' Attention : cette formule est vendue à perte.' : ''}
            </p>
          </div>
          <PiedFenetre>
            <Button variant="outlined" onClick={() => setConfirm(null)} sx={{ minHeight: 40 }}>Annuler</Button>
            <Button variant="contained" disabled={!choisie} onClick={() => { setConfirm(null); convertir(choix) }} startIcon={<CalendarCheck size={18} />} sx={{ minHeight: 40, px: 2.5 }}>
              Créer l'inscription
            </Button>
          </PiedFenetre>
        </Modal>
      ) : (
        <ConfirmDialog open={confirm === 'convertir'} tone="primary" title="Créer l'inscription ?" confirmLabel="Créer"
          message={`Une inscription de ${money(calc.prix_total)} pour ${voyageursTexte(calc)} et sa facture seront créées.`
            + (hasModule('suppliers_expenses') && lignesUtiles.length ? ' Les coûts seront enregistrés en dépenses à payer.' : '')
            + (perte ? ' Attention : vous vendez à perte.' : '')}
          onCancel={() => setConfirm(null)} onConfirm={() => { setConfirm(null); convertir(null) }} />
      )}
      {version && <NouvelleVersion cotation={form} onClose={() => setVersion(false)} onCreee={(c) => { setVersion(false); navigate(`/cotations/${c.id}`) }} />}
      {ajoutTache.fenetre}
      {envoi && client && (
        <WhatsAppSendModal open onClose={() => setEnvoi(null)} defaultTemplate={envoi} onEnvoye={(_canal, modele) => { if (modele !== 'custom') marquerEnvoyee() }}
          allowedTemplates={form.statut === 'envoyee' ? ['proposition', 'relanceCotation', 'custom'] : ['proposition', 'custom']}
          context={{
            client: { id: client.id, prenom: client.prenom, nom: client.nom, telephone: client.telephone },
            rappel: { detail: form.titre, date: form.envoyee_le, expiration: form.valide_jusqu_au || null },
            proposition: {
              titre: form.titre, quand: periode && d ? `${periode} (${dureeTexte(d)})` : periode, voyageurs: voyageursTexte(calc),
              prix: calc.formules.length ? calc.formules.map((f, k) => ({ nom: nomFormule(f, k), total: f.prix_total })) : [{ nom: null, total: calc.prix_total }],
              valable: form.valide_jusqu_au || null, lien: form.lien?.url ?? null,
            },
            agencyName: agency?.name, agencyPhone: agency?.phone ?? undefined,
          }}
          pieces={[{ type: 'cotation', id: Number(id), label: `Proposition ${form.reference ?? ''}`.trim() }]} />
      )}
      <ConfirmDialog open={confirm === 'lien'} tone="primary" title="Remplacer le lien du client ?" confirmLabel="Remplacer"
        message="L'ancien lien ne s'ouvrira plus. Envoyez le nouveau à votre client."
        onCancel={() => setConfirm(null)} onConfirm={async () => { setConfirm(null); if (await obtenirLien(form, true)) toast.push({ tone: 'success', title: 'Nouveau lien prêt à envoyer' }) }} />
      <ConfirmDialog open={!!retrait} title="Retirer cette formule ?" confirmLabel="Retirer"
        message="Les coûts propres à cette formule seront retirés aussi. Les coûts communs restent."
        onCancel={() => setRetrait(null)} onConfirm={() => { if (retrait) retirerFormule(retrait); setRetrait(null) }} />
      <ConfirmDialog open={confirm === 'quitter'} title="Quitter sans enregistrer ?" confirmLabel="Quitter" message="Les modifications non enregistrées seront perdues."
        onCancel={() => setConfirm(null)} onConfirm={() => { setConfirm(null); navigate('/cotations') }} />
    </div>
  )
}
