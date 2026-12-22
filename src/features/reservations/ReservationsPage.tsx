// src/features/reservations/ReservationsPage.tsx
// Liste des réservations (billets, hôtels, voitures, assurances) : recherche, filtres, création.
import React, { useEffect, useMemo, useState } from 'react'
import { useMutation, useQuery, keepPreviousData } from '@tanstack/react-query'
import { useNavigate, useSearchParams } from 'react-router-dom'
import IconButton from '@mui/material/IconButton'
import Tooltip from '@mui/material/Tooltip'
import {
  CalendarCheck, Plus, Eye, Pencil, Trash2, CheckCircle2, XCircle, FileText, FileDown, Loader2, Compass, Stamp, CreditCard,
} from '../../ui/icons'
import { api } from '../../lib/axios'
import { cx, money, normalizePaged } from '../../lib/helpers'
import { useToast } from '../../ui/Toasts'
import { Modal } from '../../ui/Modal'
import { ConfirmDialog } from '../../ui/ConfirmDialog'
import { ActionsMenu } from '../../ui/ActionsMenu'
import { BarreListe, BoutonListe, CarteListe, ChampChoix, dateCourte, EnteteListe, JetonFiltre, menuCarte, OngletsListe, PiedListe, texteReste, textePaye, VideListe, type Onglet } from '../../ui/Liste'
import { Tableau, type Colonne } from '../../ui/Tableau'
import { LoadError } from '../../ui/LoadError'
import { useRole } from '../../hooks/useRole'
import { useUrlNumber, useUrlState } from '../../hooks/useUrlState'
import { fullName } from '../visas/visaShared'
import { Recherche, useRecherche } from '../voyages/VoyagesPage'
import { dateFr, ouvrirPdf } from '../voyages/voyageShared'
import { factureActive, factureARegler, resumePaiement } from '../factures/argent'
import { EncaisserForm, useRafraichirArgent } from '../factures/factureShared'
import PenaltyModal from './PenaltyModal'
import { SejourQuickForm, type SejourKind } from './SejourQuickForm'
import { ImportReservations } from './ImportReservations'
import { EtatVentes } from './EtatVentes'
import { BilletForm, type BilletKind } from './BilletForm'
import { StatutResaPoint, TYPES, TYPES_CREATION, estAnnulee, resumePrestation, typeDe, useEnregistrerResa } from './reservationShared'
import { LogoExcel } from '../../ui/Logos'
import { toastErreur } from '../../lib/erreurs'
import { useLectureSeule } from '../../ui/LectureSeule'

const PER_PAGE = 15
type Fiche = { kind: SejourKind | BilletKind; defaults?: any; key: number }
const estSejour = (t: unknown): t is SejourKind => t === 'hotel' || t === 'voiture'

