// src/features/users/UsersPage.tsx
// L'équipe de l'agence : qui a accès, avec quels droits, et les mots de passe provisoires.
import React, { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient, keepPreviousData } from '@tanstack/react-query'
import Button from '@mui/material/Button'
import Alert from '@mui/material/Alert'
import { UserCheck, Plus, Pencil, KeyRound, Ban, CheckCircle2, Loader2, Copy, User, Mail, MailCheck, Phone, ShieldCheck, Smartphone, Calculator } from '../../ui/icons'
import { CartesChoix, Champ, Depliant, ErreurFormulaire, GrilleChamps, PiedFormulaire } from '../../ui/Champs'
import { api } from '../../lib/axios'
import { normalizePaged } from '../../lib/helpers'
import { REGLE_MOT_DE_PASSE, motDePasseValide } from '../../lib/motDePasse'
import { useToast } from '../../ui/Toasts'
import { Modal } from '../../ui/Modal'
import { ConfirmDialog } from '../../ui/ConfirmDialog'
import { ActionsMenu } from '../../ui/ActionsMenu'
import { BarreListe, BoutonListe, CarteListe, EnteteListe, Etat, OngletsListe, PiedListe, VideListe, type Onglet, type TonEtat } from '../../ui/Liste'
import { Tableau, type Colonne } from '../../ui/Tableau'
import { LoadError } from '../../ui/LoadError'
import { useAuth } from '../../store/auth'
import { useUrlNumber, useUrlState } from '../../hooks/useUrlState'
import { errorMessage, fullName, downloadBlob } from '../visas/visaShared'
import { Recherche, useRecherche } from '../voyages/VoyagesPage'
import { jour } from '../factures/factureShared'
import { initiales } from '../clients/clientShared'
import { LogoExcel } from '../../ui/Logos'
import { toastErreur } from '../../lib/erreurs'
import { ERREUR_TELEPHONE, erreurEmail, numeroWhatsAppValide } from '../../lib/saisie'

const PER_PAGE = 20
type Membre = {
  id: number; prenom: string | null; nom: string | null; email: string; telephone: string | null
  role: 'owner' | 'admin' | 'agent' | 'comptable' | 'employee' | 'super_admin'; actif: boolean; must_change_password: boolean
  last_login_at: string | null; created_at: string | null; photo_url?: string | null; double_verification?: boolean
}
const ROLES: Record<string, [string, TonEtat]> = { owner: ['Propriétaire', 'orange'], admin: ['Responsable', 'marine'], agent: ['Agent', 'ciel'], comptable: ['Comptable', 'vert'], employee: ['Agent', 'ciel'] }
/** Les droits d'un membre : un point et un mot. */
function RoleMembre({ role }: { role: string }) {
  const [l, t] = ROLES[role] ?? [role, 'ciel' as TonEtat]
  return <Etat ton={t} className="text-xs md:text-[13px]">{l}</Etat>
}

function connexion(iso: string | null) {
  if (!iso) return 'Jamais connecté'
  const j = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000)
  return j <= 0 ? "Connecté aujourd'hui" : j === 1 ? 'Connecté hier' : j < 30 ? `Connecté il y a ${j} jours` : `Dernière connexion le ${jour(iso)}`
}

type Acces = { nom: string; motDePasse: string; email?: string; lienEnvoye?: boolean }

/** Accès d'un membre : le lien reçu par e-mail, et le mot de passe provisoire montré une seule fois. */
function Provisoire({ nom, motDePasse, email, lienEnvoye, onClose }: Acces & { onClose: () => void }) {
  const toast = useToast()
  const copier = () => navigator.clipboard?.writeText(motDePasse).then(() => toast.push({ title: 'Mot de passe copié', tone: 'success' }), () => undefined)
  return (
    <div className="space-y-4">
      {lienEnvoye ? (
        <Alert severity="success" icon={<MailCheck size={20} />} sx={{ borderRadius: '10px' }}>
          <strong>{nom}</strong> a reçu un e-mail{email ? <> à <strong>{email}</strong></> : null} avec un lien pour choisir son mot de passe. Le lien reste valable 3 jours.
        </Alert>
      ) : (
        <Alert severity="warning" sx={{ borderRadius: '10px' }}>L'e-mail n'a pas pu partir : transmettez ce mot de passe vous-même.</Alert>
      )}
      <p className="text-sm text-gray-700 dark:text-gray-300">
        {lienEnvoye ? 'Si l’e-mail n’arrive pas, transmettez-lui ce mot de passe provisoire.' : <>Transmettez ce mot de passe à <strong>{nom}</strong>.</>} Il devra le changer à sa première connexion. Il ne sera plus affiché.
      </p>
      <div className="flex items-center gap-2 rounded-xl border border-[#052468]/20 bg-[#F3F6FB] px-4 py-3 dark:border-white/[0.16] dark:bg-[#151f35]">
        <code className="flex-1 text-xl font-bold tracking-wider select-all text-[var(--ut-navy)] dark:text-white">{motDePasse}</code>
        <Button variant="outlined" onClick={copier} startIcon={<Copy size={16} />}>Copier</Button>
      </div>
      <div className="ut-pied-form"><Button variant="contained" autoFocus onClick={onClose} sx={{ minHeight: { xs: 44, sm: 40 }, px: 2.5 }}>C'est noté</Button></div>
    </div>
  )
}

