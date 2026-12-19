// src/features/cotations/SuiviProposition.tsx
// Ce que devient la proposition une fois chez le client : sa page en ligne (ouverte ou non),
// son accord, ses questions, et les autres versions du même devis.
import React from 'react'
import { Link } from 'react-router-dom'
import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'
import { cx, money } from '../../lib/helpers'
import { Copy, ExternalLink, Layers, MessageCircle, MessageSquare, Smartphone } from '../../ui/icons'
import { SectionFiche } from '../../ui/Fiche'
import { dateCourte, Etat } from '../../ui/Liste'
import { STATUT_LABELS, TONS_COTATION, type Cotation, type LienProposition, type ReponseClient, type VersionCotation } from './types'

const quand = (iso: string) => new Date(iso).toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }).replace(':', ' h ')

/** Chemin de la page du client : l'aperçu s'ouvre sur ce site, sans compter comme une ouverture. */
export const apercuProposition = (l: LienProposition) => `${new URL(l.url).pathname}?apercu=1`

/** Le lien et ce que le client en a fait. */
export function PageClient({ lien, statut, enCours, onCopier, onVoir }: {
  lien: LienProposition | null | undefined; statut: Cotation['statut']; enCours: boolean; onCopier: () => void; onVoir: () => void
}) {
  const etat = !lien || statut === 'brouillon' ? null
    : lien.ouvertures > 0 ? `Ouverte ${lien.ouvertures > 1 ? `${lien.ouvertures} fois, la dernière` : ''} le ${quand(lien.derniere_ouverture!)}.`.replace('Ouverte  le', 'Ouverte le')
      : 'Pas encore ouverte par le client.'
  return (
    <SectionFiche titre="Page du client" Icone={Smartphone}>
      <p className={cx('text-sm', etat && lien!.ouvertures > 0 ? 'font-medium text-emerald-700 dark:text-emerald-300' : 'text-gray-600 dark:text-gray-400')}>
        {etat ?? 'Il lit la proposition sur son téléphone, accepte le prix ou pose une question. Vous êtes prévenu.'}
      </p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Button variant="outlined" onClick={onCopier} disabled={enCours} startIcon={<Copy size={17} />} sx={{ minHeight: 40 }}>Copier le lien</Button>
        <Button variant="outlined" onClick={onVoir} disabled={enCours} startIcon={<ExternalLink size={17} />} sx={{ minHeight: 40 }}>Voir la page</Button>
      </div>
    </SectionFiche>
  )
}

/** « Fatou Sarr a accepté en ligne… » ; prévient si le prix a changé depuis son accord. */
export function AccordClient({ accord, prixActuel }: { accord: ReponseClient; prixActuel: number }) {
  const change = Math.abs(prixActuel - Number(accord.montant ?? 0)) > 0.5
  return (
    <Alert severity={change ? 'warning' : 'success'} sx={{ borderRadius: '12px' }}>
      <strong>{accord.nom} a accepté en ligne</strong> le {quand(accord.created_at)}{accord.formule_nom ? `, formule ${accord.formule_nom}` : ''}, pour {money(Number(accord.montant ?? 0))}.
      {change && <> Le prix est maintenant de {money(prixActuel)} : redemandez son accord, ou revenez au prix accepté.</>}
    </Alert>
  )
}

export function QuestionsClient({ questions, onRepondre }: { questions: ReponseClient[]; onRepondre?: () => void }) {
  return (
    <SectionFiche titre={questions.length > 1 ? 'Questions du client' : 'Question du client'} Icone={MessageSquare}
      actions={onRepondre && <Button size="small" onClick={onRepondre} startIcon={<MessageCircle size={16} />}>Répondre</Button>}>
      <ul className="space-y-3">
        {questions.map((q) => (
          <li key={q.id}>
            <p className="whitespace-pre-line text-sm text-gray-900 dark:text-gray-100">{q.message}</p>
            <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">{q.nom}, le {quand(q.created_at)}</p>
          </li>
        ))}
      </ul>
    </SectionFiche>
  )
}

export function AutresVersions({ versions }: { versions: VersionCotation[] }) {
  return (
    <SectionFiche titre="Autres versions" Icone={Layers} sansMarge>
      <ul className="divide-y divide-[#052468]/[0.07] dark:divide-white/[0.07]">
        {versions.map((v) => (
          <li key={v.id}>
            <Link to={`/cotations/${v.id}`} className="flex items-center justify-between gap-3 px-4 py-2.5 hover:bg-[#265EF2]/[0.04] dark:hover:bg-white/[0.03]">
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium text-gray-900 dark:text-gray-100">
                  {v.pax_payants + v.enfants} voyageur{v.pax_payants + v.enfants > 1 ? 's' : ''}{v.date_debut ? `, ${dateCourte(v.date_debut)}` : ', dates à fixer'}
                </span>
                <span className="block truncate text-xs text-gray-500 dark:text-gray-400">{v.reference}</span>
              </span>
              <span className="shrink-0 text-right">
                <span className="block text-sm font-semibold tabular-nums text-gray-900 dark:text-gray-100">{money(v.prix_total)}</span>
                <Etat ton={TONS_COTATION[v.statut]}>{STATUT_LABELS[v.statut]}</Etat>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </SectionFiche>
  )
}
