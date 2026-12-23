// src/features/agency/AgencySettingsPage.tsx
// Paramètres de l'agence : identité, logo et couleur des documents, coordonnées,
// mentions des factures, réglages des voyages et des cotations.
import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import TextField from '@mui/material/TextField'
import {
  Settings, Upload, Trash2, Save, Palette, Phone, FileText, Building2, Hotel, ArrowRight, Check, Info,
  Banknote, Hash, Landmark, Mail, MapPin, MessageCircle, Scale, Smartphone, type IconComponent,
} from '../../ui/icons'
import { CaseACocher, Champ, ChampListe, ChampMontant, GrilleChamps, GroupeChamps } from '../../ui/Champs'
import { SectionFiche } from '../../ui/Fiche'
import { api } from '../../lib/axios'
import { cx } from '../../lib/helpers'
import logoHironda from '../../assets/brand/hironda-mark.png'
import { nomFormule } from '../../lib/formules'
import { useAuth } from '../../store/auth'
import { useRole } from '../../hooks/useRole'
import { useToast } from '../../ui/Toasts'
import { ConfirmDialog } from '../../ui/ConfirmDialog'
import { LoadError } from '../../ui/LoadError'
import { Skeleton } from '../../ui/Skeleton'
import { pastille } from '../factures/factureShared'
import { CotationReglagesSection } from '../cotations/CotationReglagesSection'
import type { CotationReglages } from '../cotations/types'
import { TacheReglagesSection, type TacheReglages } from '../taches/TacheReglagesSection'
import { VoyageReglagesSection, type VoyageReglages } from '../voyages/VoyageReglagesSection'
import { CachetSection } from './CachetSection'
import { AccesSupportSection } from './AccesSupportSection'
import { toastErreur, toastTropLourd } from '../../lib/erreurs'
import { erreurEmail, erreurTelephone } from '../../lib/saisie'

type Agency = {
  id: number; name: string; slug: string; ref_prefix: string
  email_contact: string | null; phone: string | null; address: string | null; logo_url: string | null
  invoice_footer: string | null; legal_mentions: string | null
  paiement_mobile: string | null; paiement_virement: string | null; paiement_especes: string | null; paiement_whatsapp: string | null
  tva_active?: boolean; tva_taux?: number; tva_fournisseur_id?: number | null; facture_afficher_statut?: boolean
  primary_color: string; cotation_reglages?: CotationReglages; voyage_reglages?: VoyageReglages; tache_reglages?: TacheReglages
  plan: string; status: string; has_cachet?: boolean
}
type Formulaire = Pick<Agency, 'name' | 'ref_prefix' | 'primary_color' | 'cotation_reglages' | 'voyage_reglages' | 'tache_reglages'> & { tva_active: boolean; tva_taux: number; tva_fournisseur_id: number | null; facture_afficher_statut: boolean } & Record<
  'email_contact' | 'phone' | 'address' | 'invoice_footer' | 'legal_mentions' | 'paiement_mobile' | 'paiement_virement' | 'paiement_especes' | 'paiement_whatsapp', string>

const ETATS: Record<string, [string, string]> = {
  active: ['Compte actif', 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'],
  trial: ["Période d'essai", 'bg-sky-100 text-sky-800 dark:bg-sky-500/15 dark:text-sky-200'],
  past_due: ['Paiement en retard', 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-200'],
  suspended: ['Compte suspendu', 'bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300'],
  canceled: ['Abonnement arrêté', 'bg-gray-100 text-gray-600 dark:bg-white/10 dark:text-gray-300'],
}
const COULEURS = [
  ['#052468', 'Bleu marine'], ['#0EA5A6', 'Turquoise'], ['#2563EB', 'Bleu'], ['#7C3AED', 'Violet'],
  ['#DC2626', 'Rouge'], ['#059669', 'Vert'], ['#B9540D', 'Orange'], ['#000000', 'Noir'],
] as const

/** Contraste du texte blanc sur la couleur (les bandeaux des PDF écrivent en blanc). */
function contrasteBlanc(hex: string) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) return null
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  return 1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05)
}