function mois(n = 12) {
  const d0 = new Date()
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(d0.getFullYear(), d0.getMonth() - i, 1)
    return { value: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`, label: d.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }) }
  })
}

export default function ReservationsPage() {
  const navigate = useNavigate()
  const toast = useToast()
  const rafraichir = useRafraichirArgent()
  const { isAdmin } = useRole()
  const lecture = useLectureSeule()
  const [sp, setSp] = useSearchParams()

  const [page, setPage] = useUrlNumber('page', 1)
  const [parPage, setParPage] = useUrlNumber('par', PER_PAGE)
  const r = useRecherche(setPage)
  const [type, setType] = useUrlState('type', '')
  const [statut, setStatut] = useUrlState('statut', '')
  const [mois_, setMois] = useUrlState('mois', '')
  const [dateFiltre, setDateFiltre] = useUrlState('date', '')
  const [impaye, setImpaye] = useUrlState('impaye', '')
  const [sansFacture, setSansFacture] = useUrlState('sans_facture', '')
  const [tri, setTri] = useUrlState('tri', 'recent')
  const [clientId, setClientId] = useUrlState('client_id', '')
  const [clientLabel, setClientLabel] = useUrlState('client_label', '')

  const [choixType, setChoixType] = useState(false)
  const [fiche, setFiche] = useState<Fiche | null>(null)
  const [annuler, setAnnuler] = useState<any | null>(null)
  const [supprimer, setSupprimer] = useState<any | null>(null)
  // Encaisser depuis la liste, sans ouvrir la fiche
  const [encaisser, setEncaisser] = useState<any | null>(null)
  const [exporting, setExporting] = useState(false)
  const [importer, setImporter] = useState(false)
  const [etatVentes, setEtatVentes] = useState(false)
  const listeMois = useMemo(() => mois(12), [])

  // Lien direct (recherche globale) : ?nouveau=1 ouvre le choix du type
  useEffect(() => {
    if (sp.get('nouveau') === '1') { setChoixType(true); const n = new URLSearchParams(sp); n.delete('nouveau'); setSp(n, { replace: true }) }
  }, [sp, setSp])

  const filtres = {
    search: r.search || undefined, type: type || undefined, statut: statut || undefined, month: mois_ || undefined, date: dateFiltre || undefined,
    client_id: clientId || undefined, impaye: impaye || undefined, sans_facture: sansFacture || undefined,
  }
  const q = useQuery({
    queryKey: ['reservations', { page, parPage, tri, ...filtres }],
    queryFn: async () => (await api.get('/reservations', { params: { ...filtres, page, per_page: parPage, tri: tri !== 'recent' ? tri : undefined } })).data,
    placeholderData: keepPreviousData,
  })
  const p = useMemo(() => normalizePaged(q.data), [q.data])
  const rows: any[] = p.items ?? []
  const meta = (q.data ?? {}) as { counts?: Record<string, number>; impayes?: { nombre: number; reste: number }; sans_facture?: { nombre: number; montant: number } }
  const counts = meta.counts ?? {}
  const tous = Object.values(counts).reduce((a, b) => a + Number(b || 0), 0)
  const actif = !!(r.search || type || statut || mois_ || dateFiltre || impaye || sansFacture || clientId)
  const effacer = () => { r.effacer(); setType(''); setStatut(''); setMois(''); setDateFiltre(''); setImpaye(''); setSansFacture(''); setClientId(''); setClientLabel(''); setPage(1) }
  const puce = (s: string, i = '', f = '') => { setStatut(s); setImpaye(i); setSansFacture(f); setPage(1) }

  const enregistrer = useEnregistrerResa()
  const mConfirmer = useMutation({
    mutationFn: (id: number) => api.post(`/reservations/${id}/confirmer`),
    onSuccess: () => { rafraichir(); toast.push({ title: 'Réservation confirmée, facture émise', tone: 'success' }) },
    onError: (e) => toast.push(toastErreur("La réservation n'a pas pu être confirmée", e)),
  })
  const mSupprimer = useMutation({
    mutationFn: (id: number) => api.delete(`/reservations/${id}`),
    onSuccess: () => { rafraichir(); toast.push({ title: 'Réservation supprimée', tone: 'success' }) },
    onError: (e) => toast.push(toastErreur("La réservation n'a pas pu être supprimée", e)),
  })

  const exporter = async () => {
    setExporting(true)
    try {
      const res = await api.get('/reservations/export', { params: filtres, responseType: 'blob' })
      const url = URL.createObjectURL(res.data)
      const a = document.createElement('a')
      a.href = url; a.download = `reservations-${mois_ || new Date().toISOString().slice(0, 10)}.xlsx`; a.click()
      URL.revokeObjectURL(url)
    } catch (e) { toast.push(toastErreur("Le fichier Excel des réservations n'a pas pu être préparé", e)) } finally { setExporting(false) }
  }

  const prefill = clientId ? { client_id: Number(clientId), client: { id: Number(clientId), nom: clientLabel || null } } : undefined
  const choisirType = (t: string) => {
    setChoixType(false)
    if (t === 'evisa') return navigate('/visas?nouveau=1')
    if (t === 'voyage') return navigate('/inscriptions?nouveau=1')
    setFiche({ kind: t as Fiche['kind'], defaults: prefill, key: Date.now() })
  }
  const modifier = (x: any) => setFiche({ kind: x.type, defaults: x, key: Date.now() })
  const pdf = (url: string, quoi: string) => ouvrirPdf(url).catch((e) => toast.push(toastErreur(`${quoi} n'a pas pu être ouvert`, e)))

  const enregistrerFiche = (payload: Record<string, any>, opts: { addOther?: boolean; devis?: boolean }) => {
    if (!fiche) return
    const id = fiche.defaults?.id
    enregistrer.mutate({ payload, id, devis: opts.devis }, {
      onSuccess: ({ r: saved }) => {
        if (opts.addOther && estSejour(fiche.kind)) {
          // Enchaîne sur l'autre prestation pour le même client et les mêmes dates
          const d = saved?.hotel_details ?? saved?.car_details ?? {}
          const suite: Fiche = {
            kind: fiche.kind === 'hotel' ? 'voiture' : 'hotel', key: Date.now(),
            defaults: { client_id: saved?.client_id, client: saved?.client, nombre_personnes: saved?.nombre_personnes, date_debut: d.date_arrivee ?? d.date_prise ?? null, date_fin: d.date_depart ?? d.date_restitution ?? null },
          }
          setFiche(null)
          setTimeout(() => setFiche(suite), 0)
        } else setFiche(null)
      },
    })
  }

  const titreFiche = fiche ? `${fiche.defaults?.id ? 'Modifier' : 'Nouvelle réservation'} : ${typeDe(fiche.kind).label.toLowerCase()}` : ''
  const nbFiltres = (type ? 1 : 0) + (mois_ ? 1 : 0)
  const aEncaisser = meta.impayes?.reste ?? 0
  const vierge = !q.isLoading && tous === 0 && !actif
  const onglets: Onglet[] = [
    ...[
      { v: '', l: 'Toutes', n: tous },
      { v: 'en_attente', l: 'En attente', n: counts.en_attente },
      { v: 'confirmee', l: 'Confirmées', n: counts.confirmee },
      { v: 'annulee', l: 'Annulées', n: counts.annulee },
    ].flatMap((c) => {
      const on = !impaye && !sansFacture && statut === c.v
      return c.v && !c.n && !on ? [] : [{ cle: c.v || 'toutes', label: c.l, n: c.n ?? 0, actif: on, onClick: () => puce(c.v) }]
    }),
    ...((meta.impayes?.nombre ?? 0) > 0 || impaye ? [{ cle: 'impaye', label: 'À encaisser', n: meta.impayes?.nombre ?? 0, actif: impaye === '1', onClick: () => puce('', impaye ? '' : '1') }] : []),
    ...((meta.sans_facture?.nombre ?? 0) > 0 || sansFacture ? [{
      cle: 'sans_facture', label: 'Sans facture', n: meta.sans_facture?.nombre ?? 0, actif: sansFacture === '1', titre: 'Confirmées mais jamais facturées : hors du reste à encaisser',
      onClick: () => puce('', '', sansFacture ? '' : '1'),
    }] : []),
  ]

  const nomClient = (x: any) => fullName(x.client) || x.client?.nom || 'Client supprimé'
  const colonnes: Colonne<any>[] = [
    {
      cle: 'ref', titre: 'Référence', align: 'left', mobile: 'cache',
      rendu: (x) => {
        const t = typeDe(x.type)
        return (
          <span className="flex items-center gap-2.5">
            <span className={cx('inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full', t.teinte)}><t.Icone size={15} /></span>
            <span className="min-w-0">
              <span className="block whitespace-nowrap font-semibold tabular-nums text-[var(--ut-navy)] dark:text-[var(--ut-bleu)]">{x.reference ?? '—'}</span>
              <span className="block text-xs text-gray-500 dark:text-gray-400">{t.label}</span>
            </span>
          </span>
        )
      },
    },
    {
      cle: 'client', titre: 'Client', mobile: 'titre',
      rendu: (x) => {
        const resume = resumePrestation(x)
        return (
          <>
            <span className="block font-semibold text-gray-900 dark:text-gray-100">{nomClient(x)}</span>
            <span className="mx-auto block max-w-[max(15rem,16vw)] truncate text-xs text-gray-500 dark:text-gray-400">
              <span className="md:hidden">{[x.reference, resume].filter(Boolean).join(', ')}</span>
              <span className="hidden md:inline">{resume || typeDe(x.type).label}</span>
            </span>
          </>
        )
      },
    },
    {
      // Date de création de la réservation ; le départ n'est rappelé que si on trie par départ
      cle: 'date', titre: 'Date', tri: 'recent', sens: 'desc',
      rendu: (x) => (
        <>
          <span className="block whitespace-nowrap text-gray-800 dark:text-gray-200">{x.created_at ? dateCourte(x.created_at) : '—'}</span>
          {tri === 'depart' && <span className="block whitespace-nowrap text-xs text-gray-500 dark:text-gray-400">{x.depart_le ? `Départ ${dateCourte(x.depart_le, false)}` : 'Sans départ'}</span>}
        </>
      ),
    },
    {
      cle: 'montant', titre: 'Montant', mobile: 'droite',
      rendu: (x) => {
        const pay = resumePaiement(x)
        return (
          <span className="block tabular-nums">
            <span className={cx('block whitespace-nowrap font-semibold', estAnnulee(x.statut) ? 'text-gray-500 dark:text-gray-400' : 'text-gray-900 dark:text-gray-100')}>{money(pay.total || x.montant_total)}</span>
            <span className={cx('block whitespace-nowrap text-xs', pay.tone === 'green' ? textePaye : pay.remaining > 0.5 && pay.facture ? texteReste : 'text-gray-500 dark:text-gray-400')}>
              {pay.facture ? (pay.tone === 'green' ? 'Payé' : `Reste ${money(pay.remaining)}`) : pay.label}
            </span>
          </span>
        )
      },
    },
    { cle: 'statut', titre: 'Statut', rendu: (x) => <StatutResaPoint statut={x.statut} /> },
  ]
  const actionsLigne = (x: any) => {
    const pay = resumePaiement(x)
    const facture = factureActive(x)
    const annulee = estAnnulee(x.statut)
    const aRegler = factureARegler(x)
    return (
      <span className="inline-flex items-center">
        {aRegler && (
          <Tooltip title={`Encaisser, reste ${money(aRegler.reste)}`}>
            <IconButton size="small" color="primary" onClick={() => setEncaisser(x)} aria-label={`Encaisser un paiement pour ${x.reference ?? nomClient(x)}`}><CreditCard size={18} /></IconButton>
          </Tooltip>
        )}
        <ActionsMenu label={`Actions pour ${x.reference ?? nomClient(x)}`} items={[
          { label: 'Voir la fiche', icon: <Eye size={15} />, onClick: () => navigate(`/reservations/${x.id}`) },
          ...(!lecture && !annulee && (estSejour(x.type) || x.type === 'billet_avion' || x.type === 'assurance') ? [{ label: 'Modifier', icon: <Pencil size={15} />, onClick: () => modifier(x) }] : []),
          ...(!lecture && x.statut === 'en_attente' ? [{ label: 'Confirmer', icon: <CheckCircle2 size={15} />, onClick: () => mConfirmer.mutate(x.id), disabled: mConfirmer.isPending }] : []),
          { label: 'Devis (PDF)', icon: <FileText size={15} />, onClick: () => pdf(`/reservations/${x.id}/devis-pdf`, 'Le devis') },
          ...(facture ? [{ label: 'Facture (PDF)', icon: <FileDown size={15} />, onClick: () => pdf(`/factures/${facture.id}/pdf`, 'La facture') }] : []),
          ...(!lecture && !annulee ? [{ label: 'Annuler la réservation', icon: <XCircle size={15} />, onClick: () => setAnnuler(x) }] : []),
          ...(isAdmin && !pay.paiements.some((m: any) => m.statut !== 'annule') ? [{ label: 'Supprimer', icon: <Trash2 size={15} />, tone: 'danger' as const, onClick: () => setSupprimer(x), disabled: mSupprimer.isPending }] : []),
        ]} />
      </span>
    )
  }
  const aEncaisserLigne = encaisser ? factureARegler(encaisser) : null

  return (
    <div className="space-y-4">
      <EnteteListe Icone={CalendarCheck} titre="Réservations" fil={[{ label: 'Tableau de bord', to: '/dashboard' }, { label: 'Réservations' }]}
        resume={q.isLoading ? 'Chargement' : <>
          Billets, hôtels, voitures et assurances
          {aEncaisser > 0.5 && <>, <span className="font-semibold text-[var(--ut-orange-texte)]">{money(aEncaisser)} à encaisser</span></>}
        </>} />

      {q.isError ? <LoadError what="les réservations" erreur={q.error} onRetry={() => q.refetch()} /> : (
        <CarteListe titre="Liste des réservations" n={q.isLoading ? undefined : p.total ?? 0}
          actions={<>
            <BoutonListe Icone={exporting ? Loader2 : LogoExcel} onClick={exporter} disabled={exporting}>Exporter</BoutonListe>
            {isAdmin && (
              <ActionsMenu label="Plus d'actions" buttonClassName={menuCarte} items={[
                { label: 'Importer un fichier Excel', icon: <LogoExcel size={16} />, onClick: () => setImporter(true) },
                { label: 'État des ventes du mois (Excel)', icon: <LogoExcel size={16} />, onClick: () => setEtatVentes(true) },
              ]} />
            )}
            <BoutonListe principal Icone={Plus} onClick={() => setChoixType(true)}>Nouvelle réservation</BoutonListe>
          </>}>
          {(clientId || dateFiltre) && (
            <div className="mb-3 flex flex-wrap gap-2">
              {clientId && <JetonFiltre labelRetirer="Voir toutes les réservations" onRetirer={() => { setClientId(''); setClientLabel(''); setPage(1) }}>Réservations de {clientLabel || 'ce client'}</JetonFiltre>}
              {dateFiltre && <JetonFiltre labelRetirer="Retirer le filtre de date" onRetirer={() => { setDateFiltre(''); setPage(1) }}>Créées le {dateFr(dateFiltre)}</JetonFiltre>}
            </div>
          )}
          {vierge ? (
            <VideListe Icone={CalendarCheck} titre="Aucune réservation pour le moment." texte="Billets d'avion, hôtels, voitures et assurances s'enregistrent ici."
              actions={<BoutonListe principal Icone={Plus} onClick={() => setChoixType(true)}>Nouvelle réservation</BoutonListe>} />
          ) : <>
            <OngletsListe label="Filtrer par statut" onglets={onglets} />
            <BarreListe nbFiltres={nbFiltres} onActualiser={() => q.refetch()} actualisation={q.isFetching && !q.isLoading}
              recherche={<Recherche value={r.saisie} onChange={r.setSaisie} placeholder="Client, passager, référence, PNR, ville, hôtel" />}
              filtres={<>
                <ChampChoix label="Type" value={type} onChange={(e) => { setType(e.target.value); setPage(1) }}>
                  <option value="">Tous les types</option>
                  {TYPES_CREATION.map((t) => <option key={t} value={t}>{TYPES[t].label}</option>)}
                </ChampChoix>
                <ChampChoix label="Mois" value={mois_} onChange={(e) => { setMois(e.target.value); setPage(1) }}>
                  <option value="">Tous les mois</option>
                  {listeMois.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
                </ChampChoix>
                <ChampChoix label="Trier" value={tri} onChange={(e) => { setTri(e.target.value); setPage(1) }} largeur={196}>
                  <option value="recent">Plus récentes</option>
                  <option value="depart">Départ le plus proche</option>
                </ChampChoix>
              </>} />
            {!q.isLoading && rows.length === 0 ? (
              <VideListe Icone={CalendarCheck} titre="Aucune réservation ne correspond." texte="Essayez un autre mot, ou retirez des filtres."
                actions={<BoutonListe onClick={effacer}>Effacer les filtres</BoutonListe>} />
            ) : (
              <Tableau label="Réservations" colonnes={colonnes} lignes={rows} cleLigne={(x) => x.id} chargement={q.isLoading} attente={q.isFetching && q.isPlaceholderData}
                onLigne={(x) => navigate(`/reservations/${x.id}`)} actions={actionsLigne}
                tri={tri} onTri={(c) => { setTri(tri === c ? 'recent' : c); setPage(1) }} />
            )}
            <PiedListe page={p.page} lastPage={p.lastPage} total={p.total ?? 0} perPage={parPage} onPage={setPage} onParPage={(n) => { setParPage(n); setPage(1) }} />
          </>}
        </CarteListe>
      )}

      <Modal open={choixType} onClose={() => setChoixType(false)} title="Nouvelle réservation" widthClass="max-w-xl">
        <p className="text-sm text-gray-600 dark:text-gray-400">Que réserve le client ?</p>
        <div className="mt-3 grid grid-cols-2 sm:grid-cols-3 gap-2">
          {[...TYPES_CREATION.map((k) => ({ k, ...TYPES[k], aide: estSejour(k) ? 'Un seul écran' : '' })),
            { k: 'evisa', label: 'Visa', Icone: Stamp, teinte: TYPES.evisa.teinte, aide: 'Ouvre « Demandes de visa »' },
            { k: 'voyage', label: 'Voyage', Icone: Compass, teinte: 'bg-[#F07A1C]/10 text-[var(--ut-orange-texte)]', aide: 'Excursion, circuit, Oumrah' }].map((o) => (
            <button key={o.k} type="button" onClick={() => choisirType(o.k)}
              className="flex flex-col items-start gap-2 rounded-xl border border-black/[0.08] dark:border-white/[0.1] p-3 text-left hover:border-[var(--ut-orange)] hover:bg-black/[0.02] dark:hover:bg-white/[0.04] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ut-orange-fonce)] transition-colors">
              <span className={cx('flex h-8 w-8 items-center justify-center rounded-lg', o.teinte)}><o.Icone size={15} /></span>
              <span className="text-sm font-semibold text-gray-900 dark:text-gray-100">{o.label}</span>
              {o.aide && <span className="text-xs text-gray-500 dark:text-gray-400">{o.aide}</span>}
            </button>
          ))}
        </div>
      </Modal>

      <Modal open={!!fiche} onClose={() => setFiche(null)} title={titreFiche} widthClass="max-w-5xl">
        {fiche && (estSejour(fiche.kind) ? (
          <SejourQuickForm key={fiche.key} kind={fiche.kind} defaultValues={fiche.defaults} submitting={enregistrer.isPending} onCancel={() => setFiche(null)}
            onSubmit={(payload, { addOther }) => enregistrerFiche(payload, { addOther })} />
        ) : (
          <BilletForm key={fiche.key} kind={fiche.kind} defaultValues={fiche.defaults} submitting={enregistrer.isPending} onCancel={() => setFiche(null)}
            onSubmit={(payload, { devis }) => enregistrerFiche(payload, { devis })} />
        ))}
      </Modal>

      <Modal open={!!encaisser} onClose={() => setEncaisser(null)} title="Encaisser" widthClass="max-w-md">
        {encaisser && aEncaisserLigne && (
          <EncaisserForm
            facture={{
              id: aEncaisserLigne.facture.id, numero: aEncaisserLigne.facture.numero ?? '', reste: aEncaisserLigne.reste,
              client: encaisser.client ? { id: encaisser.client.id, nom: nomClient(encaisser), prenom: encaisser.client.prenom, telephone: encaisser.client.telephone } : null,
            }}
            onDone={() => setEncaisser(null)} onCancel={() => setEncaisser(null)} />
        )}
      </Modal>
      <PenaltyModal open={!!annuler} onClose={() => setAnnuler(null)} reservation={annuler} withCancel onSuccess={rafraichir} />
      <Modal open={importer} onClose={() => setImporter(false)} title="Importer des ventes depuis Excel" widthClass="max-w-2xl">
        {importer && <ImportReservations onClose={() => setImporter(false)} />}
      </Modal>
      <Modal open={etatVentes} onClose={() => setEtatVentes(false)} title="État des ventes" widthClass="max-w-lg" guardUnsaved={false}>
        {etatVentes && <EtatVentes listeMois={listeMois} moisInitial={mois_} onClose={() => setEtatVentes(false)} />}
      </Modal>
      <ConfirmDialog
        open={!!supprimer}
        title={`Supprimer ${supprimer?.reference ?? 'cette réservation'} ?`}
        message="Elle disparaît de la liste et sa facture est annulée. Pour un dossier déjà payé, utilisez « Annuler la réservation »."
        onCancel={() => setSupprimer(null)}
        onConfirm={() => { const id = supprimer?.id; setSupprimer(null); if (id) mSupprimer.mutate(id) }}
      />
    </div>
  )
}
