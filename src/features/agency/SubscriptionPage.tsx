// src/features/agency/SubscriptionPage.tsx
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Check, Crown, Clock, AlertTriangle, ShieldCheck, MessageCircle, Mail, CreditCard, Loader2, Phone, Send, StickyNote } from '../../ui/icons'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useAgency } from '../../hooks/useAgency'
import { api } from '../../lib/axios'
import { useToast } from '../../ui/Toasts'
import { Modal } from '../../ui/Modal'
import { Champ, PiedFormulaire } from '../../ui/Champs'
import { AGENCY, agencyWhatsAppUrl } from '../../lib/agencyConfig'
import { FORMULES, nomFormule, prixFormule, type Formule } from '../../lib/formules'
import { toastErreur } from '../../lib/erreurs'
import { erreurTelephone } from '../../lib/saisie'

/**
 * Page Abonnement / Tarifs (côté agence cliente).
 *
 * Quatre formules : Basic, Pro et Premium se paient en ligne (POST /billing/checkout →
 * PayDunya en production, écran « Paiement de test » en local). La formule ne
 * change qu'une fois le paiement reçu. Entreprise se demande sur devis : la
 * demande arrive à la plateforme (POST /billing/devis-entreprise).
 */

export default function SubscriptionPage() {
  const { agency } = useAgency()
  const toast = useToast()
  const qc = useQueryClient()
  const navigate = useNavigate()
  const [devisOuvert, setDevisOuvert] = useState(false)

  // Retour de paiement : confirme le succès et rafraîchit l'état de l'agence.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    if (params.get('payment') === 'success') {
      toast.push({ tone: 'success', title: 'Paiement reçu : votre formule est active.' })
      qc.invalidateQueries({ queryKey: ['agency', 'me'] })
      // Nettoie l'URL pour éviter de re-déclencher au rechargement.
      window.history.replaceState({}, '', window.location.pathname)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const currentPlan = agency?.plan ?? 'trial'
  const isTrial = agency?.is_trial === true
  const trialExpired = agency?.is_trial_expired === true
  const daysLeft = agency?.days_left_in_trial ?? null
  const isActive = agency?.status === 'active'

  // Lance le paiement : PayDunya (adresse externe) ou écran de test (chemin du site).
  const checkout = useMutation({
    mutationFn: async (plan: string) =>
      (await api.post('/billing/checkout', { plan })).data as { checkout_url: string; test?: boolean },
    onSuccess: (d) => {
      if (!d?.checkout_url) {
        toast.push({ tone: 'error', title: "La page de paiement n'a pas pu s'ouvrir", description: "Le service de paiement n'a pas répondu. Rien n'a été payé. Réessayez dans quelques minutes." })
      } else if (d.checkout_url.startsWith('/')) {
        navigate(d.checkout_url)
      } else {
        window.location.href = d.checkout_url
      }
    },
    onError: (e: any) => {
      toast.push(toastErreur("Le paiement n'a pas pu être lancé, rien n'a été payé", e))
    },
  })
  const pendingPlan = checkout.isPending ? (checkout.variables as string) : null

  return (
    <div className="space-y-6">
      {/* ── En-tête ── */}
      <div>
        <h1 className="text-xl font-bold text-gray-900 dark:text-gray-100 flex items-center gap-2">
          <Crown size={20} style={{ color: 'var(--brand-primary)' }} />
          Abonnement
        </h1>
        <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
          Choisissez la formule adaptée à votre agence. Sans engagement, résiliable à tout moment.
        </p>
      </div>

      {/* ── Bandeau état courant ── (une fois l'agence chargée : sinon il annonçait un faux abonnement) */}
      {agency && <StatusBanner
        isTrial={isTrial}
        trialExpired={trialExpired}
        daysLeft={daysLeft}
        currentPlan={currentPlan}
      />}

      {/* ── Grille des formules ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {FORMULES.map((plan) => (
          <CarteFormule
            key={plan.cle}
            plan={plan}
            isCurrent={currentPlan === plan.cle}
            isActive={isActive}
            agencePayante={isActive && currentPlan !== 'trial'}
            utilisateurs={agency?.plan_limits?.current_users ?? 0}
            enCours={pendingPlan === plan.cle}
            bloque={checkout.isPending}
            onPayer={() => checkout.mutate(plan.cle)}
            onDevis={() => setDevisOuvert(true)}
          />
        ))}
      </div>

      <p className="text-xs text-gray-500 dark:text-gray-400">
        Prix en francs CFA (XOF) par mois, hors taxes. Votre formule change dès que le paiement est reçu,
        et votre échéance est prolongée d'un mois.
      </p>

      {/* ── Aide / contact ── */}
      <div className="rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/40 p-5 flex flex-col sm:flex-row sm:items-center gap-4">
        <div className="flex items-center gap-3 flex-1">
          <ShieldCheck size={22} style={{ color: 'var(--brand-primary)' }} className="shrink-0" />
          <div>
            <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">
              Une question avant de souscrire ?
            </p>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
              Notre équipe vous accompagne pour choisir la formule adaptée et migrer vos données.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <a
            href={agencyWhatsAppUrl("Bonjour, j'ai une question sur les formules Hironda.")}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 transition-colors"
          >
            <MessageCircle size={14} /> WhatsApp
          </a>
          <a
            href={`mailto:${AGENCY.email}`}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200 text-sm font-semibold hover:bg-white dark:hover:bg-gray-800 transition-colors"
          >
            <Mail size={14} /> Email
          </a>
        </div>
      </div>

      <DevisEntrepriseModal open={devisOuvert} onClose={() => setDevisOuvert(false)} agence={agency?.name ?? ''} formuleActuelle={nomFormule(currentPlan)} />
    </div>
  )
}

