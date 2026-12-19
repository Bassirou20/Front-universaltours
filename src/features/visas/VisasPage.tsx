// src/features/visas/VisasPage.tsx
// Liste des demandes de visa : ce qu'il reste à faire se lit d'un coup d'œil
// (étape, pièces reçues, départ proche, reste à payer).
import React, { useEffect, useMemo, useState } from 'react'
import { useQuery, keepPreviousData } from '@tanstack/react-query'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Stamp, Plus, AlertTriangle, CheckCircle2, XCircle, Clock, ArrowDownUp } from '../../ui/icons'
import { api } from '../../lib/axios'
import { useDebouncedValue, normalizePaged, money, cx } from '../../lib/helpers'
import { useUrlState, useUrlNumber } from '../../hooks/useUrlState'
import { BarreListe, BoutonListe, CarteListe, ChampChoix, dateCourte, EnteteListe, OngletsListe, PiedListe, texteReste, textePaye, VideListe, type Onglet } from '../../ui/Liste'
import { Tableau, type Colonne } from '../../ui/Tableau'
import { Modal } from '../../ui/Modal'
import { LoadError } from '../../ui/LoadError'
import { Recherche } from '../voyages/VoyagesPage'
import { useToast } from '../../ui/Toasts'
import { DemandeVisaForm } from './DemandeVisaForm'
import { useSaveDemandeVisa, visaKeys } from './visaApi'
import {
  STATUTS, EtapeVisa, fullName, typeVisaLabel, 
  type DemandeVisa, type Demandeur, type VisaStatut,
} from './visaShared'
import { toastErreur } from '../../lib/erreurs'

const PER_PAGE = 15

type Row = DemandeVisa & { pieces_presentes?: number; pieces_requises?: number }
type ListData = { counts?: Partial<Record<VisaStatut, number>>; impayes?: { nombre: number; reste: number } }

/* ── Petits éléments de ligne ─────────────────────────────────────────────── */

const DAY = 86_400_000
function joursAvant(iso?: string | null): number | null {
  if (!iso) return null
  const t = Date.parse(String(iso).slice(0, 10) + 'T00:00:00')
  if (Number.isNaN(t)) return null
  const today = new Date(); today.setHours(0, 0, 0, 0)
  return Math.round((t - today.getTime()) / DAY)
}

/** Départ + délai ; en orange si le dossier n'est pas encore déposé à moins de 3 semaines. */
function Depart({ d, compact }: { d: Row; compact?: boolean }) {
  const j = joursAvant(d.date_voyage)
  if (j === null || !d.date_voyage) return <span className="text-gray-500">—</span>
  const ouvert = ['constitution', 'depose', 'en_traitement'].includes(d.statut)
  const urgent = ouvert && j >= 0 && j <= 21 && d.statut === 'constitution'
  const label = j === 0 ? "aujourd'hui" : j === 1 ? 'demain' : j > 0 ? `dans ${j} jours` : `il y a ${-j} jours`
  const delaiTexte = ouvert && (
    <span className={cx('text-xs', urgent ? 'font-semibold text-[var(--ut-orange-texte)]' : j >= 0 && j <= 7 ? 'font-semibold text-[var(--ut-navy)] dark:text-[var(--ut-bleu)]' : 'text-gray-500 dark:text-gray-400')}>
      {urgent && <AlertTriangle size={11} className="inline -mt-0.5 mr-0.5" />}{label}
    </span>
  )
  if (compact) return <span>Départ {dateCourte(d.date_voyage, false)}{delaiTexte && <>, {delaiTexte}</>}</span>
  return (
    <div className="whitespace-nowrap">
      <div className="text-gray-800 dark:text-gray-100">{dateCourte(d.date_voyage)}</div>
      {delaiTexte}
    </div>
  )
}