function MembreForm({ m, onDone, onCancel }: { m: Membre | null; onDone: (provisoire?: Acces) => void; onCancel: () => void }) {
  const qc = useQueryClient()
  const toast = useToast()
  const { user } = useAuth()
  const proprio = m?.role === 'owner'
  const soi = !!m && m.id === user?.id
  const [prenom, setPrenom] = useState(m?.prenom ?? '')
  const [nom, setNom] = useState(m?.nom ?? '')
  const [email, setEmail] = useState(m?.email ?? '')
  const [telephone, setTelephone] = useState(m?.telephone ?? '')
  const [r, setR] = useState<'admin' | 'agent' | 'comptable'>(m?.role === 'admin' || m?.role === 'comptable' ? m.role : 'agent')
  const [choisir, setChoisir] = useState(false)
  const [motDePasse, setMotDePasse] = useState('')
  const [essai, setEssai] = useState(false)
  const [erreur, setErreur] = useState('')
  const e: Record<string, string> = {}
  if (!nom.trim()) e.nom = 'Le nom est requis.'
  const errEmail = erreurEmail(email, "Indiquez l'adresse e-mail : elle sert à se connecter.")
  if (errEmail) e.email = errEmail
  if (telephone.trim() && !numeroWhatsAppValide(telephone)) e.telephone = ERREUR_TELEPHONE
  if (choisir && !motDePasseValide(motDePasse)) e.mdp = REGLE_MOT_DE_PASSE

  const mut = useMutation({
    mutationFn: async () => {
      const corps: Record<string, unknown> = { prenom: prenom.trim() || null, nom: nom.trim(), email: email.trim(), telephone: telephone.trim() || null }
      if (!proprio && !soi) corps.role = r
      if (!m && choisir) corps.password = motDePasse
      return (m ? await api.put(`/users/${m.id}`, corps) : await api.post('/users', corps)).data
    },
    onSuccess: (d: any) => {
      qc.invalidateQueries({ queryKey: ['users'] })
      toast.push({ title: m ? 'Compte enregistré' : d?.invitation_envoyee ? `Compte créé : invitation envoyée à ${email.trim()}` : 'Compte créé', tone: 'success' })
      onDone(d?.temp_password ? { nom: [prenom, nom].filter(Boolean).join(' '), motDePasse: d.temp_password, email: email.trim(), lienEnvoye: !!d.invitation_envoyee } : undefined)
    },
    onError: (x: any) => setErreur(errorMessage(x, "Le compte n'a pas pu être enregistré.")),
  })

  return (
    <form noValidate onSubmit={(ev) => { ev.preventDefault(); setEssai(true); if (Object.keys(e).length || mut.isPending) return; setErreur(''); mut.mutate() }}>
      <div className="space-y-4">
        <GrilleChamps>
          <Champ label="Prénom" Icone={User} autoFocus maxLength={150} value={prenom} onChange={setPrenom} />
          <Champ label="Nom" requis Icone={User} maxLength={150} value={nom} onChange={setNom} erreur={essai && e.nom} />
          <Champ label="Email de connexion" requis Icone={Mail} type="email" maxLength={255} value={email} onChange={setEmail} erreur={essai && e.email} />
          <Champ label="Téléphone" Icone={Phone} type="tel" inputMode="tel" maxLength={30} value={telephone} onChange={setTelephone} erreur={essai && e.telephone} />
        </GrilleChamps>
        {proprio || soi ? (
          <p className="text-[13px] text-gray-500 dark:text-gray-400">{proprio ? 'Le propriétaire garde tous les droits.' : 'Votre propre rôle ne se change pas ici.'}</p>
        ) : (
          <CartesChoix label="Droits" cols={3} value={r} onChange={setR} options={[
            { value: 'agent', label: 'Agent', Icone: User, aide: 'Clients, réservations, encaissements.' },
            { value: 'comptable', label: 'Comptable', Icone: Calculator, aide: "Factures, paiements, avoirs, dépenses, prix d'achat, clôture des mois. Consulte le reste sans le modifier." },
            { value: 'admin', label: 'Responsable', Icone: ShieldCheck, aide: "En plus : équipe, réglages, suppressions, chiffres de l'agence." },
          ]} />
        )}
        {!m && (
          <div>
            <Depliant label="Choisir le mot de passe moi-même" ouvert={choisir} onBasculer={() => setChoisir(!choisir)}>
              <Champ label="Mot de passe" Icone={KeyRound} autoComplete="new-password" value={motDePasse} onChange={setMotDePasse}
                erreur={essai && e.mdp} aide={REGLE_MOT_DE_PASSE} />
            </Depliant>
            <p className="text-[13px] text-gray-500 dark:text-gray-400">
              {choisir ? 'Le membre reçoit aussi un e-mail d’invitation avec un lien pour se connecter.'
                : 'Le membre reçoit un e-mail d’invitation pour choisir lui-même son mot de passe. Un mot de passe provisoire vous sera aussi montré, au cas où.'}
            </p>
          </div>
        )}
        <ErreurFormulaire>{erreur}</ErreurFormulaire>
      </div>
      <PiedFormulaire onAnnuler={onCancel} enCours={mut.isPending} libelle={m ? 'Enregistrer' : 'Créer le compte'} />
    </form>
  )
}