const versFormulaire = (a: Agency): Formulaire => ({
  name: a.name, ref_prefix: a.ref_prefix, primary_color: (a.primary_color || '#052468').toUpperCase(),
  email_contact: a.email_contact ?? '', phone: a.phone ?? '', address: a.address ?? '',
  invoice_footer: a.invoice_footer ?? '', legal_mentions: a.legal_mentions ?? '',
  paiement_mobile: a.paiement_mobile ?? '', paiement_virement: a.paiement_virement ?? '', paiement_especes: a.paiement_especes ?? '', paiement_whatsapp: a.paiement_whatsapp ?? '',
  facture_afficher_statut: !!a.facture_afficher_statut, tva_active: !!a.tva_active, tva_taux: Number(a.tva_taux ?? 18) || 18, tva_fournisseur_id: a.tva_fournisseur_id ?? null,
  ...(a.cotation_reglages ? { cotation_reglages: a.cotation_reglages } : {}),
  ...(a.voyage_reglages ? { voyage_reglages: a.voyage_reglages } : {}),
  ...(a.tache_reglages ? { tache_reglages: a.tache_reglages } : {}),
})

function Bloc({ titre, Icone, aide, children, droite }: { titre: string; Icone: IconComponent; aide?: string; children?: React.ReactNode; droite?: React.ReactNode }) {
  return (
    <SectionFiche titre={titre} Icone={Icone} actions={droite}>
      {aide && <p className={cx('text-sm text-gray-600 dark:text-gray-400', children ? 'mb-4' : '')}>{aide}</p>}
      {children}
    </SectionFiche>
  )
}

