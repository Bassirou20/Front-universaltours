// src/features/voyages/VoyageursOnglet.tsx
// Toutes les personnes qui partent, une par une : noms qui manquent, passeports, prochain versement.
import { useState } from 'react'
import { Link } from 'react-router-dom'
import Chip from '@mui/material/Chip'
import { BookUser, CalendarDays, UserPlus, Users } from '../../ui/icons'
import { cx, money } from '../../lib/helpers'
import { Etat } from '../../ui/Liste'
import { carte, dateFr, pluriel, type DepartDetail } from './voyageShared'
import { PASSEPORTS, type EtatPasseport } from './prestationShared'

const A_REGLER: EtatPasseport[] = ['manquant', 'trop_court', 'a_verifier']
const jour = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00`).toLocaleDateString('fr-FR')

export function VoyageursOnglet({ d }: { d: DepartDetail }) {
  const [filtre, setFiltre] = useState(false)
  const requis = !!d.voyage?.passeport_requis
  const inscriptions = new Map(d.inscriptions.map((i) => [i.id, i]))
  const saisis = d.voyageurs.reduce((s, g) => s + g.voyageurs.length, 0)
  const attendus = d.voyageurs.reduce((s, g) => s + g.attendus, 0)
  const tous = d.voyageurs.flatMap((g) => g.voyageurs)
  const compte = (e: EtatPasseport) => tous.filter((v) => v.passeport === e).length
  const manquants = d.voyageurs.reduce((s, g) => s + g.manquants, 0)
  const aCompleter = manquants + (requis ? A_REGLER.reduce((s, e) => s + compte(e), 0) : 0)
  const enDefaut = (p: EtatPasseport | null) => p !== null && p !== 'valide'
  const groupes = filtre ? d.voyageurs.filter((g) => g.manquants > 0 || g.voyageurs.some((v) => enDefaut(v.passeport))) : d.voyageurs

  if (!d.voyageurs.length) return (
    <div className={cx(carte, 'px-5 py-10 text-center text-sm text-gray-500 dark:text-gray-400')}>
      <Users size={30} className="mx-auto mb-2 text-gray-400 dark:text-gray-500" />Les voyageurs apparaissent ici dès la première inscription.
    </div>
  )
  return (
    <div className="space-y-4">
      <div className={cx(carte, 'flex flex-wrap items-center gap-x-4 gap-y-2 p-4')}>
        <p className="mr-auto text-sm font-semibold text-gray-900 dark:text-gray-100">
          {manquants ? `${saisis} ${saisis > 1 ? 'noms saisis' : 'nom saisi'} sur ${pluriel(attendus, 'voyageur')}` : `${pluriel(attendus, 'voyageur')}, tous les noms sont saisis`}
        </p>
        {requis && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 text-[13px] text-gray-500 dark:text-gray-400"><BookUser size={15} />Passeports</span>
            {(['valide', ...A_REGLER] as EtatPasseport[]).map((e) => { const n = compte(e); return n > 0 && <Etat key={e} ton={PASSEPORTS[e].ton}>{n} {PASSEPORTS[e].label.toLowerCase()}{n > 1 && e !== 'a_verifier' ? 's' : ''}</Etat> })}
          </div>
        )}
        {aCompleter > 0 && <Chip label="À compléter" icon={<UserPlus size={16} />} aria-pressed={filtre} onClick={() => setFiltre(!filtre)} color={filtre ? 'primary' : 'default'} variant={filtre ? 'filled' : 'outlined'} sx={{ fontWeight: 600 }} />}
      </div>

      {filtre && groupes.length === 0 && <p className={cx(carte, 'p-6 text-center text-sm text-gray-500 dark:text-gray-400')}>Tout est complet.</p>}
      {groupes.map((g) => {
        const e = inscriptions.get(g.inscription_id)?.prochaine_echeance
        return (
          <section key={g.inscription_id} aria-label={g.client} className={cx(carte, 'overflow-hidden')}>
            <header className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-[#052468]/[0.08] bg-[#F3F6FB] px-4 py-2.5 dark:border-white/[0.08] dark:bg-[#151f35]">
              <div className="mr-auto min-w-0">
                <Link to={`/inscriptions/${g.inscription_id}`} className="block truncate text-[15px] font-bold text-[var(--ut-navy)] hover:underline dark:text-white">{g.client || g.reference}</Link>
                <span className="block text-[13px] text-gray-500 dark:text-gray-400">{[pluriel(g.attendus, 'personne'), g.statut === 'attente' && "liste d'attente"].filter(Boolean).join(', ')}</span>
              </div>
              {e && (
                <span className={cx('inline-flex items-center gap-1.5 text-[13px] tabular-nums', e.en_retard ? 'font-semibold text-[var(--ut-orange-texte)] dark:text-[#fdba74]' : 'text-gray-600 dark:text-gray-300')}>
                  <CalendarDays size={15} />{money(e.montant)} {e.en_retard ? 'en retard depuis le' : 'à verser le'} {dateFr(e.date, false)}
                </span>
              )}
            </header>
            <ul className="divide-y divide-[#052468]/[0.07] dark:divide-white/[0.07]">
              {g.voyageurs.map((v) => (
                <li key={v.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2.5">
                  <div className="min-w-0 flex-1 basis-48">
                    <span className="block truncate text-sm font-medium text-gray-900 dark:text-gray-100">{v.nom}</span>
                    <span className="block text-[13px] text-gray-500 dark:text-gray-400">
                      {[v.date_naissance && `né(e) le ${jour(v.date_naissance)}`, v.nationalite, v.remarques].filter(Boolean).join(', ') || 'Date de naissance à compléter'}
                    </span>
                  </div>
                  {v.passeport && (
                    <span className="inline-flex items-center gap-2 text-[13px] text-gray-500 dark:text-gray-400">
                      {v.passeport_expiration ? `jusqu'au ${jour(v.passeport_expiration)}` : v.passeport === 'a_verifier' ? "date d'expiration à saisir" : null}
                      <Etat ton={PASSEPORTS[v.passeport].ton}>{v.passeport === 'valide' ? 'Passeport valide' : v.passeport === 'manquant' ? 'Passeport manquant' : PASSEPORTS[v.passeport].label}</Etat>
                    </span>
                  )}
                </li>
              ))}
              {(g.manquants > 0 || g.voyageurs.some((v) => enDefaut(v.passeport))) && (
                <li>
                  <Link to={`/inscriptions/${g.inscription_id}?ouvrir=voyageurs`} className="flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-[#265EF2] hover:bg-[#052468]/[0.025] dark:text-[#8fb0ff] dark:hover:bg-white/[0.03]">
                    <UserPlus size={17} />{g.manquants > 0 ? `Compléter ${pluriel(g.manquants, 'nom')}` : 'Compléter les passeports'}
                  </Link>
                </li>
              )}
            </ul>
          </section>
        )
      })}
    </div>
  )
}
