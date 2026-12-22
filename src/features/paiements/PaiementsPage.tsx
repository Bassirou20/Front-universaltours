// src/features/paiements/PaiementsPage.tsx — la caisse : ce qui est entré, par qui, et comment
import React, { useEffect, useMemo, useState } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Ban, ChevronLeft, CalendarDays, CreditCard, Eye, FileDown, Loader2, MessageCircle, Pencil, Wallet, Banknote } from '../../ui/icons'
import { api } from '../../lib/axios'
import { cx, money, normalizePaged, useDebouncedValue } from '../../lib/helpers'
import { useRole } from '../../hooks/useRole'
import { useUrlNumber, useUrlState } from '../../hooks/useUrlState'
import { ActionsMenu } from '../../ui/ActionsMenu'
import { LoadError } from '../../ui/LoadError'
import { Modal } from '../../ui/Modal'
import Button from '@mui/material/Button'
import { BarreListe, BoutonListe, CarteListe, ChampChoix, ChampRecherche, DateFiltre, EnteteListe, Etat, JetonFiltre, OngletsListe, panneau, PiedListe, VideListe, type Onglet } from '../../ui/Liste'
import { Tableau, type Colonne } from '../../ui/Tableau'
import { useToast } from '../../ui/Toasts'
import { downloadBlob } from '../visas/visaShared'
import { Recherche, useRecherche } from '../voyages/VoyagesPage'
import { auj, chip, modeLabel, ouvrirPdf } from '../voyages/voyageShared'
import { LogoExcel, LogoMode } from '../../ui/Logos'
import { FactureDetails } from '../factures/FactureDetails'
import { ChiffreAffaires, ChiffresAffairesDuMoment, type VueChiffres } from '../rapports/ChiffreAffaires'
import { AnnulerPaiementForm, EncaisserForm, jour, MessageFacture, ModifierPaiementForm, type AEncaisser, type FactureLigne, type ModeleFacture, type PaiementLigne, mentionVersement } from '../factures/factureShared'
import { toastErreur } from '../../lib/erreurs'

const PER_PAGE = 20
type Periode = 'jour' | 'mois' | 'prec' | 'tout' | 'perso'
const PERIODES: { v: Periode; l: string }[] = [{ v: 'jour', l: "Aujourd'hui" }, { v: 'mois', l: 'Ce mois' }, { v: 'prec', l: 'Mois dernier' }, { v: 'tout', l: 'Tout' }, { v: 'perso', l: 'Période' }]
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
function bornes(p: Periode, du: string, au: string): [string | undefined, string | undefined] {
  const n = new Date()
  if (p === 'jour') return [auj(), auj()]
  if (p === 'mois') return [iso(new Date(n.getFullYear(), n.getMonth(), 1)), undefined]
  if (p === 'prec') return [iso(new Date(n.getFullYear(), n.getMonth() - 1, 1)), iso(new Date(n.getFullYear(), n.getMonth(), 0))]
  return p === 'perso' ? [du || undefined, au || undefined] : [undefined, undefined]
}
const ETATS = [['recu', 'Reçus'], ['en_attente', 'En attente'], ['rendu', 'Rendus au client'], ['annule', 'Annulés']] as const