// ── Carte d'une formule ──────────────────────────────────────────────────────
function CarteFormule({ plan, isCurrent, isActive, agencePayante, utilisateurs, enCours, bloque, onPayer, onDevis }: {
  plan: Formule
  isCurrent: boolean
  isActive: boolean
  agencePayante: boolean
  /** Utilisateurs actifs de l'agence aujourd'hui */
  utilisateurs: number
  enCours: boolean
  bloque: boolean
  onPayer: () => void
  onDevis: () => void
}) {
  const baseCls = [
    'mt-5 inline-flex items-center justify-center gap-1.5 w-full px-3 py-2 rounded-lg text-sm font-semibold transition-colors',
    plan.miseEnAvant
      ? 'text-white hover:opacity-90'
      : 'border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800',
  ].join(' ')
  const brandStyle = plan.miseEnAvant ? { backgroundColor: 'var(--brand-primary)' } : undefined

  let action: React.ReactNode
  if (isCurrent && isActive) {
    // Formule actuelle d'une agence active → état figé
    action = (
      <span className="mt-5 inline-flex items-center justify-center gap-1.5 w-full px-3 py-2 rounded-lg text-sm font-semibold bg-gray-100 dark:bg-gray-800 text-gray-500">
        Formule actuelle
      </span>
    )
  } else if (plan.prix == null) {
    action = (
      <button type="button" onClick={onDevis} className={baseCls} style={brandStyle}>
        <MessageCircle size={14} /> Demander un devis
      </button>
    )
  } else {
    action = (
      <button type="button" onClick={onPayer} disabled={bloque} className={baseCls + ' disabled:opacity-60'} style={brandStyle}>
        {enCours ? <Loader2 size={14} className="animate-spin" /> : <CreditCard size={14} />}
        {isCurrent ? 'Renouveler' : agencePayante ? `Passer en ${plan.nom}` : 'Souscrire'}
      </button>
    )
  }

  return (
    <div
      className={[
        'relative flex flex-col rounded-xl border p-5 bg-white dark:bg-gray-900 transition-shadow',
        plan.miseEnAvant ? 'border-transparent ring-2 shadow-lg' : 'border-gray-200 dark:border-gray-700',
      ].join(' ')}
      style={plan.miseEnAvant ? { boxShadow: '0 10px 30px -12px var(--brand-primary)', '--tw-ring-color': 'var(--brand-primary)' } as React.CSSProperties : undefined}
    >
      {plan.miseEnAvant && (
        <span
          className="absolute -top-2.5 left-1/2 -translate-x-1/2 text-[12px] font-bold uppercase tracking-wide text-white px-2.5 py-0.5 rounded-full"
          style={{ backgroundColor: 'var(--brand-primary)' }}
        >
          Recommandé
        </span>
      )}
      {isCurrent && (
        <span className="absolute top-3 right-3 inline-flex items-center gap-1 text-[12px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
          <Check size={10} /> Actuel
        </span>
      )}

      <h3 className="text-base font-bold text-gray-900 dark:text-gray-100">{plan.nom}</h3>
      <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5 min-h-[2rem]">{plan.accroche}</p>

      <div className="mt-3 mb-4">
        <span className="text-2xl font-extrabold text-gray-900 dark:text-gray-100">{prixFormule(plan.prix)}</span>
        {plan.prix != null && <span className="text-xs text-gray-500 dark:text-gray-400 ml-1">XOF / mois</span>}
      </div>

      <ul className="space-y-2 flex-1">
        {plan.points.map((f) => (
          <li key={f} className="flex items-start gap-2 text-xs text-gray-700 dark:text-gray-300">
            <Check size={13} className="shrink-0 mt-0.5 text-emerald-600" />
            <span>{f}</span>
          </li>
        ))}
      </ul>

      {/* Les comptes déjà là restent, mais l'agence ne pourra plus en ajouter : autant le savoir avant de payer */}
      {plan.utilisateurs != null && utilisateurs > plan.utilisateurs && (
        <p className="mt-4 flex items-start gap-1.5 text-xs text-[var(--ut-orange-texte)]">
          <AlertTriangle size={13} className="mt-0.5 shrink-0" />
          <span>Vous avez {utilisateurs} utilisateurs actifs, cette formule en permet {plan.utilisateurs}.</span>
        </p>
      )}

      {action}
    </div>
  )
}

