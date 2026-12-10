// src/features/cotations/CotationEditorPage.tsx
// Une cotation en trois questions : pour qui, ce que ça coûte, ce qu'on gagne.
// Le prix se calcule en direct et se modifie librement. Seules les options
// activées par l'agence (Paramètres > Cotations) apparaissent.
import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import IconButton from '@mui/material/IconButton'
import InputAdornment from '@mui/material/InputAdornment'
import MenuItem from '@mui/material/MenuItem'
import TextField from '@mui/material/TextField'
import {
  ArrowLeft, Save, Plus, X, FileText, Copy, CalendarCheck, CalendarDays, ChevronDown, Hash, MapPin, MessageCircle, MoreHorizontal, Plane,
  Receipt, Route, Settings, StickyNote, Tag, Ticket, TrendingUp, Truck, Users,
} from '../../ui/icons'
import { ActionLibelle, Champ, ChampListe, ChampMontant, Depliant, GrilleChamps } from '../../ui/Champs'
import { LigneInfo, LignesInfos, menuFiche, SectionFiche } from '../../ui/Fiche'
import { api } from '../../lib/axios'
import { money, cx } from '../../lib/helpers'
import { openWhatsApp } from '../../lib/whatsapp'
import { useAgency } from '../../hooks/useAgency'
import { useRole } from '../../hooks/useRole'
import { useToast } from '../../ui/Toasts'
import { ActionsMenu } from '../../ui/ActionsMenu'
import { ConfirmDialog } from '../../ui/ConfirmDialog'
import { LoadError } from '../../ui/LoadError'
import { Skeleton } from '../../ui/Skeleton'
import { ClientPicker, type NewClient } from '../visas/ClientPicker'
import { computeCotation, montantLigne } from './calcul'
import { useMontant } from '../../ui/Montant'
import { openCotationPdf } from './CotationsPage'
import {
  CATEGORIES, GAIN_MODES, REGLAGES_DEFAUT, STATUT_LABELS, emptyLigne, nouvelleCotation,
  type Cotation, type CotationLigne, type CotationReglages, type CotationStatut, type GainMode, type LigneType, type OptionCotation,
} from './types'
import { nomMembre } from '../../ui/Createur'

const day = (v: unknown) => (v ? String(v).slice(0, 10) : '')
const nomClient = (c?: { nom?: string | null; prenom?: string | null } | null) => [c?.prenom, c?.nom].filter(Boolean).join(' ').trim()
const dateFr = (d?: string | null) => (d ? new Date(`${d}T00:00:00`).toLocaleDateString('fr-FR') : '')
const vide = (l: CotationLigne) => !l.prestation.trim() && !Number(l.cout_unitaire)

function fromServer(c: any): Cotation {
  const lignes = (c.lignes ?? []).map((l: any): CotationLigne => ({
    categorie: l.categorie ?? '', prestation: l.prestation, fournisseur: l.fournisseur ?? '', quantite: Number(l.quantite ?? 1),
    cout_unitaire: Number(l.cout_unitaire ?? 0), type: l.type, note: l.note ?? '',
  }))
  return {
    ...c,
    date_debut: day(c.date_debut), date_fin: day(c.date_fin), valide_jusqu_au: day(c.valide_jusqu_au),
    destination: c.destination ?? '', inclus: c.inclus ?? '', conditions: c.conditions ?? '', notes: c.notes ?? '',
    gain_mode: c.gain_mode ?? 'pct', prix_impose: c.prix_impose ?? null,
    lignes: lignes.length ? lignes : [emptyLigne()],
  }
}

/** Coût d'une ligne. Les attributs data-l / data-c servent à passer d'un champ à l'autre avec Entrée. */
function CoutLigne({ i, value, onChange, onKeyDown }: { i: number; value: number; onChange: (n: number | null) => void; onKeyDown: (e: React.KeyboardEvent) => void }) {
  const m = useMontant(value, onChange, true, 0)
  return (
    <TextField fullWidth value={m.value} onChange={(e) => m.onChange(e.target.value)} onFocus={m.onFocus} onBlur={m.onBlur} onKeyDown={onKeyDown} placeholder="0" autoComplete="off"
      slotProps={{
        htmlInput: { inputMode: m.inputMode, 'data-l': i, 'data-c': 'cout', 'aria-label': `Coût ${i + 1}`, className: 'text-right font-semibold tabular-nums' },
        input: { endAdornment: <InputAdornment position="end"><span className="text-[0.8rem] font-semibold">XOF</span></InputAdornment> },
      }} />
  )
}