export default function PaiementsPage() {
  const toast = useToast()
  // Responsables et comptable : annulations, corrections, tri, chiffre d'affaires
  const { peutFinances: isAdmin } = useRole()
  const [sp] = useSearchParams()
  const navigate = useNavigate()
  const [page, setPage] = useUrlNumber('page', 1)
  const [parPage, setParPage] = useUrlNumber('par', PER_PAGE)
  const factureId = Number(sp.get('facture_id')) || null
  const clientId = Number(sp.get('client_id')) || null
  const cible = !!(factureId || clientId)
  const [periode, setPeriode] = useUrlState<Periode>('periode', cible ? 'tout' : 'mois')
  const [du, setDu] = useUrlState('du', '')
  const [au, setAu] = useUrlState('au', '')
  const [mode, setMode] = useUrlState<string>('mode', '')
  const [statut, setStatut] = useUrlState<string>('statut', '')
  // Chiffre d'affaires par mois et par année : responsables, hors paiements d'une seule facture ou d'un client
  const [vueDemandee, setVue] = useUrlState<VueChiffres | ''>('vue', '')
  const chiffres = isAdmin && !cible
  const vue = chiffres ? vueDemandee : ''
  const r = useRecherche(setPage)
  const [encaisser, setEncaisser] = useState(false)
  const [facture, setFacture] = useState<number | null>(null)
  // Message au client : après un paiement (avec le reçu) ou depuis la facture ouverte
  const [prevenir, setPrevenir] = useState<PaiementLigne | null>(null)
  const [ecrireFacture, setEcrireFacture] = useState<{ f: FactureLigne; modele: ModeleFacture } | null>(null)
  const [action, setAction] = useState<{ quoi: 'modifier' | 'annuler'; p: PaiementLigne } | null>(null)
  const [exporting, setExporting] = useState(false)

  const [from, to] = bornes(periode, du, au)
  const filtres = { search: r.search || undefined, mode_paiement: mode || undefined, statut: statut || undefined, facture_id: factureId || undefined, client_id: clientId || undefined, date_from: from, date_to: to }
  const q = useQuery({
    queryKey: ['paiements', 'liste', filtres, page, parPage],
    queryFn: async () => (await api.get('/paiements', { params: { ...filtres, page, per_page: parPage } })).data,
    placeholderData: keepPreviousData,
    enabled: !vue,
  })
  const p = useMemo(() => normalizePaged(q.data), [q.data])
  const rows = (p.items ?? []) as PaiementLigne[]
  const t = (q.data?.totaux ?? { encaisse: 0, avoir: 0, en_attente: 0 }) as { encaisse: number; avoir: number; en_attente: number }
  const parMode = (q.data?.par_mode ?? []) as { mode: string; total: number; nombre: number }[]
  const counts = (q.data?.counts ?? {}) as Record<string, number>
  useEffect(() => { if (!q.isFetching && p.lastPage && page > p.lastPage) setPage(p.lastPage) }, [p.lastPage, q.isFetching]) // eslint-disable-line react-hooks/exhaustive-deps

  const actif = !!(r.search || mode || statut)
  const exporter = async () => {
    setExporting(true)
    try { downloadBlob((await api.get('/paiements/export', { params: filtres, responseType: 'blob' })).data, `paiements-${auj()}.xlsx`) }
    catch (e) { toast.push(toastErreur("Le fichier Excel des paiements n'a pas pu être préparé", e)) } finally { setExporting(false) }
  }
  const recu = (id: number) => ouvrirPdf(`/paiements/${id}/recu`).catch((e) => toast.push(toastErreur("Le reçu n'a pas pu être ouvert", e)))
  // Client de la facture ; pour un dossier, celui du dossier (le serveur donne son téléphone)
  const clientDe = (x: PaiementLigne) => { const f = x.facture as any; return f?.reservation?.client ?? f?.demande_visa?.client ?? f?.inscription?.client ?? f?.dossier?.client ?? null }
  const telephone = (x: PaiementLigne) => x.telephone ?? clientDe(x)?.telephone ?? null

  const defaut: Periode = cible ? 'tout' : 'mois'
  const nbFiltres = periode !== defaut ? 1 : 0
  const onglets: Onglet[] = [
    { cle: 'tous', label: 'Tous', actif: !statut, onClick: () => { setStatut(''); setPage(1) } },
    ...ETATS.filter(([v]) => counts[v] > 0 || statut === v).map(([v, l]) => ({ cle: v, label: l, n: counts[v] ?? 0, actif: statut === v, onClick: () => { setStatut(statut === v ? '' : v); setPage(1) } })),
  ]
  const quand = { jour: "aujourd'hui", mois: 'ce mois-ci', prec: 'le mois dernier', tout: '', perso: 'sur la période' }[periode]

  const modeTexte = (x: PaiementLigne) => `${modeLabel(x.mode_paiement)}${x.reference ? `, ${x.reference}` : ''}`
  const etatLigne = (x: PaiementLigne) => {
    if (x.statut !== 'recu') return <Etat ton={x.statut === 'en_attente' ? 'ambre' : 'gris'} className="text-xs">{x.statut === 'en_attente' ? 'En attente' : 'Annulé'}</Etat>
    return Number(x.montant) < 0 ? <Etat ton="gris" className="text-xs">Rendu</Etat> : null
  }
  const colonnes: Colonne<PaiementLigne>[] = [
    { cle: 'date', titre: 'Date', align: 'left', rendu: (x) => <span className="whitespace-nowrap">{jour(x.date_paiement)}</span> },
    {
      cle: 'client', titre: 'Client', mobile: 'titre',
      rendu: (x) => {
        const sous = [x.facture?.numero, x.dossier?.libelle].filter(Boolean).join(', ')
        return (
          <>
            <span className="block font-semibold text-gray-900 dark:text-gray-100">{x.client ?? x.facture?.numero ?? 'Paiement'}</span>
            {sous && <span className="block max-w-[max(16rem,18vw)] truncate text-xs text-gray-500 dark:text-gray-400 md:mx-auto">{sous}</span>}
          </>
        )
      },
    },
    {
      cle: 'mode', titre: 'Mode',
      rendu: (x) => (
        <span className="inline-flex max-w-[16rem] flex-col items-start gap-1 md:items-center">
          <span className="inline-flex max-w-full items-center gap-2"><LogoMode mode={x.mode_paiement} taille={18} /><span className="min-w-0 truncate">{modeTexte(x)}</span></span>
          {etatLigne(x)}
        </span>
      ),
    },
    { cle: 'par', titre: 'Encaissé par', des: 'lg', mobile: 'cache', rendu: (x) => x.par ? <span className="text-gray-600 dark:text-gray-300">{x.par}</span> : null },
    {
      cle: 'montant', titre: 'Montant', mobile: 'droite',
      rendu: (x) => {
        const n = Number(x.montant)
        return (
          <span className={cx('whitespace-nowrap font-semibold tabular-nums', x.statut !== 'recu' ? 'text-gray-500 dark:text-gray-400' : n < 0 ? 'text-[var(--ut-orange-texte)]' : 'text-emerald-700 dark:text-emerald-300', x.statut === 'annule' && 'line-through')}>
            {money(n)}
            {x.versement_total && <span className="block text-xs font-normal text-gray-500 dark:text-gray-400">{mentionVersement(x)}</span>}
          </span>
        )
      },
    },
  ]
  const actionsLigne = (x: PaiementLigne) => {
    const n = Number(x.montant)
    const compte = x.statut === 'recu'
    return (
      <ActionsMenu label={`Actions du paiement de ${x.client ?? 'ce client'}`} items={[
        { label: 'Voir la facture', icon: <Eye size={15} />, onClick: () => setFacture(x.facture_id) },
        ...(compte ? [{ label: 'Reçu PDF', icon: <FileDown size={15} />, onClick: () => { recu(x.id) } }] : []),
        ...(compte && n > 0 && (telephone(x) || clientDe(x)?.id) ? [{ label: 'Prévenir le client', icon: <MessageCircle size={15} />, onClick: () => setPrevenir(x) }] : []),
        ...(isAdmin && x.statut !== 'annule' && n > 0 ? [{ label: 'Corriger', icon: <Pencil size={15} />, onClick: () => setAction({ quoi: 'modifier', p: x }) },
          { label: 'Annuler', icon: <Ban size={15} />, tone: 'danger' as const, onClick: () => setAction({ quoi: 'annuler', p: x }) }] : []),
      ]} />
    )
  }

  return (
    <div className="space-y-4">
      <EnteteListe Icone={Banknote} titre="Paiements" fil={[{ label: 'Tableau de bord', to: '/dashboard' }, { label: 'Paiements' }]}
        resume={vue ? "Ce que l'agence vend, gagne et encaisse" : q.isLoading ? 'Chargement' : "Ce qui est entré en caisse, par qui et comment"} />

      {chiffres && (
        <OngletsListe label="Paiements ou chiffre d'affaires" onglets={[
          { cle: 'paiements', label: 'Paiements', actif: !vue, onClick: () => setVue('') },
          { cle: 'mois', label: "Chiffre d'affaires par mois", actif: vue === 'mois', onClick: () => setVue('mois') },
          { cle: 'annees', label: "Chiffre d'affaires par année", actif: vue === 'annees', onClick: () => setVue('annees') },
        ]} />
      )}

      {vue ? <ChiffreAffaires vue={vue} setVue={setVue} /> : <>
      {chiffres && <ChiffresAffairesDuMoment onVoir={setVue} />}

      <div className={cx(panneau, 'p-4')}>
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
          <div>
            <div className="text-xs text-gray-500 dark:text-gray-400">Encaissé{quand ? ` ${quand}` : ''}{mode ? `, ${modeLabel(mode).toLowerCase()}` : ''}</div>
            <div className="text-2xl font-bold tabular-nums text-gray-900 dark:text-gray-100">{q.isLoading ? '…' : money(Math.round(t.encaisse))}</div>
          </div>
          <div className="space-y-0.5 text-right text-xs text-gray-500 dark:text-gray-400">
            {t.en_attente > 0 && <div>En attente : <strong className="tabular-nums text-amber-800 dark:text-amber-200">{money(t.en_attente)}</strong></div>}
            {t.avoir !== 0 && !mode && <div>{t.avoir > 0 ? 'Dont réglé par avoir' : 'Dont mis en avoir'} : <strong className="tabular-nums">{money(t.avoir)}</strong></div>}
          </div>
        </div>
        {parMode.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label="Filtrer par mode de paiement">
            {parMode.map((x) => <button key={x.mode} type="button" className={chip(mode === x.mode)} aria-pressed={mode === x.mode} onClick={() => { setMode(mode === x.mode ? '' : x.mode); setPage(1) }}><LogoMode mode={x.mode} taille={16} />{modeLabel(x.mode)} <span className="tabular-nums opacity-80">{money(Math.round(x.total))}</span></button>)}
          </div>
        )}
      </div>

      {q.isError ? <LoadError what="les paiements" erreur={q.error} onRetry={() => q.refetch()} /> : (
        <CarteListe titre="Liste des paiements" n={q.isLoading ? undefined : p.total ?? 0}
          actions={<>
            <BoutonListe Icone={exporting ? Loader2 : LogoExcel} onClick={exporter} disabled={exporting}>Exporter</BoutonListe>
            <BoutonListe principal Icone={CreditCard} onClick={() => setEncaisser(true)}>Encaisser</BoutonListe>
          </>}>
          {cible && (
            <div className="mb-3 flex flex-wrap gap-2">
              <JetonFiltre labelRetirer="Voir tous les paiements" onRetirer={() => navigate('/paiements')}>
                {factureId ? `Paiements de la facture ${sp.get('facture_num') ?? `#${factureId}`}` : `Paiements de ${sp.get('client_label') ?? `client #${clientId}`}`}
              </JetonFiltre>
            </div>
          )}
          <OngletsListe label="État" onglets={onglets} />
          <BarreListe nbFiltres={nbFiltres} libelleFiltres="Période" IconeFiltres={CalendarDays} onActualiser={() => q.refetch()} actualisation={q.isFetching && !q.isLoading}
            recherche={<Recherche value={r.saisie} onChange={r.setSaisie} placeholder="Client, téléphone, facture, référence" />}
            filtres={<>
              <ChampChoix label="Période" value={periode} onChange={(e) => { setPeriode(e.target.value as Periode); setPage(1) }}>
                {PERIODES.map((x) => <option key={x.v} value={x.v}>{x.v === 'perso' ? 'Dates choisies' : x.l}</option>)}
              </ChampChoix>
              {periode === 'perso' && <>
                <DateFiltre label="Du" value={du} max={au || undefined} onChange={(v) => { setDu(v); setPage(1) }} />
                <DateFiltre label="Au" value={au} min={du || undefined} onChange={(v) => { setAu(v); setPage(1) }} />
              </>}
            </>} />
          {!q.isLoading && rows.length === 0 ? (
            actif ? (
              <VideListe Icone={Wallet} titre="Aucun paiement ne correspond." texte="Essayez un autre mot, ou retirez des filtres."
                actions={<BoutonListe onClick={() => { r.effacer(); setMode(''); setStatut(''); setPage(1) }}>Effacer les filtres</BoutonListe>} />
            ) : (
              <VideListe Icone={Wallet} titre={periode === 'tout' ? 'Aucun paiement pour le moment.' : 'Aucun paiement sur cette période.'} texte="Les paiements s'enregistrent depuis une facture, ou avec « Encaisser »."
                actions={periode !== 'tout' ? <BoutonListe onClick={() => { setPeriode('tout'); setPage(1) }}>Voir tous les paiements</BoutonListe> : undefined} />
            )
          ) : (
            <Tableau label="Paiements" colonnes={colonnes} lignes={rows} cleLigne={(x) => x.id} chargement={q.isLoading} attente={q.isFetching && q.isPlaceholderData}
              onLigne={(x) => setFacture(x.facture_id)} actions={actionsLigne} attenuee={(x) => x.statut === 'annule'} />
          )}
          <PiedListe page={p.page} lastPage={p.lastPage} total={p.total ?? 0} perPage={parPage} onPage={setPage} onParPage={(n) => { setParPage(n); setPage(1) }} />
        </CarteListe>
      )}
      </>}

      <Modal open={encaisser} onClose={() => setEncaisser(false)} title="Encaisser un paiement" widthClass="max-w-xl">{encaisser && <Encaisser clientId={clientId} onClose={() => setEncaisser(false)} />}</Modal>
      <Modal open={facture !== null} onClose={() => setFacture(null)} title="Facture" widthClass="max-w-2xl" guardUnsaved={false}>{facture !== null && <FactureDetails key={facture} id={facture} onClose={() => setFacture(null)} onRelancer={(f, modele) => { setFacture(null); setEcrireFacture({ f, modele: modele ?? 'invoiceReminder' }) }} />}</Modal>
      {ecrireFacture && <MessageFacture facture={ecrireFacture.f} modele={ecrireFacture.modele} onClose={() => setEcrireFacture(null)} />}
      {prevenir && (() => {
        const c = clientDe(prevenir)
        return <MessageFacture modele="paymentReceived" paiement={{ id: prevenir.id, montant: Number(prevenir.versement_total ?? prevenir.montant) }} onClose={() => setPrevenir(null)}
          facture={{ id: prevenir.facture_id, numero: prevenir.facture?.numero ?? '', reste: null,
            client: { id: c?.id ?? null, nom: prevenir.client ?? c?.nom ?? null, prenom: c?.prenom ?? null, telephone: telephone(prevenir) } }} />
      })()}
      <Modal open={!!action} onClose={() => setAction(null)} title={action?.quoi === 'annuler' ? 'Annuler ce paiement ?' : 'Corriger le paiement'} widthClass="max-w-lg">
        {action?.quoi === 'annuler' && <AnnulerPaiementForm p={action.p} onDone={() => setAction(null)} onCancel={() => setAction(null)} />}
        {action?.quoi === 'modifier' && <ModifierPaiementForm p={action.p} onDone={() => setAction(null)} onCancel={() => setAction(null)} />}
      </Modal>
    </div>
  )
}

