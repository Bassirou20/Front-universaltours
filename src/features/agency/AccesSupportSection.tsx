// src/features/agency/AccesSupportSection.tsx
// Paramètres de l'agence : répondre à une demande d'accès du support Hironda, fermer un accès,
// voir les dernières demandes. À part du bandeau (accesSupport.tsx) pour garder l'enveloppe légère.
import { useEffect, useState } from 'react'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import { Check, Lock, ShieldCheck, X } from '../../ui/icons'
import { SectionFiche } from '../../ui/Fiche'
import { Champ } from '../../ui/Champs'
import { cx } from '../../lib/helpers'
import { dureeFr, momentFr, useAccesSupport, useActionsAcces, type EtatAcces } from './accesSupport'

const LIBELLES: Record<EtatAcces, { texte: string; ton: string }> = {
  en_attente: { texte: 'En attente de votre réponse', ton: 'bg-[#F97316]/10 text-[var(--ut-orange-texte)]' },
  accordee: { texte: 'Accès ouvert', ton: 'bg-[#265EF2]/10 text-[#1d4ed8] dark:text-[#93b4ff]' },
  refusee: { texte: 'Refusée', ton: 'bg-gray-100 text-gray-700 dark:bg-white/10 dark:text-gray-300' },
  terminee: { texte: 'Terminé', ton: 'bg-gray-100 text-gray-700 dark:bg-white/10 dark:text-gray-300' },
  annulee: { texte: 'Retirée par le support', ton: 'bg-gray-100 text-gray-700 dark:bg-white/10 dark:text-gray-300' },
  expiree: { texte: 'Expirée', ton: 'bg-gray-100 text-gray-700 dark:bg-white/10 dark:text-gray-300' },
}

/** Section des paramètres de l'agence (ancre #acces-support, lien de l'e-mail). */
export function AccesSupportSection() {
  const { voit, demandes, peutRepondre, enAttente, ouvert, query } = useAccesSupport()
  const { accorder, refuser, terminer } = useActionsAcces()
  const [refus, setRefus] = useState<string | null>(null)

  // Arrivée depuis l'e-mail ou la notification : la section vient sous les yeux
  useEffect(() => {
    if (query.isSuccess && window.location.hash === '#acces-support') {
      document.getElementById('acces-support')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }, [query.isSuccess])

  if (!voit) return null
  const passees = demandes.filter((a) => a !== enAttente && a !== ouvert).slice(0, 5)

  return (
    <div id="acces-support" className="scroll-mt-24">
      <SectionFiche titre="Accès du support Hironda" Icone={ShieldCheck}>
        <p className="text-sm text-gray-600 dark:text-gray-400">
          Personne de l'équipe Hironda ne peut ouvrir votre agence sans votre accord. Quand le support doit régler un problème chez vous, il vous le demande ici et par e-mail, pour une durée limitée. Ce qu'il fait pendant l'accès reste dans le journal d'activité.
        </p>

        {enAttente && (
          <div className="mt-4 rounded-xl border border-[#F97316]/40 bg-[#F97316]/[0.06] p-4">
            <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">
              {enAttente.demande_par ? `${enAttente.demande_par}, de l'équipe Hironda,` : "L'équipe Hironda"} demande l'accès pendant {dureeFr(enAttente.duree_heures)}
            </p>
            <p className="mt-1 text-sm text-gray-700 dark:text-gray-300"><span className="font-medium">Pourquoi :</span> {enAttente.motif}</p>
            <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">Demandé {momentFr(enAttente.demande_le)}</p>
            {peutRepondre ? (
              refus === null ? (
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button variant="contained" startIcon={accorder.isPending ? <CircularProgress size={16} color="inherit" /> : <Check size={18} />} disabled={accorder.isPending}
                    onClick={() => accorder.mutate(enAttente.id)} sx={{ minHeight: 40 }}>Autoriser {dureeFr(enAttente.duree_heures)}</Button>
                  <Button variant="outlined" startIcon={<X size={18} />} onClick={() => setRefus('')} sx={{ minHeight: 40 }}>Refuser</Button>
                </div>
              ) : (
                <div className="mt-3 space-y-2">
                  <Champ label="Un mot pour le support (facultatif)" lignes={2} maxLength={500} value={refus} onChange={setRefus} placeholder="Par exemple : appelez-moi d'abord au 77 …" />
                  <div className="flex flex-wrap gap-2">
                    <Button variant="contained" color="error" disabled={refuser.isPending} onClick={() => refuser.mutate({ id: enAttente.id, reponse: refus }, { onSuccess: () => setRefus(null) })} sx={{ minHeight: 40 }}>Refuser la demande</Button>
                    <Button variant="text" onClick={() => setRefus(null)} sx={{ minHeight: 40 }}>Retour</Button>
                  </div>
                </div>
              )
            ) : (
              <p className="mt-3 text-sm text-gray-600 dark:text-gray-400">Seul le propriétaire de l'agence peut répondre à cette demande.</p>
            )}
          </div>
        )}

        {ouvert && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#265EF2]/30 bg-[#265EF2]/[0.05] p-4">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">L'équipe Hironda a accès à votre agence jusqu'à {momentFr(ouvert.expire_le)}</p>
              <p className="mt-1 text-sm text-gray-700 dark:text-gray-300">{ouvert.motif}{ouvert.decide_par ? ` · Accordé par ${ouvert.decide_par}` : ''}</p>
            </div>
            <Button variant="outlined" color="error" startIcon={<Lock size={18} />} disabled={terminer.isPending} onClick={() => terminer.mutate(ouvert.id)} sx={{ minHeight: 40 }}>Fermer l'accès</Button>
          </div>
        )}

        {!enAttente && !ouvert && query.isSuccess && (
          <p className="mt-4 flex items-center gap-2 text-sm font-medium text-gray-800 dark:text-gray-200"><Lock size={16} className="text-[var(--ut-navy)] dark:text-[var(--ut-bleu)]" /> Votre agence est fermée au support.</p>
        )}

        {passees.length > 0 && (
          <div className="mt-4">
            <p className="label">Dernières demandes</p>
            <ul className="divide-y divide-[#052468]/[0.08] dark:divide-white/[0.08]">
              {passees.map((a) => (
                <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                  <span className="min-w-0 text-gray-700 dark:text-gray-300">{a.motif}<span className="text-gray-500 dark:text-gray-400"> · {momentFr(a.demande_le)}</span></span>
                  <span className={cx('rounded-full px-2.5 py-0.5 text-xs font-semibold', LIBELLES[a.etat].ton)}>{LIBELLES[a.etat].texte}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </SectionFiche>
    </div>
  )
}
