// src/features/voyages/VoyageDetailsPage.tsx — un programme : départs, tarifs, contenu
import { useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Link, useNavigate, useParams } from 'react-router-dom'
import Button from '@mui/material/Button'
import {
  Calculator, CalendarDays, CalendarRange, CheckCircle2, ChevronDown, ChevronLeft, ClipboardList, Copy, Eye, EyeOff, FileText, Info, Megaphone, Pencil, Plus, Route, Tag, Trash2,
} from '../../ui/icons'
import { api } from '../../lib/axios'
import { cx, money } from '../../lib/helpers'
import { ActionsMenu } from '../../ui/ActionsMenu'
import { ConfirmDialog } from '../../ui/ConfirmDialog'
import { LoadError } from '../../ui/LoadError'
import { Modal } from '../../ui/Modal'
import { useToast } from '../../ui/Toasts'
import { EnteteFiche, menuFiche, SectionFiche } from '../../ui/Fiche'
import { Etat } from '../../ui/Liste'
import { carte, Categorie, dateFr, delai, DepartBadge, Places, useRafraichir, useRetour, vk, type Depart, type Voyage } from './voyageShared'
import { VoyageForm } from './VoyageForm'
import { DepartForm } from './DepartForm'
import { InscriptionModal } from './InscriptionModal'
import { AnnonceModal } from './AnnonceModal'
import { AffichesSection } from './affiches'
import { nomMembre } from '../../ui/Createur'
import { toastErreur } from '../../lib/erreurs'
import { useLectureSeule } from '../../ui/LectureSeule'
import { VignetteProgramme } from '../cotations/PhotosJour'

const CONTENUS = [
  { titre: 'Ce qui est inclus', cle: 'inclus', Icone: CheckCircle2 },
  { titre: 'Présentation', cle: 'description', Icone: FileText },
  { titre: 'Informations pratiques', cle: 'infos_pratiques', Icone: Info },
  { titre: 'Conditions', cle: 'conditions', Icone: ClipboardList },
] as const

