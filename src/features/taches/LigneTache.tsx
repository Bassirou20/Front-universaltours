// src/features/taches/LigneTache.tsx
// Une tâche : une case à cocher, ce qu'il faut faire, pour quand, pour qui. Le titre mène à
// la fiche concernée, « Écrire » ouvre le message déjà rédigé.
import { useState } from 'react'
import { Link } from 'react-router-dom'
import Button from '@mui/material/Button'
import Checkbox from '@mui/material/Checkbox'
import { cx } from '../../lib/helpers'
import { useAgency } from '../../hooks/useAgency'
import { ActionsMenu } from '../../ui/ActionsMenu'
import { ConfirmDialog } from '../../ui/ConfirmDialog'
import { nomMembre, Portrait } from '../../ui/Createur'
import { dateCourte, joursAvant } from '../../ui/Liste'
import { MessageCircle, Pencil, Trash2, Zap } from '../../ui/icons'
import WhatsAppSendModal from '../../ui/WhatsAppSendModal'
import { ListeFichiers } from './FichiersTache'
import { TacheForm } from './TacheForm'
import { heureFr, nomsDe, useActionsTache, type Tache } from './tacheShared'

function Echeance({ t }: { t: Tache }) {
  if (t.fait_le) return <span className="text-xs text-gray-500 dark:text-gray-400">Faite le {dateCourte(t.fait_le, false)}{t.fait_par ? ` par ${nomMembre(t.fait_par)}` : ''}</span>
  if (!t.echeance) return null
  const j = joursAvant(t.echeance)
  const a = t.heure ? ` à ${heureFr(t.heure)}` : ''
  const maintenant = new Date()
  // Aujourd'hui, l'heure passée compte comme un retard
  const passee = j === 0 && !!t.heure && t.heure < `${String(maintenant.getHours()).padStart(2, '0')}:${String(maintenant.getMinutes()).padStart(2, '0')}`
  const texte = j < -1 ? `En retard de ${-j} jours` : j === -1 ? 'En retard depuis hier' : passee ? `Aujourd'hui${a}, heure passée` : j === 0 ? `Aujourd'hui${a}` : j === 1 ? `Demain${a}` : `${dateCourte(t.echeance)}${a}`
  return <span className={cx('whitespace-nowrap text-xs', j < 0 || passee ? 'font-semibold text-red-700 dark:text-red-400' : j === 0 ? 'font-semibold text-[var(--ut-orange-texte)]' : 'text-gray-600 dark:text-gray-300')}>{texte}</span>
}

/** Au-delà, un nombre : la ligne doit tenir sur un téléphone. */
const PORTRAITS = 3