type AConfirmer = { quoi: 'reset' | 'desactiver' | 'double'; m: Membre }
function textesConfirmation(c: AConfirmer | null): { title: string; message: string; confirmLabel: string } {
  const qui = c ? fullName(c.m) || c.m.email : ''
  if (c?.quoi === 'reset') return { title: 'Réinitialiser le mot de passe ?', confirmLabel: 'Réinitialiser',
    message: `${qui} est déconnecté partout et reçoit un e-mail pour choisir un nouveau mot de passe. Un mot de passe provisoire vous sera aussi montré.` }
  if (c?.quoi === 'double') return { title: 'Retirer la double vérification ?', confirmLabel: 'Retirer',
    message: `À faire si ${qui} a perdu son téléphone et ses codes de secours. Son mot de passe suffira pour se connecter, jusqu'à ce que la protection soit activée de nouveau.` }
  return { title: 'Désactiver ce compte ?', confirmLabel: 'Désactiver',
    message: `${qui} est déconnecté aussitôt et ne pourra plus se connecter. Son travail reste dans l'historique ; vous pourrez le réactiver.` }
}

export default function UsersPage() {
  const navigate = useNavigate()
  const qc = useQueryClient()
  const toast = useToast()
  const { user } = useAuth()
  const moiProprio = user?.role === 'owner' || user?.role === 'super_admin'
  const [page, setPage] = useUrlNumber('page', 1)
  const [parPage, setParPage] = useUrlNumber('par', PER_PAGE)
  const r = useRecherche(setPage)
  const [actif, setActif] = useUrlState('actif', '')
  const [form, setForm] = useState<{ m: Membre | null } | null>(null)
  const [provisoire, setProvisoire] = useState<Acces | null>(null)
  const [confirmer, setConfirmer] = useState<AConfirmer | null>(null)
  const [exporting, setExporting] = useState(false)

  const q = useQuery({
    queryKey: ['users', { page, parPage, search: r.search, actif }],
    queryFn: async () => (await api.get('/users', { params: { page, per_page: parPage, q: r.search || undefined, actif: actif || undefined } })).data,
    placeholderData: keepPreviousData,
  })
  const p = useMemo(() => normalizePaged(q.data), [q.data])
  const rows = (p.items ?? []) as Membre[]

  const fini = (titre: string) => { qc.invalidateQueries({ queryKey: ['users'] }); toast.push({ title: titre, tone: 'success' }) }
  const echec = (x: unknown, defaut: string) => toast.push(toastErreur(defaut, x))
  const mReset = useMutation({
    mutationFn: async (m: Membre) => (await api.post(`/users/${m.id}/reset-password`)).data,
    onSuccess: (d: any, m) => { fini(d?.lien_envoye ? `Mot de passe réinitialisé : lien envoyé à ${m.email}` : 'Mot de passe réinitialisé'); if (d?.temp_password) setProvisoire({ nom: fullName(m) || m.email, motDePasse: d.temp_password, email: m.email, lienEnvoye: !!d.lien_envoye }) },
    onError: (x) => echec(x, "Le mot de passe n'a pas pu être réinitialisé"),
  })
  const mActif = useMutation({
    mutationFn: ({ m, on }: { m: Membre; on: boolean }) => (on ? api.put(`/users/${m.id}`, { actif: 1 }) : api.delete(`/users/${m.id}`)),
    onSuccess: (_d, v) => fini(v.on ? 'Compte réactivé' : 'Compte désactivé : il ne peut plus se connecter'),
    onError: (x, v) => echec(x, v.on ? "Le compte n'a pas pu être réactivé" : "Le compte n'a pas pu être désactivé"),
  })

  const mDouble = useMutation({
    mutationFn: (m: Membre) => api.delete(`/users/${m.id}/double-verification`),
    onSuccess: () => fini('Double vérification retirée'),
    onError: (x) => echec(x, "La double vérification n'a pas pu être retirée"),
  })

  const exporter = async () => {
    setExporting(true)
    try { downloadBlob((await api.get('/users/export', { params: { q: r.search || undefined, actif: actif || undefined }, responseType: 'blob' })).data, 'equipe.csv') }
    catch (e) { toast.push(toastErreur("Le fichier Excel des utilisateurs n'a pas pu être préparé", e)) } finally { setExporting(false) }
  }

  const onglets: Onglet[] = ([['', 'Tous'], ['1', 'Actifs'], ['0', 'Désactivés']] as const)
    .map(([v, l]) => ({ cle: v || 'tous', label: l, actif: actif === v, onClick: () => { setActif(v); setPage(1) } }))
  const soi = (m: Membre) => m.id === user?.id
  const intouchable = (m: Membre) => m.role === 'owner' && !moiProprio
  const ouvrir = (m: Membre) => { if (soi(m)) navigate('/profile'); else if (!intouchable(m)) setForm({ m }) }

  const colonnes: Colonne<Membre>[] = [
    {
      cle: 'membre', titre: 'Membre', align: 'left', mobile: 'titre',
      rendu: (m) => (
        <span className="flex min-w-0 items-center gap-3">
          {m.photo_url
            ? <img src={m.photo_url} alt="" aria-hidden className="h-9 w-9 shrink-0 rounded-full object-cover" loading="lazy" />
            : <span aria-hidden className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#052468]/[0.07] text-xs font-bold text-[var(--ut-navy)] dark:bg-white/[0.08] dark:text-[var(--ut-bleu)]">{initiales(m)}</span>}
          <span className="min-w-0">
            <span className="block max-w-[max(20rem,22vw)] truncate font-semibold text-gray-900 dark:text-gray-100">{fullName(m) || m.email}{soi(m) && <span className="font-normal text-gray-500 dark:text-gray-400"> (vous)</span>}</span>
            <span className="block max-w-[max(20rem,22vw)] truncate text-xs text-gray-500 dark:text-gray-400">{m.email}</span>
          </span>
        </span>
      ),
    },
    {
      cle: 'droits', titre: 'Droits',
      rendu: (m) => (
        <span className="inline-flex flex-wrap items-center gap-1.5">
          <RoleMembre role={m.role} />
          {!m.actif && <Etat ton="gris">Désactivé</Etat>}
          {m.double_verification && <Etat ton="vert" className="text-xs md:text-[13px]">Double vérification</Etat>}
        </span>
      ),
    },
    {
      cle: 'connexion', titre: 'Connexion',
      rendu: (m) => m.must_change_password ? <span className="text-amber-700 dark:text-amber-300">Mot de passe provisoire</span>
        : <span className="text-gray-600 dark:text-gray-300">{soi(m) ? 'Connecté en ce moment' : connexion(m.last_login_at)}</span>,
    },
  ]
  const actionsLigne = (m: Membre) => {
    if (soi(m)) return <Button component={Link} to="/profile" size="small" sx={{ whiteSpace: 'nowrap' }}>Mon profil</Button>
    if (intouchable(m)) return null
    return (
      <ActionsMenu label={`Actions pour ${fullName(m) || m.email}`} items={[
        { label: 'Modifier', icon: <Pencil size={15} />, onClick: () => setForm({ m }) },
        ...(m.actif ? [{ label: 'Réinitialiser le mot de passe', icon: <KeyRound size={15} />, onClick: () => setConfirmer({ quoi: 'reset', m }) }] : []),
        ...(m.double_verification && (m.role !== 'owner' || user?.role === 'super_admin') ? [{ label: 'Retirer la double vérification', icon: <Smartphone size={15} />, onClick: () => setConfirmer({ quoi: 'double', m }) }] : []),
        ...(m.role !== 'owner' ? [m.actif
          ? { label: 'Désactiver', icon: <Ban size={15} />, tone: 'danger' as const, onClick: () => setConfirmer({ quoi: 'desactiver', m }) }
          : { label: 'Réactiver', icon: <CheckCircle2 size={15} />, onClick: () => mActif.mutate({ m, on: true }) }] : []),
      ]} />
    )
  }

  return (
    <div className="space-y-4">
      <EnteteListe Icone={UserCheck} titre="Utilisateurs" fil={[{ label: 'Tableau de bord', to: '/dashboard' }, { label: 'Utilisateurs' }]}
        resume="Les comptes de votre équipe et leurs droits" />

      {q.isError ? <LoadError what="les utilisateurs" erreur={q.error} onRetry={() => q.refetch()} /> : (
        <CarteListe titre="Liste des comptes" n={q.isLoading ? undefined : p.total ?? 0}
          actions={<>
            <BoutonListe Icone={exporting ? Loader2 : LogoExcel} onClick={exporter} disabled={exporting}>Exporter</BoutonListe>
            <BoutonListe principal Icone={Plus} onClick={() => setForm({ m: null })}>Ajouter un compte</BoutonListe>
          </>}>
          <OngletsListe label="État des comptes" onglets={onglets} />
          <BarreListe onActualiser={() => q.refetch()} actualisation={q.isFetching && !q.isLoading}
            recherche={<Recherche value={r.saisie} onChange={r.setSaisie} placeholder="Nom ou email" />} />
          {!q.isLoading && rows.length === 0 ? (
            <VideListe Icone={UserCheck} titre="Aucun compte ne correspond." texte="Essayez un autre nom ou email."
              actions={(r.search || actif) ? <BoutonListe onClick={() => { r.effacer(); setActif(''); setPage(1) }}>Effacer les filtres</BoutonListe> : undefined} />
          ) : (
            <Tableau label="Comptes de l'équipe" colonnes={colonnes} lignes={rows} cleLigne={(m) => m.id} chargement={q.isLoading} attente={q.isFetching && q.isPlaceholderData}
              onLigne={ouvrir} actions={actionsLigne} attenuee={(m) => !m.actif} nbSquelette={4} />
          )}
          <PiedListe page={p.page} lastPage={p.lastPage} total={p.total ?? 0} perPage={parPage} onPage={setPage} onParPage={(n) => { setParPage(n); setPage(1) }} />
        </CarteListe>
      )}

      <Modal open={!!form} onClose={() => setForm(null)} title={form?.m ? `Modifier ${fullName(form.m) || form.m.email}` : 'Ajouter un compte'} widthClass="max-w-2xl">
        {form && <MembreForm key={form.m?.id ?? 'nouveau'} m={form.m} onCancel={() => setForm(null)} onDone={(pv) => { setForm(null); if (pv) setProvisoire(pv) }} />}
      </Modal>
      <Modal open={!!provisoire} onClose={() => setProvisoire(null)} title="Accès du membre" widthClass="max-w-md">
        {provisoire && <Provisoire {...provisoire} onClose={() => setProvisoire(null)} />}
      </Modal>
      <ConfirmDialog
        open={!!confirmer}
        tone={confirmer?.quoi === 'reset' ? 'primary' : 'danger'}
        {...textesConfirmation(confirmer)}
        onCancel={() => setConfirmer(null)}
        onConfirm={() => { const c = confirmer; setConfirmer(null); if (!c) return; if (c.quoi === 'reset') mReset.mutate(c.m); else if (c.quoi === 'double') mDouble.mutate(c.m); else mActif.mutate({ m: c.m, on: false }) }}
      />
    </div>
  )
}
