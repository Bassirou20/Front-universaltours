// src/features/voyages/PrestationsOnglet.tsx
// Ce qu'il faut réserver pour ce départ, par fournisseur : où on en est, ce qui presse, les bons d'échange.
import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import LinearProgress from '@mui/material/LinearProgress'
import { Building2, ChevronDown, ClipboardList, Copy, FileText, Pencil, PencilLine, Plus, Receipt, Repeat, Trash2 } from '../../ui/icons'
import { api } from '../../lib/axios'
import { cx, money } from '../../lib/helpers'
import { ActionsMenu } from '../../ui/ActionsMenu'
import { ConfirmDialog } from '../../ui/ConfirmDialog'
import { Modal } from '../../ui/Modal'
import { SectionFiche } from '../../ui/Fiche'
import { Etat } from '../../ui/Liste'
import { useToast } from '../../ui/Toasts'
import { errorMessage } from '../visas/visaShared'
import { BonForm, PrestationForm, StatutForm } from './PrestationForm'
import { actives, CATEGORIES_PRESTATION, joursOption, parFournisseur, STATUTS, statutDe, type Prestation } from './prestationShared'
import { auj, dateFr, ouvrirPdf, pluriel, useRafraichir, type DepartDetail } from './voyageShared'

type Fenetre = { type: 'ajouter' } | { type: 'modifier' | 'bon' | 'supprimer'; p: Prestation } | { type: 'statut'; ps: Prestation[]; titre: string } | null

/** « du 12 au 15 janv., 14:30, Saly » */
function quandOu(p: Prestation) {
  const dates = p.date_debut && p.date_fin && p.date_fin !== p.date_debut ? `du ${dateFr(p.date_debut, false)} au ${dateFr(p.date_fin, false)}`
    : p.date_debut ? dateFr(p.date_debut, false) : null
  return [p.detail, dates, p.heure, p.lieu].filter(Boolean).join(', ')
}