/** Trouver la facture par le nom du client, puis encaisser. */
function Encaisser({ clientId, onClose }: { clientId: number | null; onClose: () => void }) {
  const [saisie, setSaisie] = useState('')
  const [f, setF] = useState<AEncaisser | null>(null)
  const search = useDebouncedValue(saisie.trim(), 300)
  const q = useQuery({
    queryKey: ['factures', 'a-encaisser', search, clientId],
    queryFn: async () => normalizePaged((await api.get('/factures', { params: { etat: 'a_regler', search: search || undefined, client_id: clientId || undefined, per_page: 8 } })).data),
    placeholderData: keepPreviousData, enabled: !f,
  })
  if (f) {
    return (
      <div className="space-y-3">
        <Button size="small" onClick={() => setF(null)} startIcon={<ChevronLeft size={18} />} sx={{ ml: -1 }}>Choisir une autre facture</Button>
        <EncaisserForm facture={f} onDone={onClose} onCancel={onClose} />
      </div>
    )
  }
  const rows = ((q.data?.items ?? []) as FactureLigne[]).filter((x) => !(x.dossier.annule && x.nature !== 'penalite'))
  return (
    <div className="space-y-4">
      <ChampRecherche autoFocus label="Facture à encaisser" placeholder="Nom du client, téléphone ou numéro de facture" value={saisie} onChange={setSaisie} />
      {q.isError ? <LoadError what="les factures" erreur={q.error} onRetry={() => q.refetch()} /> : q.isLoading ? <p className="py-6 text-center text-sm text-gray-500">Chargement…</p> : rows.length === 0 ? (
        <p className="py-6 text-center text-sm text-gray-600 dark:text-gray-300">{search ? 'Aucune facture à régler ne correspond.' : 'Aucune facture à régler.'}</p>
      ) : (
        <ul className={cx('divide-y divide-[#052468]/[0.07] overflow-hidden rounded-xl border border-[#052468]/[0.1] dark:divide-white/[0.07] dark:border-white/[0.1]', q.isPlaceholderData && 'opacity-60')}>
          {rows.map((x) => (
            <li key={x.id}><button type="button" onClick={() => setF(x)} className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-[#052468]/[0.03] dark:hover:bg-white/[0.04]">
              <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold text-gray-900 dark:text-gray-100">{x.client?.nom ?? x.numero}</span><span className="block truncate text-xs text-gray-500 dark:text-gray-400">{[x.numero, x.dossier.type, jour(x.date_facture)].filter(Boolean).join(', ')}</span></span>
              <span className="text-sm font-semibold tabular-nums text-[var(--ut-orange-texte)]">{money(x.reste)}</span>
            </button></li>
          ))}
        </ul>
      )}
    </div>
  )
}