export default function VoyageDetailsPage() {
  const lecture = useLectureSeule()
  const { id } = useParams()
  const navigate = useNavigate()
  const toast = useToast()
  const rafraichir = useRafraichir()
  const retour = useRetour('/voyages')
  const [modale, setModale] = useState<'editer' | 'depart' | 'inscrire' | 'dupliquer' | 'annonce' | null>(null)
  const [supprimer, setSupprimer] = useState(false)
  const [passes, setPasses] = useState(false)

  const q = useQuery({ queryKey: vk.voyage(id!), queryFn: async () => (await api.get(`/voyages/${id}`)).data as Voyage, retry: (n, e: any) => e?.response?.status !== 404 && n < 2 })
  const v = q.data
  const m = useMutation({
    mutationFn: async (a: 'supprimer' | 'actif') => (a === 'supprimer' ? api.delete(`/voyages/${id}`) : api.put(`/voyages/${id}`, { actif: !v!.actif })),
    onSuccess: (_, a) => { rafraichir(); toast.push({ title: a === 'supprimer' ? 'Voyage supprimé' : v!.actif ? 'Voyage retiré de la vente' : 'Voyage remis en vente', tone: 'success' }); if (a === 'supprimer') navigate('/voyages') },
    onError: (e) => toast.push(toastErreur("Le voyage n'a pas pu être modifié", e)),
  })

  if (q.isError) return (q.error as any)?.response?.status === 404
    ? <div className={cx(carte, 'p-10 text-center text-sm text-gray-600 dark:text-gray-300')}>Ce voyage n'existe plus. <button className="font-semibold underline" onClick={() => navigate('/voyages')}>Retour aux voyages</button></div>
    : <LoadError what="ce voyage" erreur={q.error} onRetry={() => q.refetch()} />
  if (!v) return <div className="space-y-3">{[0, 1, 2].map((i) => <div key={i} className="h-24 rounded-xl bg-black/[0.05] dark:bg-white/[0.06] animate-pulse" />)}</div>

  const aVenir = (v.departs ?? []).filter((d) => !d.passe && d.statut !== 'annule')
  const autres = (v.departs ?? []).filter((d) => d.passe || d.statut === 'annule').reverse()
  const tarifs = v.tarifs.filter((t) => t.actif)
  const ligne = (d: Depart) => (
    <li key={d.id}>
      <Link to={`/departs/${d.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-1.5 px-4 py-3 hover:bg-[#052468]/[0.025] dark:hover:bg-white/[0.03]">
        <span className="min-w-[150px] flex-1 text-sm font-medium text-gray-900 dark:text-gray-100">
          {dateFr(d.date_depart)}
          <span className="block text-[13px] font-normal text-gray-500 dark:text-gray-400">{delai(d.date_depart)}{d.date_retour && `, retour le ${dateFr(d.date_retour, false)}`}</span>
        </span>
        <Places d={d} />
        <DepartBadge d={d} />
      </Link>
    </li>
  )

  return (
    <div className="space-y-4">
      <div className="space-y-3">
        <button type="button" onClick={retour} className="group inline-flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-100">
          <ChevronLeft size={18} className="transition-transform group-hover:-translate-x-0.5" /> Voyages
        </button>
        <EnteteFiche niveau={1} Icone={Route}
          titre={(
            <span className="inline-flex flex-wrap items-center gap-2">
              <span className="break-words">{v.nom}</span>
              <Categorie nom={v.categorie} />
              {!v.actif && !v.sur_mesure && <Etat ton="gris">Retiré de la vente</Etat>}
            </span>
          )}
          sousTitre={[v.duree, v.destination, v.createur ? `créé par ${nomMembre(v.createur)}` : ''].filter(Boolean).join(', ') || undefined}
          actions={(
            <>
              {v.actif && <Button variant="outlined" onClick={() => setModale('annonce')} startIcon={<Megaphone size={18} />} sx={{ minHeight: 40 }}>Annonce</Button>}
              {!lecture && <Button variant="outlined" onClick={() => setModale('editer')} startIcon={<Pencil size={18} />} sx={{ minHeight: 40 }}>Modifier</Button>}
              {v.actif && !lecture && <Button variant="contained" color="primary" onClick={() => setModale('inscrire')} startIcon={<Plus size={18} />} sx={{ minHeight: 40 }}>Inscrire</Button>}
              {!lecture && <ActionsMenu buttonClassName={menuFiche} items={[
                ...(v.sur_mesure ? [] : [{ label: v.actif ? 'Retirer de la vente' : 'Remettre en vente', icon: v.actif ? <EyeOff size={15} /> : <Eye size={15} />, onClick: () => m.mutate('actif') }]),
                { label: 'Préparer un devis', icon: <Calculator size={15} />, onClick: () => navigate(`/devis/nouveau?voyage=${v.id}`) },
                { label: 'Dupliquer', icon: <Copy size={15} />, onClick: () => setModale('dupliquer') },
                { label: 'Supprimer', icon: <Trash2 size={15} />, tone: 'danger', onClick: () => setSupprimer(true) },
              ]} />}
            </>
          )} />
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-4">
        <SectionFiche titre="Départs" Icone={CalendarDays} sansMarge
          actions={<Button size="small" onClick={() => setModale('depart')} startIcon={<Plus size={16} />}>Ajouter</Button>}>
          {aVenir.length === 0 ? (
            <div className="p-8 text-center text-sm text-gray-500 dark:text-gray-400">
              <CalendarDays size={28} className="mx-auto mb-2 text-gray-400 dark:text-gray-500" />
              Aucun départ à venir. Ajoutez une date, ou inscrivez un client à la date qu'il demande.
              <div><Button variant="contained" onClick={() => setModale('depart')} startIcon={<Plus size={18} />} sx={{ mt: 2, minHeight: 40 }}>Ajouter une date</Button></div>
            </div>
          ) : <ul className="divide-y divide-[#052468]/[0.07] dark:divide-white/[0.07]">{aVenir.map(ligne)}</ul>}
          {autres.length > 0 && (
            <div className="border-t border-[#052468]/[0.08] dark:border-white/[0.08]">
              <Button fullWidth aria-expanded={passes} onClick={() => setPasses(!passes)} sx={{ justifyContent: 'flex-start', px: 2, py: 1.25, borderRadius: 0 }}
                startIcon={<ChevronDown size={20} className={cx('transition-transform', passes && 'rotate-180')} />}>
                {passes ? 'Masquer' : 'Voir'} les départs passés et annulés ({autres.length})
              </Button>
              {passes && <ul className="divide-y divide-[#052468]/[0.07] border-t border-[#052468]/[0.07] dark:divide-white/[0.07] dark:border-white/[0.07]">{autres.map(ligne)}</ul>}
            </div>
          )}
        </SectionFiche>
          {!!v.programme?.length && (
            <SectionFiche titre="Programme" Icone={CalendarRange}>
              <ol className="space-y-3">
                {v.programme.map((j, k) => (
                  <li key={k} className="flex gap-3 text-sm">
                    <span aria-hidden className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#265EF2] text-xs font-bold text-white">J{k + 1}</span>
                    <span className="min-w-0 pt-1">
                      <span className="block break-words font-medium text-gray-900 dark:text-gray-100"><span className="sr-only">Jour {k + 1} : </span>{j.titre || (j.texte ? '' : 'Journée libre')}</span>
                      {j.texte && <span className="block whitespace-pre-line break-words text-gray-600 dark:text-gray-300">{j.texte}</span>}
                      {!!j.photos?.length && (
                        <span className="mt-2 flex flex-wrap gap-2">
                          {j.photos.map((nom, n) => <VignetteProgramme key={nom} nom={nom} alt={`Photo ${n + 1} du jour ${k + 1}`} />)}
                        </span>
                      )}
                    </span>
                  </li>
                ))}
              </ol>
            </SectionFiche>
          )}
        </div>

        <div className="min-w-0 space-y-4">
          <AffichesSection voyage={v} />
          <SectionFiche titre="Tarifs" Icone={Tag} sansMarge>
            {tarifs.length === 0 ? <p className="px-4 py-3 text-sm text-gray-500 dark:text-gray-400">Aucun tarif en vente. Ajoutez-en un depuis Modifier.</p> : (
              <ul className="divide-y divide-[#052468]/[0.07] dark:divide-white/[0.07]">
                {tarifs.map((t) => (
                  <li key={t.id} className="flex items-baseline justify-between gap-3 px-4 py-2.5 text-sm">
                    <span className="min-w-0 text-gray-900 dark:text-gray-100">
                      {t.libelle}
                      <span className="block text-[13px] text-gray-500 dark:text-gray-400">{t.personnes === 0 ? 'sans place' : t.personnes === 1 ? 'par personne' : `pour ${t.personnes} personnes`}</span>
                    </span>
                    <span className="shrink-0 font-semibold tabular-nums text-gray-900 dark:text-gray-100">{money(t.prix)}</span>
                  </li>
                ))}
              </ul>
            )}
          </SectionFiche>
          {CONTENUS.map(({ titre, cle, Icone }) => v[cle] && (
            <SectionFiche key={cle} titre={titre} Icone={Icone}>
              <p className="whitespace-pre-line break-words text-sm text-gray-700 dark:text-gray-300">{v[cle]}</p>
            </SectionFiche>
          ))}
        </div>
      </div>

      <Modal open={modale === 'editer'} onClose={() => setModale(null)} title="Modifier le voyage" widthClass="max-w-2xl"><VoyageForm voyage={v} onCancel={() => setModale(null)} onDone={() => setModale(null)} /></Modal>
      <Modal open={modale === 'depart'} onClose={() => setModale(null)} title="Nouveau départ" widthClass="max-w-lg"><DepartForm voyageId={v.id} tarifs={v.tarifs} onCancel={() => setModale(null)} onDone={() => setModale(null)} /></Modal>
      <InscriptionModal open={modale === 'inscrire'} onClose={() => setModale(null)} voyageId={v.id} />
      <AnnonceModal voyageId={v.id} open={modale === 'annonce'} onClose={() => setModale(null)} />
      <Modal open={modale === 'dupliquer'} onClose={() => setModale(null)} title="Dupliquer le voyage" widthClass="max-w-2xl"><VoyageForm modele={v} onCancel={() => setModale(null)} onDone={(n) => { setModale(null); navigate(`/voyages/${n.id}`) }} /></Modal>
      <ConfirmDialog open={supprimer} itemName={v.nom} message="Possible seulement s'il n'a aucune inscription. Sinon, retirez-le de la vente." onCancel={() => setSupprimer(false)} onConfirm={() => { setSupprimer(false); m.mutate('supprimer') }} />
    </div>
  )
}