export function LigneTache({ t, sansSujet, compacte }: {
  t: Tache
  /** Déjà sur la fiche concernée : pas de lien vers elle */
  sansSujet?: boolean
  /** Tableau de bord : ni message ni menu */
  compacte?: boolean
}) {
  const { cocher, supprimer } = useActionsTache()
  const { agency } = useAgency()
  const [modale, setModale] = useState<'modifier' | 'supprimer' | 'ecrire' | null>(null)
  const coche = cocher.isPending ? !!cocher.variables?.faite : !!t.fait_le
  const client = t.client ? nomMembre(t.client) : ''
  const lien = sansSujet ? null : t.sujet?.url ?? (t.client ? `/clients?voir=${t.client.id}` : null)
  const relance = t.auto_type === 'relance_cotation' && !!t.cotation
  // Le nom du client est souvent déjà dans le titre : on ne l'écrit pas deux fois
  const details = [!sansSujet && t.sujet?.libelle, client && !t.titre.includes(client) && client].filter(Boolean).join(', ')
  // Guillemets collés à leur texte : jamais seuls sur une ligne
  const intitule = t.titre.replace(/« /g, '«\u00a0').replace(/ »/g, '\u00a0»')
  const titre = cx('block break-words text-sm font-medium', coche ? 'text-gray-500 line-through dark:text-gray-400' : 'text-gray-900 dark:text-gray-100')

  return (
    <li className={cx('flex items-start gap-1.5 px-2 py-2 sm:px-3', cocher.isPending && 'opacity-60')}>
      <Checkbox size="small" checked={coche} disabled={cocher.isPending} onChange={(e) => cocher.mutate({ t, faite: e.target.checked })} sx={{ mt: -0.5 }}
        slotProps={{ input: { 'aria-label': `${t.fait_le ? 'Remettre à faire' : 'Marquer comme faite'} : ${t.titre}` } }} />
      <div className="min-w-0 flex-1 pt-[3px]">
        {lien ? <Link to={lien} className={cx(titre, 'hover:underline')}>{intitule}</Link> : <span className={titre}>{intitule}</span>}
        {t.note && !compacte && <p className="mt-0.5 whitespace-pre-line break-words text-[13px] text-gray-600 dark:text-gray-400">{t.note}</p>}
        {!compacte && <ListeFichiers tacheId={t.id} fichiers={t.fichiers ?? []} />}
        <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
          <Echeance t={t} />
          {details && <span className="min-w-0 truncate text-xs text-gray-500 dark:text-gray-400">{details}</span>}
          {compacte && <ListeFichiers tacheId={t.id} fichiers={t.fichiers ?? []} compacte />}
          {t.auto_type && !compacte && <span title="Créée automatiquement. Réglage : Paramètres de l'agence" className="inline-flex items-center gap-0.5 text-xs text-gray-500 dark:text-gray-400"><Zap size={13} aria-hidden /> Automatique</span>}
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        {!compacte && !t.fait_le && t.client && (t.client.telephone || t.client.email) && (
          <Button size="small" variant="outlined" onClick={() => setModale('ecrire')} startIcon={<MessageCircle size={16} />} aria-label={`Écrire à ${client}`}
            sx={{ minHeight: 34, px: 1.25, minWidth: 0, '& .MuiButton-startIcon': { mr: { xs: 0, sm: 0.75 }, ml: 0 } }}>
            <span className="hidden sm:inline">Écrire</span>
          </Button>
        )}
        {t.assignes.length > 0 && (
          <span title={`Pour ${nomsDe(t.assignes)}`} className="inline-flex items-center">
            {t.assignes.slice(0, PORTRAITS).map((a, i) => (
              <span key={a.id} className={cx('inline-flex rounded-full bg-white ring-2 ring-white dark:bg-[#111a2e] dark:ring-[#111a2e]', i > 0 && '-ml-1.5')}><Portrait membre={a} taille={26} /></span>
            ))}
            {t.assignes.length > PORTRAITS && <span aria-hidden className="ml-1 text-xs font-semibold text-gray-600 dark:text-gray-300">+{t.assignes.length - PORTRAITS}</span>}
            <span className="sr-only">Pour {nomsDe(t.assignes)}</span>
          </span>
        )}
        {!compacte && (
          <ActionsMenu label={`Actions pour ${t.titre}`} items={[
            { label: 'Modifier', icon: <Pencil size={15} />, onClick: () => setModale('modifier') },
            { label: 'Supprimer', icon: <Trash2 size={15} />, tone: 'danger', onClick: () => setModale('supprimer') },
          ]} />
        )}
      </div>

      {modale === 'modifier' && <TacheForm tache={t} onClose={() => setModale(null)} />}
      <ConfirmDialog open={modale === 'supprimer'} itemName={t.titre} message="La tâche sera retirée de la liste de l'équipe."
        onCancel={() => setModale(null)} onConfirm={() => { setModale(null); supprimer.mutate(t) }} />
      {modale === 'ecrire' && t.client && (
        <WhatsAppSendModal open dossier={t.sujet && t.sujet.type !== 'depart' ? { type: t.sujet.type, id: t.sujet.id } : null} onClose={() => setModale(null)} defaultTemplate={relance ? 'relanceCotation' : 'custom'} allowedTemplates={relance ? ['relanceCotation', 'custom'] : ['custom']}
          context={{
            client: t.client,
            rappel: t.cotation ? { detail: t.cotation.titre, date: t.cotation.envoyee_le, expiration: t.cotation.expiration } : undefined,
            proposition: t.cotation ? { titre: t.cotation.titre, lien: t.cotation.lien } : undefined,
            agencyName: agency?.name, agencyPhone: agency?.phone ?? undefined,
          }}
          pieces={relance && t.sujet ? [{ type: 'cotation', id: t.sujet.id, label: `Proposition ${t.cotation?.reference ?? ''}`.trim() }] : []} />
      )}
    </li>
  )
}
