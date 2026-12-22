// src/features/factures/FacturesPage.tsx — qui doit quoi, et encaisser en un geste
import React, { useEffect, useMemo, useState } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowRight, Ban, CreditCard, Eye, FileDown, Loader2, MessageCircle, Receipt, FileText, Send } from '../../ui/icons'
import { api } from '../../lib/axios'
import { money, normalizePaged } from '../../lib/helpers'
import { useRole } from '../../hooks/useRole'
import { useUrlNumber, useUrlState } from '../../hooks/useUrlState'
import { ActionsMenu } from '../../ui/ActionsMenu'
import { LoadError } from '../../ui/LoadError'
import { Modal } from '../../ui/Modal'
import Button from '@mui/material/Button'
import { BarreListe, BoutonListe, CarteListe, ChampChoix, ChiffresListe, DateFiltre, EnteteListe, JetonFiltre, OngletsListe, PiedListe, textePaye, VideListe, type Onglet } from '../../ui/Liste'
import { Tableau, type Colonne } from '../../ui/Tableau'
import { useToast } from '../../ui/Toasts'
import { downloadBlob } from '../visas/visaShared'
import { Recherche, useRecherche } from '../voyages/VoyagesPage'
import { ouvrirPdf, pluriel } from '../voyages/voyageShared'
import { FactureDetails } from './FactureDetails'
import { NonFacturees, useNonFacturees } from './NonFacturees'
import { EtatPoint, jour, MessageFacture, type FactureLigne } from './factureShared'
import { LogoExcel } from '../../ui/Logos'
import { toastErreur } from '../../lib/erreurs'

const PER_PAGE = 20
type Filtre = '' | 'a_regler' | 'a_relancer' | 'impayee' | 'partielle' | 'payee' | 'annulee' | 'brouillon'
const FILTRES: { v: Exclude<Filtre, ''>; l: string }[] = [
  { v: 'a_regler', l: 'À régler' }, { v: 'a_relancer', l: 'À relancer' }, { v: 'impayee', l: 'Rien payé' }, { v: 'partielle', l: 'Payées en partie' },
  { v: 'payee', l: 'Payées' }, { v: 'annulee', l: 'Annulées' }, { v: 'brouillon', l: 'Brouillons' },
]