export default function CotationEditorPage() {
  const { id } = useParams()
  const isNew = !id
  const { agency, isLoading: agenceCharge } = useAgency()

  const q = useQuery({
    queryKey: ['cotation', Number(id)],
    queryFn: async () => (await api.get(`/cotations/${id}`)).data,
    enabled: !isNew,
    staleTime: 0,
  })

  if (!isNew && q.isError) return <LoadError what="la cotation" onRetry={() => q.refetch()} />
  if (agenceCharge || (!isNew && !q.data)) {
    return <div className="space-y-4"><Skeleton className="h-9 w-64" /><Skeleton className="h-40 w-full" /><Skeleton className="h-56 w-full" /></div>
  }
  const reglages: CotationReglages = { ...REGLAGES_DEFAUT, ...(agency?.cotation_reglages ?? {}) }
  return <Editeur key={id ?? 'nouvelle'} id={id} initial={isNew ? nouvelleCotation(reglages) : fromServer(q.data)} reglages={reglages} />
}

function Editeur({ id, initial, reglages }: { id?: string; initial: Cotation; reglages: CotationReglages }) {
  const isNew = !id
  const navigate = useNavigate()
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
  const [confirm, setConfirm] = useState<'convertir' | 'quitter' | null>(null)
  const [enCours, setEnCours] = useState<string | null>(null)

  useEffect(() => {
    if (!dirty) return
    const h = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = '' }
    window.addEventListener('beforeunload', h)
    return () => window.removeEventListener('beforeunload', h)
  }, [dirty])

  const maj = (patch: Partial<Cotation>) => { setForm((f) => ({ ...f, ...patch })); setDirty(true) }
  const majLigne = (i: number, patch: Partial<CotationLigne>) => maj({ lignes: form.lignes.map((l, j) => (j === i ? { ...l, ...patch } : l)) })
  const focusLigne = (i: number, col: string) => setTimeout(() => lignesRef.current?.querySelector<HTMLInputElement>(`[data-l="${i}"][data-c="${col}"]`)?.focus(), 0)
  const ajouter = () => {
    maj({ lignes: [...form.lignes, emptyLigne(form.lignes[form.lignes.length - 1]?.type)] })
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

  const calc = useMemo(() => computeCotation(form, form.lignes), [form])
  const convertie = !!(form.inscription_id || form.reservation_id)
  const client = form.client ?? null
  const perte = calc.benefice < -0.5 && calc.cout_complet > 0
  const impose = form.prix_impose !== null

  // Une option désactivée reste visible si cette cotation s'en sert déjà
  const valeurOption: Record<OptionCotation, number> = {
    frais_dossier: form.frais_dossier, imprevus: form.imprevus, commission: form.commission_pct, gratuites: form.gratuites, arrondi: form.arrondi, euros: form.taux_eur,
  }
  const opt = (o: OptionCotation) => reglages.options[o] || Number(valeurOption[o]) > 0

  // ── Validation ──
  const lignesUtiles = form.lignes.filter((l) => !vide(l))
  const erreurs: Record<string, string> = {}
  if (!form.titre.trim()) erreurs.titre = 'Indiquez le nom du voyage.'
  if (!(Number(form.pax_payants) >= 1)) erreurs.pax = 'Indiquez le nombre de voyageurs.'
  if (newClient && !newClient.nom.trim()) erreurs.client = 'Indiquez le nom du client.'
  if (form.date_debut && form.date_fin && form.date_fin < form.date_debut) erreurs.date_fin = 'Le retour précède le départ.'
  if (lignesUtiles.some((l) => !l.prestation.trim())) erreurs.lignes = 'Donnez un nom à chaque coût.'
  const montre = (k: string) => (tried ? erreurs[k] : undefined)

  const corps = (clientId: number | null) => ({
    titre: form.titre.trim(), client_id: clientId, destination: form.destination?.trim() || null,
    date_debut: form.date_debut || null, date_fin: form.date_fin || null, valide_jusqu_au: form.valide_jusqu_au || null,
    statut: form.statut, inclus: form.inclus?.trim() || null, conditions: form.conditions?.trim() || null, notes: form.notes?.trim() || null,
    pax_payants: Math.max(1, Math.floor(Number(form.pax_payants) || 1)), gratuites: Math.max(0, Math.floor(Number(form.gratuites) || 0)),
    gain_mode: form.gain_mode, marge_pct: Number(form.marge_pct) || 0, gain_montant: Number(form.gain_montant) || 0, prix_impose: form.prix_impose,
    commission_pct: Number(form.commission_pct) || 0, frais_dossier: Number(form.frais_dossier) || 0, imprevus: Number(form.imprevus) || 0,
    arrondi: Math.max(0, Math.floor(Number(form.arrondi) || 0)), taux_eur: Number(form.taux_eur) || 0,
    lignes: lignesUtiles.map((l) => ({
      categorie: l.categorie?.trim() || null, prestation: l.prestation.trim(), fournisseur: l.fournisseur?.trim() || null,
      quantite: Number(l.quantite) || 1, cout_unitaire: Number(l.cout_unitaire) || 0, type: l.type, note: l.note?.trim() || null,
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
      qc.invalidateQueries({ queryKey: ['cotations'] })
      qc.setQueryData(['cotation', Number(saved.id)], saved)
      setForm(fromServer(saved)); setDirty(false); setTried(false); setOuvertes(new Set())
      return saved
    } catch (err: any) {
      const d = err?.response?.data
      toast.push({ tone: 'error', title: (d?.errors ? (Object.values(d.errors).flat()[0] as string) : null) || d?.message || "L'enregistrement a échoué." })
      return null
    }
  }

  /** Enregistre puis enchaîne (PDF, WhatsApp, réservation) : pas besoin de deux clics. */
  const avec = async (nom: string, suite: (c: any) => Promise<void> | void) => {
    if (enCours) return
    setEnCours(nom)
    try {
      const c = dirty || isNew ? await enregistrer() : form
      if (!c) return
      await suite(c)
      if (isNew) navigate(`/cotations/${c.id}`, { replace: true })
    } finally { setEnCours(null) }
  }

  const sauver = () => avec('sauver', () => { toast.push({ tone: 'success', title: 'Cotation enregistrée' }) })
  const pdf = () => avec('pdf', (c) => openCotationPdf(Number(c.id), (m) => toast.push({ tone: 'error', title: m })))
  const whatsapp = () => avec('whatsapp', async (c) => {
    const n = computeCotation(fromServer(c), fromServer(c).lignes)
    const texte = [
      `Bonjour ${c.client?.prenom || c.client?.nom || ''}`.trim() + ',', '',
      `Voici notre proposition pour « ${c.titre} »${c.date_debut ? `, départ le ${dateFr(day(c.date_debut))}` : ''} :`,
      ...(c.inclus ? ['', 'Ce qui est inclus :', ...String(c.inclus).split(/\r?\n/).map((l) => l.replace(/^\s*[-*•–]\s*/, '').trim()).filter(Boolean).map((l) => `- ${l}`), ''] : []),
      // La cotation reste interne : le client reçoit le service et son prix total
      `Prix total du service : ${money(n.prix_total)}${n.voyageurs > 1 ? ` pour ${n.voyageurs} voyageurs` : ''}`,
      ...(c.valide_jusqu_au ? [`Valable jusqu'au ${dateFr(day(c.valide_jusqu_au))}`] : []),
      '', agency?.name ?? '',
    ].join('\n')
    if (!c.client?.telephone || !openWhatsApp(c.client.telephone, texte)) {
      toast.push({ tone: 'error', title: "Ce client n'a pas de numéro de téléphone valide." })
      return
    }
    if (c.statut === 'brouillon') {
      const maj2 = (await api.put(`/cotations/${c.id}`, { statut: 'envoyee' })).data
      qc.setQueryData(['cotation', Number(c.id)], maj2)
      qc.invalidateQueries({ queryKey: ['cotations'] })
      setForm(fromServer(maj2))
    }
  })
  const convertir = () => avec('convertir', async (c) => {
    try {
      const res = (await api.post(`/cotations/${c.id}/convertir`)).data
      for (const k of ['cotations', 'inscriptions', 'departs', 'depenses', 'factures', 'dashboard-v2']) qc.invalidateQueries({ queryKey: [k] })
      qc.setQueryData(['cotation', Number(c.id)], res.cotation)
      setForm(fromServer(res.cotation))
      toast.push({ tone: 'success', title: `Inscription ${res.inscription?.reference ?? ''} créée${res.depenses ? `, ${res.depenses} dépense${res.depenses > 1 ? 's' : ''} à payer` : ''}` })
    } catch (err: any) {
      toast.push({ tone: 'error', title: err?.response?.data?.message || 'L’inscription n’a pas pu être créée.' })
    }
  })
  const mDupliquer = useMutation({
    mutationFn: async () => (await api.post(`/cotations/${id}/dupliquer`)).data,
    onSuccess: (c: any) => { qc.invalidateQueries({ queryKey: ['cotations'] }); toast.push({ tone: 'success', title: 'Copie créée' }); navigate(`/cotations/${c.id}`) },
    onError: (err: any) => toast.push({ tone: 'error', title: err?.response?.data?.message || 'Duplication impossible.' }),
  })

  const quitter = () => (dirty ? setConfirm('quitter') : navigate('/cotations'))
  const modeInfo = GAIN_MODES.find((m) => m.value === form.gain_mode)!
  const pctGain = calc.cout_complet > 0 ? Math.round((calc.benefice / calc.cout_complet) * 100) : null
  const icone = (nom: string, i: React.ReactNode) => (enCours === nom ? <CircularProgress size={16} color="inherit" /> : i)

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
              ...(!isNew ? [{ label: 'Dupliquer', icon: <Copy size={15} />, disabled: dirty || mDupliquer.isPending, onClick: () => mDupliquer.mutate() }] : []),
              ...(isAdmin ? [{ label: 'Régler mes calculs', icon: <Settings size={15} />, disabled: dirty, onClick: () => navigate('/agency/settings#cotations') }] : []),
            ]} />
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-4">
          {/* 1. Le voyage */}
          <SectionFiche titre="Le voyage" Icone={Plane}>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-6">
              <Champ className={opt('gratuites') ? 'sm:col-span-3' : 'sm:col-span-4'} label="Nom du voyage" requis Icone={Route} maxLength={200} placeholder="Circuit Saloum, 3 jours"
                value={form.titre} autoFocus={isNew} onChange={(v) => maj({ titre: v })} erreur={montre('titre')} />
              <Champ className={opt('gratuites') ? '' : 'sm:col-span-2'} label={opt('gratuites') ? 'Payants' : 'Voyageurs'} requis Icone={Users} inputMode="numeric" maxLength={4}
                value={Number(form.pax_payants) > 0 ? String(form.pax_payants) : ''} onChange={(v) => maj({ pax_payants: Math.min(1000, Number(v.replace(/\D/g, '')) || 0) })} erreur={montre('pax')} />
              {opt('gratuites') && (
                <Champ className="sm:col-span-2" label="Gratuités" Icone={Ticket} inputMode="numeric" maxLength={3} placeholder="0" aide="Voyagent sans payer."
                  value={Number(form.gratuites) > 0 ? String(form.gratuites) : ''} onChange={(v) => maj({ gratuites: Math.min(200, Number(v.replace(/\D/g, '')) || 0) })} />
              )}
              <div className="sm:col-span-6">
                <ClientPicker label="Client (facultatif pour chiffrer)"
                  value={client ? { id: client.id, label: nomClient(client) || `Client ${client.id}`, telephone: client.telephone } : null}
                  newClient={newClient}
                  onSelect={(c) => maj({ client_id: c?.id ?? null, client: c ? { id: c.id, nom: c.label, prenom: null, telephone: c.telephone } : null })}
                  onNewClient={(c) => { setNewClient(c); setDirty(true) }} error={montre('client')} />
              </div>
              <Champ className="sm:col-span-3" label="Départ" type="date" Icone={CalendarDays} value={form.date_debut ?? ''} onChange={(v) => maj({ date_debut: v })} />
              <Champ className="sm:col-span-3" label="Retour" type="date" Icone={CalendarDays} min={form.date_debut || undefined} value={form.date_fin ?? ''}
                onChange={(v) => maj({ date_fin: v })} erreur={montre('date_fin')} />
            </div>
          </SectionFiche>

          {/* 2. Les coûts */}
          <SectionFiche titre="Ce que ça vous coûte" Icone={Receipt}
            actions={<span className="text-[0.95rem] font-bold tabular-nums text-[var(--ut-navy)] dark:text-white">{money(calc.lignes_total)}</span>}>
            <div ref={lignesRef} className="space-y-3 sm:space-y-2">
              <div className="hidden gap-2 px-0.5 text-[0.8rem] font-semibold text-gray-600 dark:text-gray-400 sm:grid sm:grid-cols-[minmax(0,1fr)_150px_150px_84px]" aria-hidden="true">
                <span>Prestation</span><span className="text-right">Coût</span><span>Pour</span><span />
              </div>
              {form.lignes.map((l, i) => {
                const plus = ouvertes.has(i)
                const resume = [l.quantite !== 1 ? `quantité ${l.quantite}` : null, l.fournisseur, l.categorie, l.note].filter(Boolean).join(', ')
                const total = montantLigne(l) * (l.type === 'fixe' ? 1 : calc.voyageurs)
                const soit = total > 0 && total !== l.cout_unitaire ? `soit ${money(total)}` : null
                return (
                  <div key={i} className="rounded-xl border border-[#052468]/[0.1] p-3 dark:border-white/[0.1] sm:rounded-none sm:border-0 sm:p-0">
                    <div className="grid grid-cols-2 items-center gap-2 sm:grid-cols-[minmax(0,1fr)_150px_150px_84px]">
                      <TextField className="col-span-2 sm:col-span-1" fullWidth placeholder="Hôtel, bus, guide…" value={l.prestation}
                        error={tried && !vide(l) && !l.prestation.trim()} onChange={(e) => majLigne(i, { prestation: e.target.value })}
                        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); focusLigne(i, 'cout') } }}
                        slotProps={{ htmlInput: { 'data-l': i, 'data-c': 'nom', maxLength: 255, 'aria-label': `Prestation ${i + 1}` } }} />
                      <CoutLigne i={i} value={l.cout_unitaire} onChange={(n) => majLigne(i, { cout_unitaire: n ?? 0 })} onKeyDown={entree(i)} />
                      <TextField select fullWidth value={l.type} onChange={(e) => majLigne(i, { type: e.target.value as LigneType })}
                        slotProps={{ select: { SelectDisplayProps: { 'aria-label': `Coût ${i + 1} pour` } as React.HTMLAttributes<HTMLDivElement> } }}>
                        <MenuItem value="variable">Par personne</MenuItem>
                        <MenuItem value="fixe">Le groupe</MenuItem>
                      </TextField>
                      <div className="col-span-2 flex justify-end sm:col-span-1">
                        <IconButton aria-expanded={plus} aria-label={`Plus de détails, coût ${i + 1}`} title="Quantité, fournisseur, note"
                          onClick={() => setOuvertes((s) => { const n = new Set(s); if (n.has(i)) n.delete(i); else n.add(i); return n })}
                          sx={{ color: plus || resume ? 'var(--ut-orange-texte)' : undefined }}><MoreHorizontal size={20} /></IconButton>
                        <IconButton aria-label={`Supprimer le coût ${i + 1}`} onClick={() => retirer(i)} sx={{ '&:hover': { color: 'error.main' } }}><X size={20} /></IconButton>
                      </div>
                    </div>
                    {plus ? (
                      <div className="mt-2 grid grid-cols-1 gap-4 rounded-[10px] bg-[#F3F6FB] p-3 dark:bg-[#151f35] sm:grid-cols-2">
                        <ChampMontant label="Quantité" Icone={Hash} devise="" decimales={2} value={l.quantite} onChange={(n) => majLigne(i, { quantite: n ?? 1 })} />
                        <Champ label="Fournisseur" Icone={Truck} maxLength={150} value={l.fournisseur ?? ''} onChange={(v) => majLigne(i, { fournisseur: v })} />
                        <ChampListe label="Catégorie" Icone={Tag} vide="Aucune" value={l.categorie ?? ''} onChange={(v) => majLigne(i, { categorie: v })}
                          options={l.categorie && !CATEGORIES.includes(l.categorie) ? [...CATEGORIES, l.categorie] : CATEGORIES} />
                        <Champ label="Note interne" Icone={StickyNote} maxLength={255} value={l.note ?? ''} onChange={(v) => majLigne(i, { note: v })} />
                      </div>
                    ) : (resume || soit) && (
                      <p className="mt-1 px-0.5 text-[0.8rem] text-gray-500 dark:text-gray-400">{[resume, soit].filter(Boolean).join(', ')}</p>
                    )}
                  </div>
                )
              })}
            </div>
            {montre('lignes') && <p role="alert" className="mx-0.5 mt-2 text-[0.8rem] text-red-700 dark:text-red-400">{erreurs.lignes}</p>}
            <Button startIcon={<Plus size={18} />} onClick={ajouter} sx={{ mt: 1.5, ml: -1 }}>Ajouter un coût</Button>
          </SectionFiche>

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
                <Champ className="sm:col-span-2" label="Ce qui est inclus" lignes={4} maxLength={5000} aide="Visible par le client, une ligne par élément."
                  placeholder={'Hébergement en hôtel 4 étoiles\nTransferts et transport\nGuide francophone'} value={form.inclus ?? ''} onChange={(v) => maj({ inclus: v })} />
                <Champ label="Destination" Icone={MapPin} maxLength={150} value={form.destination ?? ''} onChange={(v) => maj({ destination: v })} />
                <Champ label="Prix valable jusqu'au" type="date" Icone={CalendarDays} value={form.valide_jusqu_au ?? ''} onChange={(v) => maj({ valide_jusqu_au: v })} />
                <Champ label="Conditions" lignes={3} maxLength={5000} aide="Visibles par le client." placeholder="Acompte de 30 % à la réservation…"
                  value={form.conditions ?? ''} onChange={(v) => maj({ conditions: v })} />
                <Champ label="Notes internes" lignes={3} maxLength={5000} aide="Jamais montrées au client." value={form.notes ?? ''} onChange={(v) => maj({ notes: v })} />
              </GrilleChamps>
            ) : (
              <p className="text-sm text-gray-600 dark:text-gray-400">
                {[form.inclus?.trim() && 'Inclus décrit', form.destination, form.valide_jusqu_au && `valable jusqu'au ${dateFr(form.valide_jusqu_au)}`, form.conditions && 'conditions renseignées'].filter(Boolean).join(', ')
                  || 'Facultatif : ce qui est inclus, la destination, la validité du prix et vos conditions.'}
              </p>
            )}
          </SectionFiche>
        </div>

        {/* 3. Le prix */}
        <aside className="space-y-4 lg:sticky lg:top-4">
          <SectionFiche titre="Votre gain et votre prix" Icone={TrendingUp}>
            <div className="space-y-4">
              <ChampListe label="Je gagne" value={form.gain_mode} onChange={(v) => maj({ gain_mode: v as GainMode, prix_impose: null })} options={GAIN_MODES} />
              {form.gain_mode === 'pct'
                ? <ChampMontant key="pct" label={modeInfo.champ} devise="%" decimales={2} zeroVide value={form.marge_pct} onChange={(n) => maj({ marge_pct: Math.min(500, n ?? 0), prix_impose: null })} />
                : <ChampMontant key="montant" label={modeInfo.champ} zeroVide value={form.gain_montant} onChange={(n) => maj({ gain_montant: n ?? 0, prix_impose: null })} />}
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
              <LigneInfo label="Coût total">{money(calc.cout_complet)}</LigneInfo>
              {calc.commission > 0 && <LigneInfo label="Commission">{money(calc.commission)}</LigneInfo>}
              <LigneInfo label="Votre gain" className={cx('font-bold', perte ? '!text-red-700 dark:!text-red-400' : '!text-emerald-700 dark:!text-emerald-300')}>
                {money(calc.benefice)}{pctGain !== null && ` (${pctGain} %)`}
              </LigneInfo>
            </LignesInfos>

            <ChampMontant className="mt-4" label="Prix par personne" grand value={form.prix_impose ?? calc.prix_par_pax} zeroVide={!impose} onChange={(n) => maj({ prix_impose: n })}
              actions={impose ? <ActionLibelle onClick={() => maj({ prix_impose: null })}>Revenir au prix calculé</ActionLibelle> : undefined}
              aide={[calc.prix_par_pax_eur > 0 ? `Soit ${calc.prix_par_pax_eur.toLocaleString('fr-FR')} EUR` : null, impose ? 'saisi à la main' : 'calculé, modifiable'].filter(Boolean).join(', ').replace(/^./, (c) => c.toUpperCase())} />

            <div className="mt-4 flex items-baseline justify-between gap-2 rounded-[10px] bg-[#F3F6FB] px-4 py-3 dark:bg-[#151f35]">
              <span className="text-sm font-semibold text-[var(--ut-navy)] dark:text-white">Total à facturer</span>
              <strong className="text-xl font-bold tabular-nums text-[var(--ut-navy)] dark:text-white">{money(calc.prix_total)}</strong>
            </div>
            {perte && <Alert severity="error" sx={{ mt: 2, borderRadius: '10px' }}>Vous vendez à perte : il manque {money(-calc.benefice)}.</Alert>}

            <div className="mt-2">
              <Depliant label={simulation ? 'Masquer la simulation' : 'Et si le groupe changeait de taille ?'} ouvert={simulation} onBasculer={() => setSimulation((v) => !v)}>
                <div className="overflow-hidden rounded-[10px] border border-[#052468]/[0.1] dark:border-white/[0.1]">
                  <table className="w-full text-[0.8rem] tabular-nums">
                    <thead className="bg-[#F3F6FB] text-gray-600 dark:bg-[#151f35] dark:text-gray-400">
                      <tr><th className="px-3 py-2 text-left font-semibold">Payants</th><th className="px-3 py-2 text-right font-semibold">Prix par personne</th><th className="px-3 py-2 text-right font-semibold">Gain</th></tr>
                    </thead>
                    <tbody>
                      {calc.simulation.map((s) => (
                        <tr key={s.pax_payants} className={cx('border-t border-[#052468]/[0.07] dark:border-white/[0.07]', s.pax_payants === calc.pax_payants && 'bg-[#052468]/[0.04] font-bold dark:bg-white/[0.04]')}>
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
            <p className="text-[0.8rem] text-gray-500 dark:text-gray-400">Votre client reçoit le service et son prix total. Vos coûts, votre gain et le prix par personne restent internes.</p>
            <div className="grid grid-cols-2 gap-2">
              <Button variant="outlined" onClick={pdf} disabled={!!enCours} startIcon={icone('pdf', <FileText size={18} />)} sx={{ minHeight: 42 }}>Proposition</Button>
              <Button variant="outlined" onClick={whatsapp} disabled={!!enCours || (!client && !newClient)} startIcon={icone('whatsapp', <MessageCircle size={18} />)} sx={{ minHeight: 42 }}>WhatsApp</Button>
            </div>
            {convertie ? (
              form.inscription_id
                ? <Button component={Link} to={`/inscriptions/${form.inscription_id}`} variant="contained" fullWidth startIcon={<CalendarCheck size={18} />} sx={{ minHeight: 44 }}>Voir l'inscription {form.inscription?.reference ?? ''}</Button>
                : <Button component={Link} to={`/reservations/${form.reservation_id}`} variant="contained" fullWidth startIcon={<CalendarCheck size={18} />} sx={{ minHeight: 44 }}>Voir la réservation {form.reservation?.reference ?? ''}</Button>
            ) : (
              <Button variant="contained" color="secondary" fullWidth onClick={() => setConfirm('convertir')} disabled={!!enCours || (!client && !newClient)}
                startIcon={icone('convertir', <CalendarCheck size={18} />)} sx={{ minHeight: 44 }}>
                Le client accepte : créer l'inscription
              </Button>
            )}
            {!convertie && !client && !newClient && <p className="text-[0.8rem] text-gray-500 dark:text-gray-400">Choisissez un client pour lui envoyer le prix ou créer son inscription.</p>}
            {!convertie && (client || newClient) && !form.date_debut && <p className="text-[0.8rem] text-gray-500 dark:text-gray-400">Indiquez la date de départ pour créer l'inscription.</p>}
            {convertie && dirty && <Alert severity="warning" sx={{ borderRadius: '10px' }}>Le client a déjà accepté : ces modifications ne changeront pas son dossier.</Alert>}
          </div>
        </aside>
      </div>

      <ConfirmDialog open={confirm === 'convertir'} tone="primary" title="Créer l'inscription ?" confirmLabel="Créer"
        message={`Une inscription de ${money(calc.prix_total)} pour ${calc.voyageurs} voyageur${calc.voyageurs > 1 ? 's' : ''} et sa facture seront créées.`
          + (hasModule('suppliers_expenses') && lignesUtiles.length ? ' Les coûts seront enregistrés en dépenses à payer.' : '')
          + (perte ? ' Attention : vous vendez à perte.' : '')}
        onCancel={() => setConfirm(null)} onConfirm={() => { setConfirm(null); convertir() }} />
      <ConfirmDialog open={confirm === 'quitter'} title="Quitter sans enregistrer ?" confirmLabel="Quitter" message="Les modifications non enregistrées seront perdues."
        onCancel={() => setConfirm(null)} onConfirm={() => { setConfirm(null); navigate('/cotations') }} />
    </div>
  )
}
