// src/features/agency/PaiementTestPage.tsx
// Écran « Paiement de test » (local uniquement, fournisseur factice).
// Remplace l'ancienne activation instantanée : rien ne change tant qu'on n'a
// pas choisi « paiement réussi ». En ligne, le paiement se fait chez PayDunya
// et cet écran n'existe pas (l'API répond 404).
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'
import { ArrowLeft, ArrowRight, CheckCircle2, CreditCard, Info, XCircle } from '../../ui/icons'
import { api } from '../../lib/axios'
import { cx } from '../../lib/helpers'
import { useToast } from '../../ui/Toasts'
import { Skeleton } from '../../ui/Skeleton'
import { prixFormule } from '../../lib/formules'

type PaiementTest = {
  reference: string
  plan: string
  formule: string
  amount: number
  currency: string
  cycle_months: number
  status: 'pending' | 'paid' | 'failed' | 'canceled'
  formule_actuelle: string
}

const STATUTS: Record<string, string> = { paid: 'payé', failed: 'non abouti', canceled: 'annulé' }

export default function PaiementTestPage() {
  const { reference = '' } = useParams()
  const navigate = useNavigate()
  const toast = useToast()
  const qc = useQueryClient()

  const q = useQuery({
    queryKey: ['billing', 'test', reference],
    queryFn: async () => (await api.get(`/billing/test/${reference}`)).data as PaiementTest,
    retry: false,
  })

  const erreur = (e: any, defaut: string) => e?.response?.data?.message || defaut

  const payer = useMutation({
    mutationFn: async () => (await api.post(`/billing/test/${reference}/payer`)).data,
    // On relit l'agence AVANT de revenir : la page Abonnement affiche tout de suite la nouvelle formule.
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['agency', 'me'] })
      navigate('/agency/abonnement?payment=success', { replace: true })
    },
    onError: (e) => toast.push({ tone: 'error', title: erreur(e, 'Le paiement de test a échoué.') }),
  })

  const annuler = useMutation({
    mutationFn: async () => (await api.post(`/billing/test/${reference}/annuler`)).data,
    onSuccess: () => {
      toast.push({ tone: 'info', title: "Paiement annulé : votre formule n'a pas changé." })
      navigate('/agency/abonnement', { replace: true })
    },
    onError: (e) => toast.push({ tone: 'error', title: erreur(e, "Impossible d'annuler ce paiement de test.") }),
  })

  const p = q.data
  const enCours = payer.isPending || annuler.isPending

  return (
    <div className="mx-auto max-w-lg space-y-5">
      <Link to="/agency/abonnement" className="inline-flex items-center gap-1 text-sm font-medium text-[var(--ut-navy)] hover:underline dark:text-[var(--ut-bleu)]">
        <ArrowLeft size={16} /> Abonnement
      </Link>

      <div>
        <h1 className="flex items-center gap-2 text-xl font-bold text-gray-900 dark:text-gray-100">
          <CreditCard size={20} className="text-[var(--ut-navy)] dark:text-[var(--ut-bleu)]" />
          Paiement de test
        </h1>
        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
          Aucun argent ne circule. Cet écran n'existe que sur votre ordinateur : en ligne, l'agence paie chez PayDunya
          (Wave, Orange Money ou carte).
        </p>
      </div>

      {q.isLoading ? (
        <Skeleton className="h-64 w-full rounded-2xl" />
      ) : q.isError || !p ? (
        <Alert severity="warning" icon={<Info size={20} />}>
          Ce paiement de test est introuvable. Il n'existe qu'en local, pour votre agence, avec le paiement factice.
        </Alert>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-black/[0.08] bg-white dark:border-white/[0.08] dark:bg-gray-900">
          <dl className="divide-y divide-black/[0.06] text-sm dark:divide-white/[0.06]">
            <Ligne label="Formule payée"><strong className="text-gray-900 dark:text-gray-100">{p.formule}</strong></Ligne>
            <Ligne label="Montant">
              <strong className="tabular-nums text-gray-900 dark:text-gray-100">{prixFormule(p.amount)} {p.currency}</strong>
              <span className="text-gray-500 dark:text-gray-400">, {p.cycle_months} mois</span>
            </Ligne>
            <Ligne label="Votre formule">
              <span className="inline-flex flex-wrap items-center gap-1.5">
                {p.formule_actuelle}
                {p.formule_actuelle !== p.formule && p.status === 'pending' && (
                  <><ArrowRight size={14} className="text-gray-400" /> <span className="font-medium text-gray-900 dark:text-gray-100">{p.formule}</span> après paiement</>
                )}
              </span>
            </Ligne>
            <Ligne label="Référence"><span className="break-all font-mono text-xs text-gray-600 dark:text-gray-300">{p.reference}</span></Ligne>
          </dl>

          <div className="border-t border-black/[0.06] bg-[#F6F8FB] p-4 dark:border-white/[0.06] dark:bg-white/[0.03]">
            {p.status === 'pending' ? (
              <div className="flex flex-col gap-2 sm:flex-row-reverse">
                <Button variant="contained" disableElevation fullWidth disabled={enCours} onClick={() => payer.mutate()}
                  startIcon={<CheckCircle2 size={18} />} sx={{ minHeight: 44 }}>
                  Simuler un paiement réussi
                </Button>
                <Button variant="outlined" color="inherit" fullWidth disabled={enCours} onClick={() => annuler.mutate()}
                  startIcon={<XCircle size={18} />} sx={{ minHeight: 44 }}>
                  Simuler un échec
                </Button>
              </div>
            ) : (
              <p className={cx('text-sm', p.status === 'paid' ? 'text-emerald-700 dark:text-emerald-300' : 'text-gray-600 dark:text-gray-300')}>
                Ce paiement de test est déjà terminé ({STATUTS[p.status] ?? p.status}).
              </p>
            )}
          </div>
        </div>
      )}

      <p className="text-xs text-gray-500 dark:text-gray-400">
        La plateforme est prévenue à chaque étape : paiement lancé, puis réussi ou non abouti.
      </p>
    </div>
  )
}

function Ligne({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[8.5rem_minmax(0,1fr)] gap-3 px-4 py-3">
      <dt className="text-gray-500 dark:text-gray-400">{label}</dt>
      <dd className="min-w-0 text-gray-700 dark:text-gray-200">{children}</dd>
    </div>
  )
}