export default function AgencySettingsPage() {
  const { user } = useAuth()
  const { isAdmin } = useRole()
  const navigate = useNavigate()
  const toast = useToast()
  const qc = useQueryClient()
  const fichier = useRef<HTMLInputElement>(null)
  const [form, setForm] = useState<Formulaire | null>(null)
  const [retirerLogo, setRetirerLogo] = useState(false)

  useEffect(() => { if (user && !isAdmin) navigate('/dashboard', { replace: true }) }, [user, isAdmin, navigate])

  const q = useQuery<Agency>({ queryKey: ['agency', 'me'], queryFn: async () => (await api.get('/agency/me')).data })
  const agency = q.data
  const initial = useMemo(() => (agency ? versFormulaire(agency) : null), [agency])
  useEffect(() => { if (initial) setForm(initial) }, [initial])
  const modifie = !!form && !!initial && JSON.stringify(form) !== JSON.stringify(initial)

  // Quitter la page avec des modifications non enregistrées : le navigateur demande confirmation
  useEffect(() => {
    if (!modifie) return
    const garde = (e: BeforeUnloadEvent) => { e.preventDefault() }
    window.addEventListener('beforeunload', garde)
    return () => window.removeEventListener('beforeunload', garde)
  }, [modifie])

  const rafraichir = () => { qc.invalidateQueries({ queryKey: ['agency'] }) }
  const mEnregistrer = useMutation({
    // Un taux vidé alors que la TVA est coupée ne doit pas bloquer l'enregistrement
    mutationFn: async (f: Formulaire) => (await api.patch('/agency/me', { ...f, tva_taux: f.tva_taux > 0 ? f.tva_taux : 18 })).data,
    onSuccess: () => { rafraichir(); toast.push({ tone: 'success', title: 'Paramètres enregistrés' }) },
    onError: (e) => toast.push(toastErreur("Les paramètres n'ont pas pu être enregistrés", e)),
  })
  const mLogo = useMutation({
    mutationFn: async (f: File) => { const fd = new FormData(); fd.append('logo', f); return (await api.post('/agency/me/logo', fd, { headers: { 'Content-Type': 'multipart/form-data' } })).data },
    onSuccess: () => { rafraichir(); toast.push({ tone: 'success', title: 'Logo enregistré' }) },
    onError: (e) => toast.push(toastErreur("Le logo n'a pas pu être enregistré", e)),
  })
  const mSansLogo = useMutation({
    mutationFn: async () => (await api.delete('/agency/me/logo')).data,
    onSuccess: () => { rafraichir(); toast.push({ tone: 'success', title: 'Logo retiré' }) },
    onError: (e) => toast.push(toastErreur("Le logo n'a pas pu être retiré", e)),
  })

  // Fournisseurs « Impôts et taxes » de l'agence, pour la TVA à reverser
  const fournisseursTva = useQuery({
    queryKey: ['fournisseurs', 'impots'],
    queryFn: async () => {
      const d = (await api.get('/fournisseurs', { params: { per_page: 200, type: 'impots' } })).data
      return ((Array.isArray(d) ? d : d?.data) ?? []) as { id: number; nom: string }[]
    },
    enabled: !!form?.tva_active,
    staleTime: 60_000,
  })
  if (!user || !isAdmin) return null
  if (q.isError) return <LoadError what="les paramètres de l'agence" erreur={q.error} onRetry={() => q.refetch()} />
  if (q.isLoading || !agency || !form) {
    return <div className="space-y-4"><Skeleton className="h-10 w-72" /><Skeleton className="h-40 w-full" /><Skeleton className="h-56 w-full" /></div>
  }

  const maj = <K extends keyof Formulaire>(k: K, v: Formulaire[K]) => setForm((f) => (f ? { ...f, [k]: v } : f))
  const texte = (k: Exclude<keyof Formulaire, 'cotation_reglages' | 'voyage_reglages' | 'tache_reglages' | 'tva_active' | 'tva_taux' | 'tva_fournisseur_id' | 'facture_afficher_statut'>) => ({ value: String(form[k] ?? ''), onChange: (v: string) => maj(k, v) })
  const choisirLogo = (f: File | null) => {
    if (!f) return
    if (f.size > 2 * 1024 * 1024) return toast.push(toastTropLourd(f, 2))
    mLogo.mutate(f)
  }
  const couleur = form.primary_color
  const contraste = contrasteBlanc(couleur)
  const couleurValide = contraste !== null
  const errTel = erreurTelephone(String(form.phone ?? ''))
  const errEmail = erreurEmail(String(form.email_contact ?? ''))
  const contactValide = !errTel && !errEmail
  const tauxValide = !form.tva_active || (form.tva_taux > 0 && form.tva_taux <= 50)
  const [etat, teinteEtat] = ETATS[agency.status] ?? [agency.status, ETATS.canceled[1]]

  return (
    <form className="space-y-4 pb-2" onSubmit={(e) => { e.preventDefault(); if (modifie && couleurValide && tauxValide && contactValide) mEnregistrer.mutate(form) }}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-xl bg-[#052468]/10 text-[var(--ut-navy)] dark:bg-[#7D9CF7]/15 dark:text-[var(--ut-bleu)] flex items-center justify-center"><Settings size={18} /></span>
          <div>
            <h1 className="text-lg font-bold text-gray-900 dark:text-gray-100">Paramètres de l'agence</h1>
            <p className="text-xs text-gray-500 dark:text-gray-400">Ce que vos clients voient sur les factures, devis et reçus.</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className={cx(pastille, teinteEtat)}>{etat}</span>
          <Link to="/agency/abonnement" className={cx(pastille, 'bg-[#052468]/[0.07] text-[var(--ut-navy)] dark:bg-white/[0.08] dark:text-[var(--ut-bleu)] hover:underline')}>Formule {nomFormule(agency.plan)}</Link>
        </div>
      </div>

      <Bloc titre="Identité" Icone={Building2}>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-[minmax(0,1fr)_220px]">
          <Champ label="Nom de l'agence" requis Icone={Building2} maxLength={255} {...texte('name')} />
          <Champ label="Préfixe des références" requis Icone={Hash} maxLength={3} aide={`Vos références commencent par ${form.ref_prefix || 'ABC'}-`}
            value={form.ref_prefix} onChange={(v) => maj('ref_prefix', v.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 3))} />
        </div>
      </Bloc>

      <Bloc titre="Logo et couleur des documents" Icone={Palette} aide="Ils apparaissent en tête de vos factures, devis et reçus.">
        <div className="grid gap-6 md:grid-cols-2">
          <div className="flex items-center gap-4">
            <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-xl border-2 border-dashed border-[#052468]/[0.16] bg-white dark:border-white/[0.16] dark:bg-white/[0.04]">
              {agency.logo_url ? <img src={agency.logo_url} alt="Logo actuel de l'agence" className="h-full w-full object-contain" /> : <img src={logoHironda} alt="Logo de Hironda, affiché en attendant le vôtre" className="h-full w-full object-contain p-2" />}
            </div>
            <div className="min-w-0 space-y-2">
              <input ref={fichier} type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => { choisirLogo(e.target.files?.[0] ?? null); e.target.value = '' }} />
              <div className="flex flex-wrap gap-2">
                <Button variant="contained" onClick={() => fichier.current?.click()} disabled={mLogo.isPending} sx={{ minHeight: 40 }}
                  startIcon={mLogo.isPending ? <CircularProgress size={16} color="inherit" /> : <Upload size={18} />}>{agency.logo_url ? 'Changer le logo' : 'Ajouter un logo'}</Button>
                {agency.logo_url && <Button color="error" onClick={() => setRetirerLogo(true)} disabled={mSansLogo.isPending} startIcon={<Trash2 size={18} />} sx={{ minHeight: 40 }}>Retirer</Button>}
              </div>
              {!agency.logo_url && <p className="text-xs text-gray-700 dark:text-gray-200">En attendant le vôtre, vos documents portent le logo de Hironda.</p>}
              <p className="text-xs text-gray-500 dark:text-gray-400">PNG, JPG ou WebP, 2 Mo au plus. Fond transparent de préférence.</p>
            </div>
          </div>

          <fieldset className="min-w-0">
            <legend className="label">Couleur</legend>
            <div className="flex flex-wrap items-center gap-2">
              {COULEURS.map(([c, nom]) => (
                <label key={c} className="relative cursor-pointer" title={nom}>
                  <input type="radio" name="couleur" className="peer sr-only" checked={couleur === c} onChange={() => maj('primary_color', c)} aria-label={nom} />
                  <span className="block h-9 w-9 rounded-full border border-black/10 ring-offset-2 ring-offset-white peer-checked:ring-2 peer-checked:ring-[var(--ut-navy)] peer-focus-visible:ring-2 peer-focus-visible:ring-[var(--ut-bleu)] dark:ring-offset-[#0d1321] dark:peer-checked:ring-[var(--ut-bleu)]" style={{ backgroundColor: c }} />
                  {couleur === c && <Check size={16} className="pointer-events-none absolute inset-0 m-auto text-white" />}
                </label>
              ))}
              <label className="inline-flex items-center gap-2">
                <span className="sr-only">Autre couleur</span>
                <input type="color" className="h-10 w-11 cursor-pointer rounded-[10px] border border-[#052468]/20 bg-transparent dark:border-white/[0.16]" value={couleurValide ? couleur : '#052468'} onChange={(e) => maj('primary_color', e.target.value.toUpperCase())} aria-label="Choisir une autre couleur" />
              </label>
              <TextField size="small" value={couleur} onChange={(e) => maj('primary_color', e.target.value.toUpperCase())} error={!couleurValide}
                slotProps={{ htmlInput: { maxLength: 7, 'aria-label': 'Code de la couleur', className: 'font-mono uppercase' } }} sx={{ width: 120 }} />
            </div>
            {!couleurValide ? <p role="alert" className="mt-2 text-[13px] text-red-700 dark:text-red-400">Écrivez la couleur au format #RRGGBB.</p>
              : contraste! < 3 ? <Alert severity="warning" sx={{ mt: 1.5, borderRadius: '10px', py: 0 }}>Couleur claire : le texte blanc de vos documents sera difficile à lire.</Alert> : null}
            <div className="mt-3 max-w-xs overflow-hidden rounded-xl border border-black/10 dark:border-white/10" aria-hidden>
              <div className="flex justify-between px-3 py-2 text-xs font-semibold text-white" style={{ backgroundColor: couleurValide ? couleur : '#052468' }}><span>{form.name || 'Votre agence'}</span><span>Facture</span></div>
              <div className="bg-white px-3 py-2 text-xs text-gray-500">Aperçu de l'en-tête de vos documents</div>
            </div>
          </fieldset>
        </div>
      </Bloc>

      <CachetSection aCachet={!!agency.has_cachet} nomAgence={form.name} />

      <Bloc titre="Coordonnées" Icone={Phone} aide="Affichées sur vos documents et dans les messages envoyés aux clients.">
        <GrilleChamps>
          <Champ label="Téléphone" Icone={Phone} type="tel" inputMode="tel" maxLength={50} {...texte('phone')} erreur={errTel} />
          <Champ label="Email de contact" Icone={Mail} type="email" maxLength={255} {...texte('email_contact')} erreur={errEmail} />
          <Champ className="sm:col-span-2" label="Adresse" Icone={MapPin} lignes={2} maxLength={1000} placeholder="Rue, ville, pays" {...texte('address')} />
        </GrilleChamps>
      </Bloc>

      <Bloc titre="Factures et devis" Icone={FileText}>
        <div className="space-y-5">
          <Champ label="Mentions légales" Icone={Scale} aide="Sous vos coordonnées, sur les factures et les devis." maxLength={255}
            placeholder="Par exemple : NINEA 012345678, RC SN.DKR.2024 B.12345" {...texte('legal_mentions')} />
          <GroupeChamps titre="Comment vous payer" aide="Sur les factures qui restent à payer. Seuls les moyens remplis apparaissent.">
            <GrilleChamps>
              <Champ label="Wave ou Orange Money" Icone={Smartphone} maxLength={150} placeholder="77 000 00 00" {...texte('paiement_mobile')} />
              <Champ label="Virement bancaire" Icone={Landmark} maxLength={255} placeholder="IBAN ou RIB, et la banque" {...texte('paiement_virement')} />
              <Champ label="Espèces" Icone={Banknote} maxLength={255} placeholder="Par exemple : au bureau, du lundi au samedi" {...texte('paiement_especes')} />
              <Champ label="WhatsApp pour les preuves de paiement" Icone={MessageCircle} maxLength={150} placeholder="77 000 00 00" {...texte('paiement_whatsapp')} />
            </GrilleChamps>
          </GroupeChamps>
          <GroupeChamps titre="État de la facture">
            <CaseACocher label="Écrire « Payée », « Partiellement payée » ou « À régler » sur les factures" checked={form.facture_afficher_statut} onChange={(v) => maj('facture_afficher_statut', v)}
              aide="Sans cette case, la facture montre seulement les montants : total, déjà versé, reste à payer. Une facture annulée ou en brouillon le dit toujours." />
          </GroupeChamps>
          <GroupeChamps titre="TVA" aide="Elle porte sur les frais de l'agence seulement : le billet, l'hôtel ou le visa acheté reste hors TVA.">
            <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_180px] sm:items-start">
              <CaseACocher label="Appliquer la TVA à mes ventes" checked={form.tva_active} onChange={(v) => maj('tva_active', v)}
                aide="Elle s'ajoute au prix des nouvelles ventes et apparaît sur les factures et les devis. Les ventes déjà enregistrées ne changent pas." />
              {form.tva_active && (
                <ChampMontant label="Taux" devise="%" decimales={2} value={form.tva_taux || null} onChange={(n) => maj('tva_taux', Math.min(50, Math.max(0, n ?? 0)))}
                  erreur={tauxValide ? undefined : 'Indiquez un taux entre 0,01 et 50 %.'} />
              )}
            </div>
            {form.tva_active && (
              <ChampListe className="mt-4" label="TVA reversée à" vide="Trésor public" value={form.tva_fournisseur_id ? String(form.tva_fournisseur_id) : ''}
                onChange={(v) => maj('tva_fournisseur_id', v ? Number(v) : null)}
                options={(fournisseursTva.data ?? []).filter((f) => f.nom.trim().toLowerCase() !== 'trésor public').map((f) => ({ value: String(f.id), label: f.nom }))}
                aide="Chaque vente avec TVA ajoute une dépense « TVA à reverser » à ce fournisseur, à régler jusqu'à la déclaration : vos marges restent justes." />
            )}
          </GroupeChamps>
          <Champ label="Pied de page (facultatif)" aide="Remplace le pied de page habituel (nom, adresse, contacts) en bas des factures." lignes={3} maxLength={2000} {...texte('invoice_footer')} />
        </div>
      </Bloc>

      {form.voyage_reglages && <VoyageReglagesSection value={form.voyage_reglages} onChange={(r) => maj('voyage_reglages', r)} />}

      <Bloc titre="Hôtels et véhicules" Icone={Hotel} aide="Les noms et prix proposés dans vos réservations. La liste se remplit toute seule."
        droite={<Button size="small" component={Link} to="/hotels-vehicules" endIcon={<ArrowRight size={16} />}>Voir la liste</Button>} />

      {form.cotation_reglages && <CotationReglagesSection value={form.cotation_reglages} onChange={(r) => maj('cotation_reglages', r)} />}

      {form.tache_reglages && <TacheReglagesSection value={form.tache_reglages} onChange={(r) => maj('tache_reglages', r)} />}

      <AccesSupportSection />

      {/* Barre d'enregistrement : visible dès qu'un réglage a changé */}
      <div className={cx('sticky bottom-0 z-10 -mx-1 px-1 pt-2 transition-opacity', modifie ? 'opacity-100' : 'pointer-events-none opacity-0')} aria-hidden={!modifie}>
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#052468]/[0.12] bg-white px-4 py-3 shadow-[0_8px_24px_rgba(5,36,104,0.14)] dark:border-white/[0.12] dark:bg-[#111a2e]">
          <p className="flex items-center gap-2 text-sm font-medium text-gray-800 dark:text-gray-100"><Info size={18} className="text-[var(--ut-orange-texte)] dark:text-[#fdba74]" /> Modifications non enregistrées</p>
          <div className="flex gap-2">
            <Button variant="outlined" onClick={() => setForm(initial)} disabled={mEnregistrer.isPending} tabIndex={modifie ? 0 : -1} sx={{ minHeight: 40 }}>Annuler</Button>
            <Button type="submit" variant="contained" disabled={mEnregistrer.isPending || !couleurValide || !tauxValide || !contactValide} tabIndex={modifie ? 0 : -1} sx={{ minHeight: 40, px: 2.5 }}
              startIcon={mEnregistrer.isPending ? <CircularProgress size={16} color="inherit" /> : <Save size={18} />}>Enregistrer</Button>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={retirerLogo}
        title="Retirer le logo ?"
        message="Vos documents porteront le logo de Hironda, avec le nom de votre agence, jusqu'au prochain."
        confirmLabel="Retirer"
        onCancel={() => setRetirerLogo(false)}
        onConfirm={() => { setRetirerLogo(false); mSansLogo.mutate() }}
      />
    </form>
  )
}