/** « Awa, Moussa +1 » avec une pastille par décision. */
function Demandeurs({ d }: { d: Row }) {
  const list: Demandeur[] = d.demandeurs ?? []
  const shown = list.slice(0, 2)
  const reste = list.length - shown.length
  const repere = d.date_retour || d.date_voyage
  let alertes = 0
  if (repere) {
    const limite = new Date(repere); limite.setMonth(limite.getMonth() + 6)
    alertes = list.filter((p) => p.passeport_expiration && new Date(p.passeport_expiration) < limite).length
  }
  const icon = (p: Demandeur) =>
    p.decision === 'accorde' ? <CheckCircle2 size={12} className="text-emerald-600 dark:text-emerald-400" aria-label="accordé" />
      : p.decision === 'refuse' ? <XCircle size={12} className="text-red-600 dark:text-red-400" aria-label="refusé" />
      : <Clock size={12} className="text-gray-500" aria-label="en attente" />
  return (
    <div className="min-w-0">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-gray-700 dark:text-gray-200 md:justify-center">
        {shown.map((p) => (
          <span key={p.id} className="inline-flex items-center gap-1 max-w-[9rem]">
            {icon(p)}<span className="truncate">{p.prenom || p.nom}</span>
          </span>
        ))}
        {reste > 0 && <span className="text-xs text-gray-500 dark:text-gray-400">+{reste}</span>}
      </div>
      {alertes > 0 && (
        <div className="text-xs font-semibold text-amber-700 dark:text-amber-300 inline-flex items-center gap-1" title="Passeport valable moins de 6 mois après le voyage">
          <AlertTriangle size={11} /> {alertes} passeport{alertes > 1 ? 's' : ''} à vérifier
        </div>
      )}
    </div>
  )
}

function Pieces({ d }: { d: Row }) {
  const total = Number(d.pieces_requises ?? 0)
  const ok = Math.min(Number(d.pieces_presentes ?? 0), total)
  if (!total) return <span className="text-gray-500">—</span>
  const pct = Math.round((ok / total) * 100)
  return (
    <div className="w-[88px] md:mx-auto" title={`${ok} pièce(s) requise(s) reçue(s) sur ${total}`}>
      <div className="flex items-center justify-between text-xs mb-1">
        <span className={cx('font-semibold tabular-nums', pct >= 100 ? 'text-emerald-700 dark:text-emerald-300' : 'text-gray-700 dark:text-gray-200')}>{ok}/{total}</span>
        {pct >= 100 && <CheckCircle2 size={12} className="text-emerald-600 dark:text-emerald-400" />}
      </div>
      <div className="h-1.5 rounded-full bg-gray-100 dark:bg-white/10 overflow-hidden">
        <div className={cx('h-full rounded-full', pct >= 100 ? 'bg-emerald-500' : 'bg-[var(--ut-bleu)]')} style={{ width: `${pct}%` }} />
      </div>
    </div>
  )
}

function Montant({ d }: { d: Row }) {
  const total = Number(d.montant_total || 0)
  if (total <= 0) return <span className="text-xs text-gray-500">—</span>
  const paye = Number(d.paye || 0)
  const reste = Number(d.reste ?? Math.max(0, total - paye))
  return (
    <div className="whitespace-nowrap">
      <div className="font-semibold tabular-nums text-gray-900 dark:text-gray-100">{money(total)}</div>
      <div className={cx('text-xs tabular-nums', d.statut === 'annule' ? 'text-gray-500' : reste <= 0 ? textePaye : texteReste)}>
        {d.statut === 'annule'
          ? (paye > 0 ? `Encaissé ${money(paye)}` : 'Facture annulée')
          : reste <= 0 ? 'Payé' : paye > 0 ? `Reste ${money(reste)}` : 'Non payé'}
      </div>
    </div>
  )
}

/* ── Page ─────────────────────────────────────────────────────────────────── */

