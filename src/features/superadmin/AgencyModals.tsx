// src/features/superadmin/AgencyModals.tsx
// Fenêtres d'action sur une agence : prolonger l'abonnement, modifier,
// afficher un mot de passe temporaire, mettre à la corbeille.
import { useEffect, useMemo, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'
import IconButton from '@mui/material/IconButton'
import {
  Building2, CalendarDays, CheckCircle2, Copy, CreditCard, Crown, Hash, KeyRound, Mail, MapPin, Phone, Save, ShieldCheck, StickyNote, Trash2,
} from '../../ui/icons'
import { Modal } from '../../ui/Modal'
import { api } from '../../lib/axios'
import { money } from '../../lib/helpers'
import { useToast } from '../../ui/Toasts'
import { CartesChoix, Champ, ChampListe, ChampMontant, GrilleChamps, GroupeChamps, Pastilles, PiedFenetre, PiedFormulaire } from '../../ui/Champs'
import { LigneInfo, LignesInfos } from '../../ui/Fiche'
import { PLANS, PLAN_PRICE, STATUS_LABEL, type Agency } from './saShared'
import { toastErreur } from '../../lib/erreurs'
import { erreurEmail, erreurTelephone } from '../../lib/saisie'

const DUREES = [1, 3, 6, 12]

function useInvalidate() {
  const qc = useQueryClient()
  return () => qc.invalidateQueries({ queryKey: ['super-admin'] })
}

// ─── Marquer payé / prolonger ────────────────────────────────────────────────

export function ExtendModal({ agency, onClose }: { agency: Agency | null; onClose: () => void }) {
  const toast = useToast()
  const invalidate = useInvalidate()
  const [plan, setPlan] = useState('standard')
  const [months, setMonths] = useState(1)
  const [amount, setAmount] = useState<number | null>(null)
  const [amountTouched, setAmountTouched] = useState(false)
  const [note, setNote] = useState('')

  useEffect(() => {
    if (!agency) return
    // Essai (ou ancienne formule Starter) → Basic, la première formule proposée.
    setPlan(agency.plan === 'trial' || agency.plan === 'starter' ? 'standard' : agency.plan)
    setMonths(1)
    setAmountTouched(false)
    setNote('')
  }, [agency])

  const prix = PLAN_PRICE[plan]
  useEffect(() => {
    if (!amountTouched) setAmount(prix != null ? prix * months : null)
  }, [prix, months, amountTouched])

  // Même règle que le serveur : on prolonge depuis l'échéance si elle est à venir, sinon depuis aujourd'hui
  const nouvelleEcheance = useMemo(() => {
    if (!agency) return null
    const now = new Date()
    const base = agency.next_billing_at && new Date(agency.next_billing_at) > now ? new Date(agency.next_billing_at) : now
    const d = new Date(base)
    d.setMonth(d.getMonth() + months)
    return d
  }, [agency, months])

  const m = useMutation({
    mutationFn: async () => (await api.post(`/super-admin/agencies/${agency!.id}/extend`, {
      plan, months, amount, note: note.trim() || null,
    })).data,
    onSuccess: (d) => { toast.push({ tone: 'success', title: d.message || 'Abonnement prolongé.' }); invalidate(); onClose() },
    onError: (e) => toast.push(toastErreur("Le paiement de l'agence n'a pas pu être enregistré", e)),
  })

  const echeanceActuelle = agency?.next_billing_at ? new Date(agency.next_billing_at) : null

  return (
    <Modal open={!!agency} onClose={onClose} title="Enregistrer un paiement d'abonnement" widthClass="max-w-md">
      {agency && (
        <form noValidate onSubmit={(e) => { e.preventDefault(); m.mutate() }}>
          <div className="space-y-5">
            <p className="text-sm text-gray-600 dark:text-gray-300">
              Paiement reçu hors ligne (virement, Wave, espèces) pour <strong className="text-gray-900 dark:text-gray-100">{agency.name}</strong>.
              L'agence est activée et son échéance prolongée.
            </p>

            <CartesChoix label="Formule" value={plan} onChange={setPlan}
              options={PLANS.filter((p) => p.value !== 'trial').map((p) => ({
                value: p.value, label: p.label, aide: PLAN_PRICE[p.value] != null ? `${money(PLAN_PRICE[p.value])} par mois` : 'Sur devis',
              }))} />

            <Pastilles label="Durée" value={String(months)} onChange={(v) => setMonths(Number(v))}
              options={DUREES.map((n) => ({ value: String(n), label: `${n} mois` }))} />

            <ChampMontant label="Montant reçu" value={amount} onChange={(n) => { setAmountTouched(true); setAmount(n) }}
              placeholder={prix == null ? 'Montant convenu' : '0'} zeroVide />

            <LignesInfos>
              <LigneInfo label="Échéance actuelle">{echeanceActuelle ? echeanceActuelle.toLocaleDateString('fr-FR') : 'Aucune'}</LigneInfo>
              <LigneInfo label="Nouvelle échéance" className="!text-[var(--ut-navy)] dark:!text-[var(--ut-bleu)]">{nouvelleEcheance?.toLocaleDateString('fr-FR')}</LigneInfo>
            </LignesInfos>

            <Champ label="Note" Icone={StickyNote} maxLength={500} placeholder="Ex. virement du 12/11, réf. 4521" value={note} onChange={setNote} aide="Facultatif." />
          </div>
          <PiedFormulaire onAnnuler={onClose} enCours={m.isPending} libelle="Enregistrer le paiement" IconeAction={CreditCard} />
        </form>
      )}
    </Modal>
  )
}

// ─── Modifier l'agence ───────────────────────────────────────────────────────

const toDate = (iso?: string | null) => (iso ? iso.slice(0, 10) : '')

export function EditAgencyModal({ agency, onClose }: { agency: Agency | null; onClose: () => void }) {
  const toast = useToast()
  const invalidate = useInvalidate()
  const [f, setF] = useState({
    name: '', email_contact: '', phone: '', address: '', plan: 'trial', status: 'trial',
    trial_ends_at: '', next_billing_at: '',
  })
  const [tente, setTente] = useState(false)

  useEffect(() => {
    if (!agency) return
    setF({
      name: agency.name ?? '', email_contact: agency.email_contact ?? '', phone: agency.phone ?? '',
      address: agency.address ?? '', plan: agency.plan, status: agency.status,
      trial_ends_at: toDate(agency.trial_ends_at), next_billing_at: toDate(agency.next_billing_at),
    })
    setTente(false)
  }, [agency])

  const set = (k: keyof typeof f) => (v: string) => setF((p) => ({ ...p, [k]: v }))
  const errEmail = erreurEmail(f.email_contact)
  const errTel = erreurTelephone(f.phone)

  const m = useMutation({
    mutationFn: async () => (await api.patch(`/super-admin/agencies/${agency!.id}`, {
      name: f.name.trim(),
      email_contact: f.email_contact.trim() || null,
      phone: f.phone.trim() || null,
      address: f.address.trim() || null,
      plan: f.plan,
      status: f.status,
      trial_ends_at: f.trial_ends_at || null,
      next_billing_at: f.next_billing_at || null,
    })).data,
    onSuccess: (d) => { toast.push({ tone: 'success', title: d.message || 'Agence mise à jour.' }); invalidate(); onClose() },
    onError: (e) => toast.push(toastErreur("L'agence n'a pas pu être modifiée", e)),
  })

  return (
    <Modal open={!!agency} onClose={onClose} title={agency ? `Modifier ${agency.name}` : 'Modifier'} widthClass="max-w-lg">
      {agency && (
        <form noValidate onSubmit={(e) => { e.preventDefault(); setTente(true); if (f.name.trim() && !errEmail && !errTel) m.mutate() }}>
          <div className="space-y-5">
            <GrilleChamps cols={3}>
              <Champ className="sm:col-span-2" label="Nom de l'agence" requis Icone={Building2} maxLength={255} value={f.name} onChange={set('name')}
                erreur={tente && !f.name.trim() && "Indiquez le nom de l'agence."} />
              <Champ label="Préfixe" Icone={Hash} disabled value={agency.ref_prefix ?? ''} onChange={() => undefined} aide="Ne se modifie pas." />
              <Champ label="Email de contact" type="email" Icone={Mail} value={f.email_contact} onChange={set('email_contact')} erreur={tente && errEmail} />
              <Champ label="Téléphone" type="tel" Icone={Phone} inputMode="tel" value={f.phone} onChange={set('phone')} erreur={tente && errTel} />
              <Champ label="Adresse" Icone={MapPin} value={f.address} onChange={set('address')} />
            </GrilleChamps>

            <GroupeChamps titre="Abonnement" aide="Pour un paiement reçu, préférez « Enregistrer un paiement » : il est tracé dans l'historique et prolonge l'échéance.">
              <GrilleChamps>
                <ChampListe label="Formule" Icone={Crown} value={f.plan} onChange={set('plan')} options={PLANS} />
                <ChampListe label="Statut" Icone={ShieldCheck} value={f.status} onChange={set('status')}
                  options={Object.entries(STATUS_LABEL).map(([value, label]) => ({ value, label }))} />
                <Champ label="Fin d'essai" type="date" Icone={CalendarDays} value={f.trial_ends_at} onChange={set('trial_ends_at')} />
                <Champ label="Prochaine échéance" type="date" Icone={CalendarDays} value={f.next_billing_at} onChange={set('next_billing_at')} />
              </GrilleChamps>
            </GroupeChamps>
          </div>
          <PiedFormulaire onAnnuler={onClose} enCours={m.isPending} IconeAction={Save} />
        </form>
      )}
    </Modal>
  )
}

// ─── Mot de passe temporaire (affiché une seule fois) ────────────────────────

export type Secret = { titre: string; nom?: string; email: string; password: string }

export function SecretModal({ secret, onClose }: { secret: Secret | null; onClose: () => void }) {
  const [copie, setCopie] = useState<'mdp' | 'tout' | null>(null)
  useEffect(() => { setCopie(null) }, [secret])

  const copier = async (quoi: 'mdp' | 'tout') => {
    if (!secret) return
    const texte = quoi === 'mdp'
      ? secret.password
      : `Bonjour${secret.nom ? ' ' + secret.nom : ''},\n\nVoici vos accès Hironda :\nEmail : ${secret.email}\nMot de passe temporaire : ${secret.password}\n\nVous devrez choisir un nouveau mot de passe à la première connexion.`
    try {
      await navigator.clipboard.writeText(texte)
      setCopie(quoi)
      setTimeout(() => setCopie(null), 2000)
    } catch { /* presse-papiers indisponible : le mot de passe reste affiché */ }
  }

  return (
    <Modal open={!!secret} onClose={onClose} title={secret?.titre ?? ''} widthClass="max-w-md" guardUnsaved={false}>
      {secret && (
        <div>
          <div className="space-y-4">
            <Alert severity="warning" sx={{ borderRadius: '10px' }}>
              Ce mot de passe ne sera plus affiché. Transmettez-le au propriétaire : il devra le changer à sa première connexion.
            </Alert>
            <LignesInfos>
              {secret.nom && <LigneInfo label="Propriétaire">{secret.nom}</LigneInfo>}
              <LigneInfo label="Email" className="break-all">{secret.email}</LigneInfo>
              <div className="flex items-center justify-between gap-3 px-4 py-1.5 text-sm">
                <dt className="inline-flex shrink-0 items-center gap-1.5 text-gray-500 dark:text-gray-400"><KeyRound size={16} /> Mot de passe</dt>
                <dd className="flex items-center gap-1">
                  <code className="select-all font-mono text-base font-bold text-[var(--ut-navy)] dark:text-[var(--ut-bleu)]">{secret.password}</code>
                  <IconButton onClick={() => copier('mdp')} aria-label="Copier le mot de passe" sx={{ mr: -1 }}>
                    {copie === 'mdp' ? <CheckCircle2 size={20} className="text-emerald-600" /> : <Copy size={20} />}
                  </IconButton>
                </dd>
              </div>
            </LignesInfos>
          </div>
          <PiedFenetre>
            <Button variant="outlined" onClick={() => copier('tout')} sx={{ minHeight: 40 }}
              startIcon={copie === 'tout' ? <CheckCircle2 size={18} /> : <Copy size={18} />}>
              {copie === 'tout' ? 'Message copié' : 'Copier le message d’accès'}
            </Button>
            <Button variant="contained" onClick={onClose} sx={{ minHeight: 40, px: 2.5 }}>J'ai transmis les accès</Button>
          </PiedFenetre>
        </div>
      )}
    </Modal>
  )
}

// ─── Mise à la corbeille (nom à retaper) ─────────────────────────────────────

export function DeleteAgencyModal({ agency, onClose }: { agency: Agency | null; onClose: () => void }) {
  const toast = useToast()
  const invalidate = useInvalidate()
  const [saisie, setSaisie] = useState('')
  useEffect(() => { setSaisie('') }, [agency])

  const m = useMutation({
    mutationFn: async () => (await api.delete(`/super-admin/agencies/${agency!.id}`)).data,
    onSuccess: (d) => { toast.push({ tone: 'success', title: d.message || 'Agence placée dans la corbeille.' }); invalidate(); onClose() },
    onError: (e) => toast.push(toastErreur("L'agence n'a pas pu être supprimée", e)),
  })
  const ok = !!agency && saisie.trim().toLowerCase() === agency.name.trim().toLowerCase()

  return (
    <Modal open={!!agency} onClose={onClose} title="Mettre l'agence à la corbeille ?" widthClass="max-w-md" guardUnsaved={false}>
      {agency && (
        <form noValidate onSubmit={(e) => { e.preventDefault(); if (ok) m.mutate() }}>
          <div className="space-y-4">
            <p className="text-sm text-gray-600 dark:text-gray-300">
              Les {agency.stats.users_count} utilisateur{agency.stats.users_count > 1 ? 's' : ''} de <strong className="text-gray-900 dark:text-gray-100">{agency.name}</strong> perdront
              l'accès. Ses données ({agency.stats.clients_count} clients, {agency.stats.reservations_count} réservations) sont conservées
              et l'agence peut être restaurée depuis la corbeille.
            </p>
            <Champ label={<>Pour confirmer, tapez le nom de l'agence : <strong className="text-gray-900 dark:text-gray-100">{agency.name}</strong></>}
              value={saisie} onChange={setSaisie} autoFocus autoComplete="off" />
          </div>
          <PiedFormulaire onAnnuler={onClose} enCours={m.isPending} libelle="Mettre à la corbeille" IconeAction={Trash2} danger desactive={!ok} />
        </form>
      )}
    </Modal>
  )
}