export default function FacturesPage() {
  const toast = useToast()
  // Responsables et comptable : annulations, corrections, tri, chiffre d'affaires
  const { peutFinances: isAdmin } = useRole()
  const navigate = useNavigate()
  const [sp, setSp] = useSearchParams()
  const [page, setPage] = useUrlNumber('page', 1)
  const [parPage, setParPage] = useUrlNumber('par', PER_PAGE)
  const [etat, setEtat] = useUrlState<Filtre>('etat', '')
  const [triChoisi, setTri] = useUrlState<string>('tri', '')
  const tri = triChoisi || (etat === 'a_relancer' ? 'ancien' : 'recent')
  const [du, setDu] = useUrlState('du', '')
  const [au, setAu] = useUrlState('au', '')
  const r = useRecherche(setPage)
  const clientId = Number(sp.get('client_id')) || null
  const reservationId = Number(sp.get('reservation_id')) || null

  const [ouverte, setOuverte] = useState<{ id: number; encaisser?: boolean } | null>(null)
  // Fenêtre « Envoyer un message » : la facture elle-même ou une relance, par WhatsApp ou e-mail
  const [relance, setRelanceEtat] = useState<{ f: FactureLigne; modele: 'invoiceReminder' | 'factureEnvoi' } | null>(null)
  const setRelance = (f: FactureLigne | null, modele: 'invoiceReminder' | 'factureEnvoi' = 'invoiceReminder') => setRelanceEtat(f ? { f, modele } : null)
  const [aFacturer, setAFacturer] = useState(false)
  const [exporting, setExporting] = useState(false)

  // Anciens liens : ?follow=1 = à régler ; ?voir=ID ouvre la facture
  useEffect(() => {
    const voir = Number(sp.get('voir'))
    const n = new URLSearchParams(sp)
    if (voir > 0) { setOuverte({ id: voir }); n.delete('voir') }
    if (sp.get('follow') === '1') { n.delete('follow'); n.set('etat', 'a_regler') }
    if (n.toString() !== sp.toString()) setSp(n, { replace: true })
  }, [sp]) // eslint-disable-line react-hooks/exhaustive-deps

  const filtres = { search: r.search || undefined, etat: etat || undefined, tri, date_from: du || undefined, date_to: au || undefined, client_id: clientId || undefined, reservation_id: reservationId || undefined }
  const q = useQuery({
    queryKey: ['factures', 'liste', filtres, page, parPage],
    queryFn: async () => (await api.get('/factures', { params: { ...filtres, page, per_page: parPage } })).data,
    placeholderData: keepPreviousData,
  })
  const p = useMemo(() => normalizePaged(q.data), [q.data])
  const rows = (p.items ?? []) as FactureLigne[]
  const counts = (q.data?.counts ?? {}) as Record<string, number>
  const tous = Number(q.data?.tous ?? 0)
  const t = (q.data?.totaux ?? { total: 0, paye: 0, reste: 0 }) as { total: number; paye: number; reste: number }
  const sans = useNonFacturees()
  const nbSans = Number(sans.data?.total ?? 0)
  useEffect(() => { if (!q.isFetching && p.lastPage && page > p.lastPage) setPage(p.lastPage) }, [p.lastPage, q.isFetching]) // eslint-disable-line react-hooks/exhaustive-deps

  const actif = !!(r.search || etat || du || au)
  const effacer = () => { r.effacer(); setEtat(''); setTri(''); setDu(''); setAu(''); setPage(1) }
  const exporter = async () => {
    setExporting(true)
    try { downloadBlob((await api.get('/factures/export', { params: filtres, responseType: 'blob' })).data, `factures-${new Date().toISOString().slice(0, 10)}.xlsx`) }
    catch (e) { toast.push(toastErreur("Le fichier Excel des factures n'a pas pu être préparé", e)) } finally { setExporting(false) }
  }
  const pdf = (f: FactureLigne) => ouvrirPdf(`/factures/${f.id}/pdf`).catch((e) => toast.push(toastErreur("La facture PDF n'a pas pu être ouverte", e)))
  const payable = (f: FactureLigne) => f.reste > 0.5 && !(f.dossier.annule && f.nature !== 'penalite')

  const nbFiltres = (du ? 1 : 0) + (au ? 1 : 0)
  const vierge = !q.isLoading && tous === 0 && !actif
  const onglets: Onglet[] = [
    { cle: 'toutes', label: 'Toutes', n: tous, actif: !etat, onClick: () => { setEtat(''); setTri(''); setPage(1) } },
    ...FILTRES.filter((f) => counts[f.v] > 0 || etat === f.v).map((f) => ({ cle: f.v, label: f.l, n: counts[f.v] ?? 0, actif: etat === f.v, onClick: () => { setEtat(etat === f.v ? '' : f.v); setTri(''); setPage(1) } })),
  ]

  const colonnes: Colonne<FactureLigne>[] = [
    {
      cle: 'numero', titre: 'Numéro', align: 'left', mobile: 'cache',
      rendu: (f) => (
        <>
          <span className="block whitespace-nowrap font-semibold tabular-nums text-[var(--ut-navy)] dark:text-[var(--ut-bleu)]">{f.numero}</span>
          <span className="block text-xs text-gray-500 dark:text-gray-400 first-letter:uppercase">{f.nature === 'penalite' ? 'Pénalité' : f.dossier.type || 'Facture'}</span>
        </>
      ),
    },
    {
      cle: 'client', titre: 'Client', mobile: 'titre',
      rendu: (f) => (
        <>
          <span className="block font-semibold text-gray-900 dark:text-gray-100">{f.client?.nom ?? 'Client supprimé'}</span>
          <span className="block text-xs tabular-nums text-gray-500 dark:text-gray-400 md:hidden">{f.numero}{f.dossier.type ? `, ${f.dossier.type}` : ''}</span>
        </>
      ),
    },
    {
      cle: 'date', titre: 'Date', tri: tri === 'ancien' ? 'ancien' : 'recent', sens: tri === 'ancien' ? 'asc' : 'desc',
      rendu: (f) => <span className="whitespace-nowrap">{jour(f.date_facture)}</span>,
    },
    { cle: 'montant', titre: 'Montant', rendu: (f) => <span className="whitespace-nowrap tabular-nums text-gray-900 dark:text-gray-100">{money(f.montant_total)}</span> },
    {
      cle: 'reste', titre: 'Reste', tri: 'reste', sens: 'desc', mobile: 'droite',
      rendu: (f) => f.reste > 0.5
        ? (
          <>
            <span className="block whitespace-nowrap font-semibold tabular-nums text-[var(--ut-orange-texte)]">{money(f.reste)}</span>
            {f.echeancier && (f.echeancier.en_retard.nombre > 0
              ? <span className="block whitespace-nowrap text-xs font-semibold text-red-700 dark:text-red-400">{money(f.echeancier.en_retard.montant)} en retard</span>
              : f.echeancier.prochaine && <span className="block whitespace-nowrap text-xs text-gray-500 dark:text-gray-400">Échéance le {jour(f.echeancier.prochaine.date)}</span>)}
          </>
        )
        : <span className="text-gray-500 dark:text-gray-400">—</span>,
    },
    { cle: 'etat', titre: 'État', rendu: (f) => <EtatPoint etat={f.etat} /> },
  ]
  const actionsLigne = (f: FactureLigne) => (
    <span className="inline-flex items-center gap-1">
      {payable(f) && (
        <Button size="small" variant="outlined" onClick={() => setOuverte({ id: f.id, encaisser: true })} aria-label={`Encaisser ${f.numero}`}
          startIcon={<CreditCard size={15} />} sx={{ minHeight: 32, minWidth: { xs: 36, lg: 64 }, px: { xs: 1, lg: 1.25 }, '& .MuiButton-startIcon': { mr: { xs: 0, lg: 0.75 }, ml: { xs: 0, lg: -0.5 } } }}>
          <span className="hidden lg:inline">Encaisser</span>
        </Button>
      )}
      <ActionsMenu label={`Actions pour ${f.numero}`} items={[
        { label: 'Voir', icon: <Eye size={15} />, onClick: () => setOuverte({ id: f.id }) },
        ...(f.etat !== 'annulee' ? [{ label: 'PDF', icon: <FileDown size={15} />, onClick: () => pdf(f) }] : [{ label: 'Annulée', icon: <Ban size={15} />, onClick: () => setOuverte({ id: f.id }) }]),
        ...(f.etat !== 'annulee' && f.client ? [{ label: 'Envoyer au client', icon: <Send size={15} />, onClick: () => setRelance(f, 'factureEnvoi') }] : []),
        ...(payable(f) && f.client ? [{ label: 'Relancer', icon: <MessageCircle size={15} />, onClick: () => setRelance(f) }] : []),
      ]} />
    </span>
  )

  return (
    <div className="space-y-4">
      <EnteteListe Icone={FileText} titre="Factures" fil={[{ label: 'Tableau de bord', to: '/dashboard' }, { label: 'Factures' }]}
        resume={q.isLoading ? 'Chargement' : <>
          Ce que vos clients vous doivent, et ce qu'ils ont payé
          {t.reste > 0.5 && <>, <span className="font-semibold text-[var(--ut-orange-texte)]">{money(Math.round(t.reste))} à encaisser</span></>}
        </>} />

      {!clientId && !reservationId && nbSans > 0 && (
        <button type="button" onClick={() => (isAdmin ? navigate('/factures/tri') : setAFacturer(true))} className="w-full flex items-center gap-2 rounded-xl border border-amber-200 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/10 px-3 py-2 text-left text-sm text-amber-900 dark:text-amber-100">
          <Receipt size={16} className="shrink-0" /><span className="flex-1">{pluriel(nbSans, 'réservation')} {nbSans > 1 ? 'confirmées' : 'confirmée'} sans facture ({money(sans.data?.montant ?? 0)}), hors du reste à encaisser.</span>
          <span className="inline-flex items-center gap-1 font-semibold whitespace-nowrap">{isAdmin ? 'Trier' : 'Voir'} <ArrowRight size={14} /></span>
        </button>
      )}

      {!vierge && (
        <ChiffresListe chiffres={[
          { label: 'Facturé', valeur: q.isLoading ? '…' : money(Math.round(t.total)) },
          { label: 'Payé', valeur: q.isLoading ? '…' : money(Math.round(t.paye)), ton: textePaye },
          { label: 'Reste à encaisser', valeur: q.isLoading ? '…' : money(Math.round(t.reste)), ton: t.reste > 0.5 ? 'text-[var(--ut-orange-texte)]' : undefined },
        ]} />
      )}

      {q.isError ? <LoadError what="les factures" erreur={q.error} onRetry={() => q.refetch()} /> : (
        <CarteListe titre="Liste des factures" n={q.isLoading ? undefined : p.total ?? 0}
          actions={<>
            <BoutonListe Icone={exporting ? Loader2 : LogoExcel} onClick={exporter} disabled={exporting}>Exporter</BoutonListe>
            <BoutonListe principal Icone={Receipt} onClick={() => setAFacturer(true)}>Facturer</BoutonListe>
          </>}>
          {(clientId || reservationId) && (
            <div className="mb-3 flex flex-wrap gap-2">
              <JetonFiltre labelRetirer="Voir toutes les factures" onRetirer={() => navigate('/factures')}>
                {reservationId ? `Factures de la réservation ${sp.get('ref') ?? `#${reservationId}`}` : `Factures de ${sp.get('client_label') ?? `client #${clientId}`}`}
              </JetonFiltre>
            </div>
          )}
          {vierge ? (
            <VideListe Icone={Receipt} titre="Aucune facture pour le moment." texte="Elles se créent seules quand vous enregistrez une réservation, un visa ou une inscription." />
          ) : <>
            <OngletsListe label="Filtres" onglets={onglets} />
            <BarreListe nbFiltres={nbFiltres} onActualiser={() => q.refetch()} actualisation={q.isFetching && !q.isLoading}
              recherche={<Recherche value={r.saisie} onChange={r.setSaisie} placeholder="Client, téléphone, numéro, dossier" />}
              filtres={<>
                <DateFiltre label="Du" value={du} max={au || undefined} onChange={(v) => { setDu(v); setPage(1) }} />
                <DateFiltre label="Au" value={au} min={du || undefined} onChange={(v) => { setAu(v); setPage(1) }} />
                <ChampChoix label="Trier" value={tri} onChange={(e) => { setTri(e.target.value); setPage(1) }}>
                  <option value="recent">Plus récentes</option><option value="ancien">Plus anciennes</option><option value="reste">Reste à payer</option>
                </ChampChoix>
              </>} />
            {!q.isLoading && rows.length === 0 ? (
              <VideListe Icone={Receipt} titre="Aucune facture ne correspond." texte="Essayez un autre mot, ou retirez des filtres."
                actions={<BoutonListe onClick={effacer}>Effacer les filtres</BoutonListe>} />
            ) : (
              <Tableau label="Factures" colonnes={colonnes} lignes={rows} cleLigne={(f) => f.id} chargement={q.isLoading} attente={q.isFetching && q.isPlaceholderData}
                onLigne={(f) => setOuverte({ id: f.id })} actions={actionsLigne} attenuee={(f) => f.etat === 'annulee'}
                tri={tri} onTri={(c) => { setTri(tri !== c ? c : c === 'recent' ? 'ancien' : c === 'ancien' ? 'recent' : ''); setPage(1) }} />
            )}
            <PiedListe page={p.page} lastPage={p.lastPage} total={p.total ?? 0} perPage={parPage} onPage={setPage} onParPage={(n) => { setParPage(n); setPage(1) }} />
          </>}
        </CarteListe>
      )}

      <Modal open={!!ouverte} onClose={() => setOuverte(null)} title="Facture" widthClass="max-w-2xl" guardUnsaved={false}>{ouverte && <FactureDetails key={`${ouverte.id}${ouverte.encaisser ? 'e' : ''}`} id={ouverte.id} encaisser={ouverte.encaisser} onClose={() => setOuverte(null)} onRelancer={(f, modele) => { setOuverte(null); setRelance(f, modele) }} />}</Modal>
      <Modal open={aFacturer} onClose={() => setAFacturer(false)} title="Réservations sans facture" widthClass="max-w-2xl" guardUnsaved={false}><NonFacturees onClose={() => setAFacturer(false)} onFacture={(f) => { setAFacturer(false); setOuverte({ id: f.id }) }} /></Modal>
      {relance && <MessageFacture facture={relance.f} modele={relance.modele} onClose={() => setRelance(null)} />}
    </div>
  )
}