// ── Demande de devis Entreprise ──────────────────────────────────────────────
function DevisEntrepriseModal({ open, onClose, agence, formuleActuelle }: {
  open: boolean
  onClose: () => void
  agence: string
  formuleActuelle: string
}) {
  const toast = useToast()
  const [telephone, setTelephone] = useState('')
  const [message, setMessage] = useState('')
  const [essai, setEssai] = useState(false)
  const errTel = erreurTelephone(telephone)

  useEffect(() => {
    if (open) { setTelephone(''); setMessage(''); setEssai(false) }
  }, [open])

  const envoi = useMutation({
    mutationFn: async () =>
      (await api.post('/billing/devis-entreprise', { telephone: telephone.trim() || null, message: message.trim() || null })).data as { message: string },
    onSuccess: (d) => {
      toast.push({ tone: 'success', title: d?.message || 'Demande envoyée.' })
      onClose()
    },
    onError: (e: any) => {
      toast.push(toastErreur("Votre demande de devis n'est pas partie", e))
    },
  })

  return (
    <Modal open={open} onClose={onClose} title="Demander un devis Entreprise" widthClass="max-w-md">
      <form noValidate onSubmit={(e) => { e.preventDefault(); setEssai(true); if (!errTel && !envoi.isPending) envoi.mutate() }}>
        <div className="space-y-4">
          <p className="text-sm text-gray-600 dark:text-gray-300">
            Votre demande arrive directement à l'équipe Hironda, avec le nom de votre agence
            {agence ? <> (<strong className="text-gray-900 dark:text-gray-100">{agence}</strong>)</> : null} et votre formule actuelle ({formuleActuelle}).
          </p>
          <Champ label="Téléphone pour vous rappeler" Icone={Phone} type="tel" inputMode="tel" autoComplete="tel" maxLength={50}
            placeholder="+221 77 000 00 00" value={telephone} onChange={setTelephone} erreur={essai && errTel} aide="Facultatif." />
          <Champ label="Votre besoin" Icone={StickyNote} lignes={3} maxLength={1000}
            placeholder="Nombre d'agences ou d'utilisateurs, intégrations, formation…" value={message} onChange={setMessage} aide="Facultatif." />
          <p className="text-xs text-gray-500 dark:text-gray-400">
            Vous préférez écrire directement ?{' '}
            <a href={agencyWhatsAppUrl(`Bonjour, je gère l'agence "${agence}" sur Hironda et je souhaite un devis pour la formule Entreprise.`)}
              target="_blank" rel="noopener noreferrer" className="font-semibold text-[var(--ut-navy)] dark:text-[var(--ut-bleu)] underline underline-offset-2">
              WhatsApp
            </a>
          </p>
        </div>
        <PiedFormulaire onAnnuler={onClose} enCours={envoi.isPending} libelle="Envoyer la demande" IconeAction={Send} />
      </form>
    </Modal>
  )
}

// ── Bandeau d'état (essai / expiré / actif) ──────────────────────────────────
function StatusBanner({
  isTrial,
  trialExpired,
  daysLeft,
  currentPlan,
}: {
  isTrial: boolean
  trialExpired: boolean
  daysLeft: number | null
  currentPlan: string
}) {
  if (trialExpired) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 text-red-800 p-4 flex items-center gap-3">
        <AlertTriangle size={18} className="shrink-0" />
        <p className="text-sm">
          <strong>Votre essai gratuit est terminé.</strong> Votre compte est en lecture seule —
          choisissez une formule ci-dessous pour réactiver l'enregistrement de vos données.
        </p>
      </div>
    )
  }

  if (isTrial) {
    return (
      <div className="rounded-xl border border-blue-200 bg-blue-50 text-blue-800 p-4 flex items-center gap-3">
        <Clock size={18} className="shrink-0" />
        <p className="text-sm">
          <strong>
            {daysLeft === null
              ? "Vous êtes en période d'essai gratuit."
              : daysLeft <= 0
              ? "Votre essai se termine aujourd'hui."
              : daysLeft === 1
              ? 'Il vous reste 1 jour d\'essai gratuit.'
              : `Il vous reste ${daysLeft} jours d'essai gratuit.`}
          </strong>{' '}
          Choisissez une formule pour continuer sans interruption à la fin de l'essai.
        </p>
      </div>
    )
  }

  return (
    <div className="rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-800 p-4 flex items-center gap-3">
      <Check size={18} className="shrink-0" />
      <p className="text-sm">
        Votre agence est abonnée à la formule{' '}
        <strong>{nomFormule(currentPlan)}</strong>. Merci de votre confiance !
      </p>
    </div>
  )
}