export default function VisasPage() {
  const navigate = useNavigate()
  const toast = useToast()
  const [sp, setSp] = useSearchParams()
  const [search, setSearch] = useUrlState('q', '')
  const [statut, setStatut] = useUrlState<VisaStatut | ''>('statut', '')
  const [impaye, setImpaye] = useUrlState<'' | '1'>('impaye', '')
  const [tri, setTri] = useUrlState<'recent' | 'depart'>('tri', 'recent')
  const [page, setPage] = useUrlNumber('page', 1)
  const [parPage, setParPage] = useUrlNumber('par', PER_PAGE)
  const [searchInput, setSearchInput] = useState(search)
  const debounced = useDebouncedValue(searchInput, 350)
  const [formOpen, setFormOpen] = useState(false)

  useEffect(() => {
    if (debounced !== search) { setSearch(debounced); setPage(1) }
  }, [debounced]) // eslint-disable-line react-hooks/exhaustive-deps

  // Lien direct (recherche globale, réservations) : ?nouveau=1 ouvre le formulaire
  useEffect(() => {
    if (sp.get('nouveau') === '1') {
      setFormOpen(true)
      const next = new URLSearchParams(sp); next.delete('nouveau'); setSp(next, { replace: true })
    }
  }, [sp, setSp])

  const q = useQuery({
    queryKey: [...visaKeys.list, search, statut, impaye, tri, page, parPage],
    queryFn: async () => (await api.get('/demandes-visa', {
      params: { search: search || undefined, statut: statut || undefined, impaye: impaye || undefined, tri, page, per_page: parPage },
    })).data,
    placeholderData: keepPreviousData,
    staleTime: 10_000,
  })
  const paged = useMemo(() => normalizePaged(q.data), [q.data])
  const rows = paged.items as Row[]
  const meta = (q.data ?? {}) as ListData
  const counts = meta.counts ?? {}
  const totalAll = Object.values(counts).reduce((a, b) => a + Number(b || 0), 0)
  const impayes = meta.impayes

  const mSave = useSaveDemandeVisa()
  const filtered = !!(search || statut || impaye)
  const resetFilters = () => { setSearchInput(''); setSearch(''); setStatut(''); setImpaye(''); setPage(1) }
  const open = (id: number) => navigate(`/visas/${id}`)

  const onglets: Onglet[] = [
    { cle: 'toutes', label: 'Toutes', n: totalAll, actif: !statut && !impaye, onClick: () => { setStatut(''); setImpaye(''); setPage(1) } },
    ...STATUTS.flatMap((s) => {
      const active = statut === s.value
      const n = counts[s.value] ?? 0
      return n === 0 && !active && s.value === 'annule' ? [] : [{ cle: s.value, label: s.label, n, actif: active, onClick: () => { setStatut(active ? '' : s.value); setImpaye(''); setPage(1) } }]
    }),
    ...((impayes?.nombre ?? 0) > 0 || impaye ? [{ cle: 'impaye', label: 'À encaisser', n: impayes?.nombre ?? 0, actif: impaye === '1', onClick: () => { setImpaye(impaye ? '' : '1'); setStatut(''); setPage(1) } }] : []),
  ]
  const vierge = !q.isLoading && totalAll === 0 && !filtered

  const colonnes: Colonne<Row>[] = [
    {
      cle: 'client', titre: 'Client', align: 'left', mobile: 'titre',
      rendu: (d) => {
        const nom = fullName(d.client) || '—'
        return (
          <>
            <span className="block max-w-[max(16rem,18vw)] truncate font-semibold text-gray-900 dark:text-gray-100" title={nom}>{nom}</span>
            <span className="block max-w-[max(16rem,18vw)] truncate text-xs text-gray-500 dark:text-gray-400">
              <span className="xl:hidden">{d.pays_destination}{d.type_visa ? `, ${typeVisaLabel(d.type_visa)}` : ''}, </span>{d.reference || `#${d.id}`}
            </span>
          </>
        )
      },
    },
    {
      cle: 'destination', titre: 'Destination', des: 'xl', mobile: 'cache',
      rendu: (d) => (
        <>
          <span className="block max-w-[max(10rem,11vw)] truncate text-gray-800 dark:text-gray-100 md:mx-auto">{d.pays_destination}</span>
          {d.type_visa && <span className="block text-xs text-gray-500 dark:text-gray-400">{typeVisaLabel(d.type_visa)}</span>}
        </>
      ),
    },
    { cle: 'demandeurs', titre: 'Demandeurs', rendu: (d) => <Demandeurs d={d} /> },
    { cle: 'depart', titre: 'Départ', tri: 'depart', sens: 'asc', rendu: (d) => <Depart d={d} /> },
    { cle: 'pieces', titre: 'Pièces', rendu: (d) => <Pieces d={d} /> },
    { cle: 'etape', titre: 'Étape', rendu: (d) => <EtapeVisa statut={d.statut} /> },
    { cle: 'montant', titre: 'Montant', mobile: 'droite', rendu: (d) => <Montant d={d} /> },
  ]

  return (
    <div className="space-y-4">
      <EnteteListe Icone={Stamp} titre="Demandes de visa" fil={[{ label: 'Tableau de bord', to: '/dashboard' }, { label: 'Demandes de visa' }]}
        resume={q.isLoading ? 'Chargement' : <>
          Demandeurs, pièces, décisions et paiement
          {impayes && impayes.nombre > 0 && <>, <span className="font-semibold text-[var(--ut-orange-texte)]">{money(impayes.reste)} à encaisser</span></>}
        </>} />

      <CarteListe titre="Liste des demandes" n={q.isLoading ? undefined : paged.total ?? 0}
        actions={<BoutonListe principal Icone={Plus} onClick={() => setFormOpen(true)}>Nouvelle demande</BoutonListe>}>
        {vierge ? (
          <VideListe Icone={Stamp} titre="Aucune demande de visa pour le moment." texte="Suivez ici les demandeurs, les pièces reçues, les décisions et le paiement."
            actions={<BoutonListe principal Icone={Plus} onClick={() => setFormOpen(true)}>Créer la première demande</BoutonListe>} />
        ) : <>
          <OngletsListe label="Filtrer les demandes" onglets={onglets} />
          <BarreListe libelleFiltres="Trier" IconeFiltres={ArrowDownUp} onActualiser={() => q.refetch()} actualisation={q.isFetching && !q.isLoading}
            recherche={<Recherche value={searchInput} onChange={setSearchInput} placeholder="Client, demandeur, passeport, pays, référence" />}
            filtres={(
              <ChampChoix label="Trier" value={tri} onChange={(e) => { setTri(e.target.value as 'recent' | 'depart'); setPage(1) }}>
                <option value="recent">Plus récentes</option>
                <option value="depart">Départ le plus proche</option>
              </ChampChoix>
            )} />
          {q.isError ? <LoadError what="les demandes de visa" erreur={q.error} onRetry={() => q.refetch()} /> : !q.isLoading && rows.length === 0 ? (
            <VideListe Icone={Stamp} titre="Aucune demande ne correspond." texte="Essayez un autre mot, ou retirez des filtres."
              actions={<BoutonListe onClick={resetFilters}>Effacer les filtres</BoutonListe>} />
          ) : (
            <Tableau label="Demandes de visa" colonnes={colonnes} lignes={rows} cleLigne={(d) => d.id} chargement={q.isLoading} attente={q.isFetching && q.isPlaceholderData}
              onLigne={(d) => open(d.id)} attenuee={(d) => d.statut === 'annule'}
              tri={tri} onTri={(c) => { setTri(tri === c ? 'recent' : (c as 'depart')); setPage(1) }} />
          )}
          <PiedListe page={paged.page} lastPage={paged.lastPage} total={paged.total ?? 0} perPage={parPage} onPage={setPage} onParPage={(n) => { setParPage(n); setPage(1) }} />
        </>}
      </CarteListe>

      <Modal open={formOpen} onClose={() => setFormOpen(false)} title="Nouvelle demande de visa" widthClass="max-w-2xl">
        <DemandeVisaForm
          submitting={mSave.isPending}
          onCancel={() => setFormOpen(false)}
          onSubmit={(data) => mSave.mutate(data, {
            onSuccess: ({ demande }) => {
              setFormOpen(false)
              toast.push({ title: `Demande ${demande.reference} créée — complétez passeports et pièces sur la fiche`, tone: 'success' })
              navigate(`/visas/${demande.id}`)
            },
            onError: (err) => toast.push(toastErreur("La demande n'a pas pu être enregistrée", err)),
          })}
        />
      </Modal>
    </div>
  )
}