function Ligne({ p, modifiable, onFenetre }: { p: Prestation; modifiable: boolean; onFenetre: (f: Fenetre) => void }) {
  const toast = useToast()
  const Icone = CATEGORIES_PRESTATION[p.categorie] ?? ClipboardList
  const s = statutDe(p.statut)
  const j = joursOption(p, auj())
  const presse = j !== null && j <= 3
  const bon = () => (p.bon_numero
    ? ouvrirPdf(`/prestations/${p.id}/bon`).catch(() => toast.push({ title: "Le bon d'échange n'a pas pu être ouvert.", tone: 'error' }))
    : onFenetre({ type: 'bon', p }))
  return (
    <li className="flex items-start gap-3 px-4 py-3">
      <span aria-hidden title={p.categorie} className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#052468]/[0.06] text-[var(--ut-navy)] dark:bg-white/[0.08] dark:text-[var(--ut-bleu)]"><Icone size={18} /></span>
      <div className="grid min-w-0 flex-1 grid-cols-1 gap-x-4 gap-y-1.5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
        <div className="min-w-0">
          <span className="block break-words text-sm font-medium text-gray-900 dark:text-gray-100"><span className="sr-only">{p.categorie} : </span>{p.libelle}</span>
          <span className="block text-[13px] text-gray-500 dark:text-gray-400">
            {[quandOu(p), p.inscription && `pour ${p.inscription.client ?? p.inscription.reference}`, p.numero_confirmation && `confirmation ${p.numero_confirmation}`].filter(Boolean).join(', ') || 'Dates à compléter'}
          </span>
          {j !== null && (
            <span className={cx('block text-[13px]', presse ? 'font-semibold text-[var(--ut-orange-texte)] dark:text-[#fdba74]' : 'text-gray-500 dark:text-gray-400')}>
              {j < 0 ? `Option terminée le ${dateFr(p.option_jusqu_au, false)} : à confirmer ou à refaire` : `Option jusqu'au ${dateFr(p.option_jusqu_au, false)}`}
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2 sm:justify-end">
          {p.cout !== null && <span className="text-sm font-semibold tabular-nums text-gray-900 dark:text-gray-100" title={p.cout_paye ? "Prix d'achat, payé" : "Prix d'achat, à payer"}><span className="sr-only">Prix d'achat : </span>{money(p.cout)}</span>}
          {p.statut === 'reservee' && <Button size="small" variant="outlined" onClick={bon} startIcon={<FileText size={16} />} aria-label={`Bon d'échange, ${p.libelle}`}>Bon</Button>}
          {modifiable
            ? <button type="button" onClick={() => onFenetre({ type: 'statut', ps: [p], titre: p.libelle })} aria-label={`${s.label}, changer le statut de ${p.libelle}`} title="Changer le statut"
                className="rounded-[7px] hover:opacity-80 [&_.MuiChip-root]:cursor-pointer"><Etat ton={s.ton}><span className="inline-flex items-center gap-0.5">{s.label}<ChevronDown size={16} className="-mr-1" /></span></Etat></button>
            : <Etat ton={s.ton}>{s.label}</Etat>}
        </div>
      </div>
      <ActionsMenu label={`Actions, ${p.libelle}`} items={[
        ...(modifiable ? [{ label: 'Modifier', icon: <Pencil size={15} />, onClick: () => onFenetre({ type: 'modifier', p }) }] : []),
        ...(p.bon_numero && p.statut === 'reservee' ? [{ label: 'Nom sur le bon', icon: <PencilLine size={15} />, onClick: () => onFenetre({ type: 'bon', p }) }] : []),
        { label: 'Retirer', icon: <Trash2 size={15} />, tone: 'danger' as const, onClick: () => onFenetre({ type: 'supprimer', p }) },
      ]} />
    </li>
  )
}

export function PrestationsOnglet({ d }: { d: DepartDetail }) {
  const toast = useToast()
  const rafraichir = useRafraichir()
  const [fenetre, setFenetre] = useState<Fenetre>(null)
  const fermer = () => setFenetre(null)
  const modifiable = d.statut !== 'annule'
  const liste = actives(d.prestations)
  const ok = liste.filter((p) => p.statut === 'reservee').length
  const pct = liste.length ? Math.round((ok / liste.length) * 100) : 0
  const { couts, precedent } = d.reprise

  const reprendre = useMutation({
    mutationFn: async (source: 'couts' | 'precedent') => (await api.post(`/departs/${d.id}/prestations/reprendre`, { source })).data as { ajoutees: number },
    onSuccess: (r) => { rafraichir(); toast.push({ title: r.ajoutees ? `${pluriel(r.ajoutees, 'prestation')} à réserver` : 'Rien à reprendre', tone: 'success' }) },
    onError: (e) => toast.push({ title: errorMessage(e, 'La reprise a échoué.'), tone: 'error' }),
  })
  const supprimer = useMutation({
    mutationFn: async (p: Prestation) => api.delete(`/prestations/${p.id}`),
    onSuccess: () => { rafraichir(); toast.push({ title: 'Prestation retirée', tone: 'success' }) },
    onError: (e) => toast.push({ title: errorMessage(e, "La prestation n'a pas pu être retirée."), tone: 'error' }),
  })
  const charge = reprendre.isPending ? <CircularProgress size={16} color="inherit" /> : undefined
  const boutonCouts = (
    <Button variant="outlined" disabled={reprendre.isPending} onClick={() => reprendre.mutate('couts')} startIcon={charge ?? <Receipt size={18} />} sx={{ minHeight: 40 }}>
      Reprendre {pluriel(couts, 'coût')} déjà saisi{couts > 1 ? 's' : ''}
    </Button>
  )

  return (
    <div className="space-y-4">
      {liste.length === 0 ? (
        <div className="rounded-xl border border-[#052468]/[0.1] bg-white px-5 py-10 text-center dark:border-white/[0.1] dark:bg-transparent">
          <ClipboardList size={30} className="mx-auto mb-2 text-gray-400 dark:text-gray-500" />
          <p className="font-semibold text-gray-900 dark:text-gray-100">Rien à réserver pour le moment</p>
          <p className="mx-auto mt-1 max-w-md text-sm text-gray-500 dark:text-gray-400">Listez l'hôtel, le transport, le guide : vous verrez ce qui est réservé, ce qui presse, et chaque voyageur aura son carnet de voyage.</p>
          {modifiable && (
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              {precedent && (
                <Button variant="contained" disabled={reprendre.isPending} onClick={() => reprendre.mutate('precedent')} startIcon={charge ?? <Copy size={18} />} sx={{ minHeight: 40 }}>
                  Reprendre {precedent.nombre > 1 ? `les ${precedent.nombre} prestations` : 'la prestation'} du {dateFr(precedent.date_depart)}
                </Button>
              )}
              {couts > 0 && boutonCouts}
              <Button variant={precedent ? 'outlined' : 'contained'} onClick={() => setFenetre({ type: 'ajouter' })} startIcon={<Plus size={18} />} sx={{ minHeight: 40 }}>Ajouter une prestation</Button>
            </div>
          )}
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3 rounded-xl border border-[#052468]/[0.1] bg-white p-4 dark:border-white/[0.1] dark:bg-transparent">
            <div className="min-w-[220px] flex-1">
              <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">{ok === liste.length ? (liste.length > 1 ? `Les ${liste.length} prestations sont réservées` : 'La prestation est réservée') : `${pluriel(ok, 'réservée')} sur ${pluriel(liste.length, 'prestation')}`}</p>
              <LinearProgress variant="determinate" value={pct} color={ok === liste.length ? 'success' : 'primary'} aria-label={`Réservé à ${pct} %`} sx={{ mt: 1, height: 6, borderRadius: 3 }} />
            </div>
            <div className="flex flex-wrap gap-1.5">
              {STATUTS.map((s) => { const n = liste.filter((p) => p.statut === s.value).length; return n > 0 && s.value !== 'reservee' ? <Etat key={s.value} ton={s.ton}>{n} {s.pluriel}</Etat> : null })}
            </div>
            {modifiable && <Button variant="contained" onClick={() => setFenetre({ type: 'ajouter' })} startIcon={<Plus size={18} />} sx={{ minHeight: 40 }}>Ajouter</Button>}
          </div>
          {couts > 0 && modifiable && (
            <Alert severity="info" sx={{ borderRadius: '10px', alignItems: 'center' }} action={boutonCouts}>
              {pluriel(couts, 'coût')} de ce départ {couts > 1 ? 'ne sont pas encore' : "n'est pas encore"} dans les prestations.
            </Alert>
          )}
          {parFournisseur(liste).map((g) => {
            const reste = g.prestations.filter((p) => p.statut !== 'reservee')
            return (
              <SectionFiche key={g.cle} titre={g.nom ?? 'Sans fournisseur'} Icone={Building2} sansMarge
                actions={modifiable && g.prestations.length > 1 && (
                  <Button size="small" startIcon={<Repeat size={16} />} onClick={() => setFenetre({ type: 'statut', ps: g.prestations, titre: g.nom ?? 'Sans fournisseur' })}>
                    Tout passer en…
                  </Button>
                )}>
                {g.prestations.length > 1 && <p className="border-b border-[#052468]/[0.07] px-4 py-2 text-[13px] text-gray-500 dark:border-white/[0.07] dark:text-gray-400">{reste.length ? `${pluriel(g.prestations.length - reste.length, 'réservée')} sur ${g.prestations.length}` : 'Tout est réservé'}</p>}
                <ul className="divide-y divide-[#052468]/[0.07] dark:divide-white/[0.07]">{g.prestations.map((p) => <Ligne key={p.id} p={p} modifiable={modifiable} onFenetre={setFenetre} />)}</ul>
              </SectionFiche>
            )
          })}
        </>
      )}

      <Modal open={fenetre?.type === 'ajouter' || fenetre?.type === 'modifier'} onClose={fermer} title={fenetre?.type === 'modifier' ? 'Modifier la prestation' : 'Ajouter une prestation'} widthClass="max-w-2xl">
        {(fenetre?.type === 'ajouter' || fenetre?.type === 'modifier') && <PrestationForm d={d} prestation={fenetre.type === 'modifier' ? fenetre.p : undefined} onCancel={fermer} onDone={fermer} />}
      </Modal>
      <Modal open={fenetre?.type === 'statut'} onClose={fermer} title={fenetre?.type === 'statut' ? fenetre.titre : ''} widthClass="max-w-lg">
        {fenetre?.type === 'statut' && <StatutForm departId={d.id} prestations={fenetre.ps} onCancel={fermer} onDone={fermer} />}
      </Modal>
      <Modal open={fenetre?.type === 'bon'} onClose={fermer} title={fenetre?.type === 'bon' && fenetre.p.bon_numero ? `Bon d'échange ${fenetre.p.bon_numero}` : "Bon d'échange"} widthClass="max-w-md">
        {fenetre?.type === 'bon' && <BonForm p={fenetre.p} onCancel={fermer} onDone={fermer} />}
      </Modal>
      <ConfirmDialog open={fenetre?.type === 'supprimer'} title="Retirer cette prestation ?"
        message={fenetre?.type === 'supprimer' && fenetre.p.cout_paye ? "Son prix d'achat est déjà payé : il reste dans les coûts du départ." : fenetre?.type === 'supprimer' && fenetre.p.cout !== null ? "Son prix d'achat, pas encore payé, sort aussi des coûts du départ." : 'Elle disparaît du suivi et du carnet de voyage.'}
        onCancel={fermer} onConfirm={() => { if (fenetre?.type === 'supprimer') supprimer.mutate(fenetre.p); fermer() }} />
    </div>
  )
}
