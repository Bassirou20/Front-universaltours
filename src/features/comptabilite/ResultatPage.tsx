// src/features/comptabilite/ResultatPage.tsx
// Compte de résultat de l'agence : ventes, achats, charges et résultat, mois par mois ; la
// clôture des mois vérifiés ; et les prix d'achat qui manquent. Responsables et comptable.
import React, { useMemo, useState } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'
import { Eye, FileDown, Loader2, Lock, RotateCcw, Scale, Tag } from '../../ui/icons'
import { ActionsMenu } from '../../ui/ActionsMenu'
import { BoutonListe, CarteListe, ChampChoix, ChiffresListe, EnteteListe, Etat, OngletsListe, panneau } from '../../ui/Liste'
import { LoadError } from '../../ui/LoadError'
import { LogoExcel } from '../../ui/Logos'
import { Modal } from '../../ui/Modal'
import { Skeleton } from '../../ui/Skeleton'
import { Tableau, type Colonne } from '../../ui/Tableau'
import { useToast } from '../../ui/Toasts'
import { api } from '../../lib/axios'
import { toastErreur } from '../../lib/erreurs'
import { cx, money, nombreFr } from '../../lib/helpers'
import { useRole } from '../../hooks/useRole'
import { useUrlState } from '../../hooks/useUrlState'
import { jour } from '../factures/factureShared'
import { downloadBlob } from '../visas/visaShared'
import { ouvrirPdf, pluriel } from '../voyages/voyageShared'
import { CloturerMois, RouvrirMois } from './Cloture'
import { deMois, lignesDuMois, moisCourt, nomMois, NomMois, type CompteResultat, type LigneCompte, type MoisCompta } from './comptaShared'
import { PrixAchatListe } from './PrixAchatListe'

type Vue = '' | 'achats'
type Periode = { annee: number } | { mois: string }

const montant = (n: number) => (Math.abs(n) < 0.5 ? '-' : nombreFr(n, 0))

/** Le compte de résultat ligne par ligne : mêmes lignes que l'Excel et le PDF. */
function Compte({ lignes, colonnes, label, defile }: { lignes: LigneCompte[]; colonnes: string[]; label: string; /** Mois côte à côte : le libellé et le total restent en vue. */ defile?: boolean }) {
  const n = colonnes.length
  // Sur petit écran, l'année ne montre que son total ; les mois sont dans le tableau du dessus
  const cache = (i: number) => (defile && i < n - 1 ? 'hidden lg:table-cell' : '')
  const fige = 'sticky z-[1] bg-white dark:bg-panel'
  const bord = 'lg:shadow-[-10px_0_10px_-10px_rgba(5,36,104,0.18)]'
  const px = defile ? 'px-1.5' : 'px-1.5 sm:px-3'
  return (
    <div className="overflow-x-auto">
      <table className={cx('w-full border-separate border-spacing-0 tabular-nums', defile ? 'text-[13px]' : 'text-[13px] sm:text-sm')} aria-label={label}>
        <thead>
          <tr className="text-[13px] font-semibold text-[var(--ut-navy)] dark:text-gray-200">
            <th scope="col" className={cx('border-b border-[#052468]/10 py-2 text-left dark:border-white/10', px, defile && cx(fige, 'left-0'))}><span className="sr-only">Ligne</span></th>
            {colonnes.map((c, i) => <th key={c} scope="col" className={cx('border-b border-[#052468]/10 py-2 text-right dark:border-white/10', defile ? 'whitespace-nowrap' : 'align-bottom sm:whitespace-nowrap', px, cache(i), defile && i === n - 1 && cx(fige, bord, '-right-px !pr-3'))}>{c}</th>)}
          </tr>
        </thead>
        <tbody>
          {lignes.map((l) => {
            const fort = l.genre === 'total' || l.genre === 'resultat'
            const fond = l.genre === 'resultat' ? 'bg-[#E9EEFB] dark:bg-[#1c2a4a]' : ''
            return (
              <tr key={l.cle}>
                <th scope={l.genre === 'section' ? 'rowgroup' : 'row'} className={cx(px, 'text-left', l.genre === 'section' ? 'pb-1 pt-4 font-bold text-[var(--ut-navy)] dark:text-[var(--ut-bleu)]' : 'py-1.5',
                  l.genre === 'ligne' && (defile ? '!pl-3.5' : '!pl-3.5 sm:!pl-5'), l.genre === 'ligne' && 'font-normal text-gray-700 dark:text-gray-200', fort && 'border-t border-[#052468]/15 font-bold text-gray-900 dark:border-white/15 dark:text-white',
                  defile && cx('sticky left-0 z-[1] min-w-[12rem]', fond || 'bg-white dark:bg-panel'), !defile && fond)}>{l.label}</th>
                {colonnes.map((c, i) => {
                  const v = l.valeurs[i]
                  return (
                    <td key={c} className={cx('whitespace-nowrap text-right', px, l.genre !== 'section' && 'py-1.5', cache(i), fond,
                      fort ? 'border-t border-[#052468]/15 font-bold text-gray-900 dark:border-white/15 dark:text-white' : 'text-gray-700 dark:text-gray-200',
                      defile && i === n - 1 && cx('sticky -right-px z-[1] !pr-3 font-semibold', bord, fond || 'bg-white dark:bg-panel'),
                      l.genre === 'resultat' && v < -0.5 && '!text-red-700 dark:!text-red-400')}>
                      {l.genre === 'section' ? null : montant(v ?? 0)}
                    </td>
                  )
                })}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

function EtatMois({ m }: { m: MoisCompta }) {
  if (m.en_cours) return <Etat ton="gris">En cours</Etat>
  if (!m.cloture) {
    return (
      <span className="flex min-w-0 flex-col items-start md:items-center">
        <Etat ton="ambre">{m.rouvert ? 'Rouvert' : 'Ouvert'}</Etat>
        {m.rouvert?.motif && <span className="max-w-full break-words text-left text-xs md:max-w-[14rem] md:truncate text-gray-500 dark:text-gray-400" title={m.rouvert.motif}>{m.rouvert.motif}</span>}
      </span>
    )
  }
  return (
    <span className="flex min-w-0 flex-col items-start md:items-center">
      <Etat ton="vert">Clôturé</Etat>
      <span className="max-w-full break-words text-left text-xs text-gray-500 dark:text-gray-400 md:text-center">{jour(m.cloture.le)}{m.cloture.par ? `, ${m.cloture.par}` : ''}</span>
    </span>
  )
}

export default function ResultatPage() {
  const { peutFinances } = useRole()
  if (!peutFinances) {
    return (
      <div className={cx(panneau, 'px-6 py-14 text-center')}>
        <h1 className="text-base font-bold text-gray-900 dark:text-white">Le compte de résultat est réservé aux responsables et au comptable</h1>
        <p className="mx-auto mt-1 max-w-md text-sm text-gray-600 dark:text-gray-400">Il montre les achats et le bénéfice de l'agence. Demandez à un responsable s'il vous faut un chiffre.</p>
      </div>
    )
  }
  return <Resultat />
}

function Resultat() {
  const toast = useToast()
  const { isAdmin } = useRole()
  const [vue, setVue] = useUrlState<Vue>('vue', '')
  const [anneeTexte, setAnnee] = useUrlState('annee', '')
  const [moisFiltre, setMoisFiltre] = useUrlState('mois', '')
  const [fenetre, setFenetre] = useState<{ quoi: 'voir' | 'cloturer' | 'rouvrir'; mois: string } | null>(null)
  const [prepare, setPrepare] = useState(false)
  const annee = Number(anneeTexte) || Number(moisFiltre.slice(0, 4)) || new Date().getFullYear()

  const q = useQuery({
    queryKey: ['rapports', 'compte-resultat', annee],
    queryFn: async () => (await api.get('/rapports/compte-resultat', { params: { annee } })).data as CompteResultat,
    placeholderData: keepPreviousData,
    staleTime: 0, // une vente ou une dépense a pu changer
  })
  const d = q.data
  const chargement = q.isLoading
  const t = d?.total
  const annees = d?.annees ?? [annee]
  // Les mois d'avant la première vente n'apportent rien
  const mois = useMemo(() => (d?.mois ?? []).filter((m) => !m.avant_debut || m.nombre > 0 || m.cloture), [d])
  const debut = d ? Math.max(0, d.mois.findIndex((m) => !m.avant_debut || m.nombre > 0)) : 0
  // Une vente d'un mois clôturé ne se complète plus : elle ne compte pas dans ce qui reste à faire
  const aCompleter = (d?.mois ?? []).reduce((n, m) => n + (m.cloture ? 0 : m.sans_prix_achat), 0)
  const choisi = fenetre ? d?.mois.find((m) => m.mois === fenetre.mois) : undefined
  const changes = mois.filter((m) => m.cloture?.a_change)

  const excel = async (p: Periode) => {
    setPrepare(true)
    try {
      const res = await api.get('/rapports/compte-resultat/excel', { params: p, responseType: 'blob' })
      downloadBlob(res.data, `Compte de résultat - ${'mois' in p ? p.mois : p.annee}.xlsx`)
    } catch (e) { toast.push(toastErreur("Le fichier Excel n'a pas pu être préparé", e)) } finally { setPrepare(false) }
  }
  const pdf = (p: Periode) => ouvrirPdf(`/rapports/compte-resultat/pdf?${'mois' in p ? `mois=${p.mois}` : `annee=${p.annee}`}`, undefined, 'Compte de résultat')
    .catch((e) => toast.push(toastErreur("Le PDF n'a pas pu être préparé", e)))
  const versPrixAchat = (m: string) => { setFenetre(null); setVue('achats'); setMoisFiltre(m) }

  const colonnes: Colonne<MoisCompta>[] = [
    {
      cle: 'mois', titre: 'Mois', align: 'left', mobile: 'titre',
      rendu: (m) => (
        <>
          <span className="block font-semibold text-gray-900 dark:text-gray-100">{NomMois(m.mois)}</span>
          {m.sans_prix_achat > 0 && !m.cloture && (
            <button type="button" onClick={() => versPrixAchat(m.mois)} className="text-xs font-medium text-[var(--ut-orange-texte)] hover:underline">{pluriel(m.sans_prix_achat, 'vente')} sans prix d'achat</button>
          )}
        </>
      ),
    },
    { cle: 'ventes', titre: 'Ventes', align: 'right', rendu: (m) => <span className="whitespace-nowrap tabular-nums">{money(m.ventes)}</span> },
    { cle: 'achats', titre: 'Achats', align: 'right', rendu: (m) => <span className="whitespace-nowrap tabular-nums">{money(m.achats)}</span> },
    { cle: 'charges', titre: 'Charges', align: 'right', rendu: (m) => <span className="whitespace-nowrap tabular-nums">{money(m.charges)}</span> },
    {
      cle: 'resultat', titre: 'Résultat', align: 'right', mobile: 'droite',
      rendu: (m) => <span className={cx('whitespace-nowrap font-semibold tabular-nums', m.resultat < -0.5 ? 'text-red-700 dark:text-red-400' : 'text-emerald-700 dark:text-emerald-300')}>{money(m.resultat)}</span>,
    },
    { cle: 'etat', titre: 'État', rendu: (m) => <EtatMois m={m} /> },
  ]
  const actions = (m: MoisCompta) => (
    <ActionsMenu label={`Actions ${deMois(m.mois)}`} items={[
      { label: 'Voir le détail', icon: <Eye size={15} />, onClick: () => setFenetre({ quoi: 'voir', mois: m.mois }) },
      { label: 'PDF', icon: <FileDown size={15} />, onClick: () => { void pdf({ mois: m.mois }) } },
      { label: 'Excel', icon: <LogoExcel />, onClick: () => { void excel({ mois: m.mois }) } },
      ...(!m.cloture && !m.en_cours ? [{ label: 'Clôturer le mois', icon: <Lock size={15} />, onClick: () => setFenetre({ quoi: 'cloturer', mois: m.mois }) }] : []),
      ...(m.cloture && isAdmin ? [{ label: 'Rouvrir le mois', icon: <RotateCcw size={15} />, onClick: () => setFenetre({ quoi: 'rouvrir', mois: m.mois }) }] : []),
    ]} />
  )

  const choixAnnee = annees.length > 1 ? (
    <ChampChoix label="Année" value={String(annee)} largeur={120} onChange={(e) => setAnnee(e.target.value)}>
      {annees.map((a) => <option key={a} value={a}>{a}</option>)}
    </ChampChoix>
  ) : null

  return (
    <div className="space-y-4">
      <EnteteListe Icone={Scale} titre="Compte de résultat" fil={[{ label: 'Tableau de bord', to: '/dashboard' }, { label: 'Compte de résultat' }]}
        resume="Ce que l'agence vend, ce que ça lui coûte et ce qu'il reste" />
      <OngletsListe label="Compte de résultat ou prix d'achat" onglets={[
        { cle: 'resultat', label: 'Résultat', actif: vue === '', onClick: () => { setVue(''); setMoisFiltre('') } },
        { cle: 'achats', label: "Prix d'achat à compléter", n: aCompleter > 0 ? aCompleter : undefined, actif: vue === 'achats', onClick: () => setVue('achats') },
      ]} />

      {vue === 'achats' ? <PrixAchatListe annee={annee} annees={annees} setAnnee={setAnnee} mois={moisFiltre} setMois={setMoisFiltre} />
        : q.isError ? <LoadError what="le compte de résultat" erreur={q.error} onRetry={() => q.refetch()} /> : (
          <>
            {chargement || !t ? <Skeleton className="h-16 w-full" /> : (
              <ChiffresListe chiffres={[
                { label: `Ventes ${annee}`, valeur: money(t.ventes) },
                { label: 'Achats', valeur: money(t.achats) },
                { label: 'Charges', valeur: money(t.charges) },
                { label: t.resultat < 0 ? 'Résultat (perte)' : 'Résultat (bénéfice)', valeur: money(t.resultat), ton: t.resultat < 0 ? 'text-red-700 dark:text-red-400' : 'text-emerald-700 dark:text-emerald-300' },
              ]} />
            )}

            {!!t && t.sans_prix_achat > 0 && (
              <Alert severity="warning"
                sx={{ borderRadius: '10px', alignItems: 'center', flexWrap: { xs: 'wrap', sm: 'nowrap' }, '& .MuiAlert-message': { flex: '1 1 0' }, '& .MuiAlert-action': { width: { xs: '100%', sm: 'auto' }, pl: { xs: 3.5, sm: 2 }, pt: { xs: 0, sm: 0.5 } } }}
                action={aCompleter > 0 && <Button color="inherit" size="small" startIcon={<Tag size={16} />} onClick={() => setVue('achats')}>Compléter</Button>}>
                {pluriel(t.sans_prix_achat, 'vente')} sans prix d'achat ({money(t.montant_sans_prix)}) : leur bénéfice est compté à zéro. Le résultat réel est donc sans doute plus élevé.
              </Alert>
            )}
            {!!t && t.achats_sans_vente > 0 && (
              <Alert severity="info" sx={{ borderRadius: '10px' }}>
                {t.achats_sans_vente > 1 ? `${t.achats_sans_vente} achats de billets ou d'hôtels ne sont reliés` : "1 achat de billet ou d'hôtel n'est relié"} à aucune vente. Si le prix d'achat est déjà dans la vente, il compte deux fois :
                ouvrez la dépense et choisissez la vente concernée.
              </Alert>
            )}
            {changes.length > 0 && (
              <Alert severity="warning" sx={{ borderRadius: '10px' }}>
                Les chiffres ont changé depuis la clôture : {changes.map((m) => nomMois(m.mois)).join(', ')}. Rouvrez puis clôturez à nouveau pour garder les bons.
              </Alert>
            )}

            <CarteListe titre={`Mois par mois, ${annee}`} actions={choixAnnee}>
              <Tableau label={`Résultat par mois, ${annee}`} colonnes={colonnes} lignes={[...mois].reverse()} cleLigne={(m) => m.mois} chargement={chargement}
                attente={q.isFetching && q.isPlaceholderData} nbSquelette={6} onLigne={(m) => setFenetre({ quoi: 'voir', mois: m.mois })} actions={actions} />
            </CarteListe>

            <CarteListe titre={`Détail de l'année ${annee}`} actions={<div className="flex w-full gap-2 [&>*]:flex-1 sm:w-auto sm:[&>*]:flex-none">
              <BoutonListe Icone={FileDown} onClick={() => { void pdf({ annee }) }} disabled={chargement}>PDF</BoutonListe>
              <BoutonListe Icone={prepare ? Loader2 : LogoExcel} onClick={() => { void excel({ annee }) }} disabled={prepare || chargement}>Excel</BoutonListe>
            </div>}>
              {chargement || !d ? <Skeleton className="h-64 w-full" />
                : <Compte defile label={`Compte de résultat ${annee}`} lignes={d.lignes.map((l) => ({ ...l, valeurs: l.valeurs.filter((_, i) => i >= debut) }))} colonnes={[...d.mois.slice(debut).map((m) => moisCourt(m.mois)), 'Total']} />}
              <p className="px-1 pt-3 text-[13px] text-gray-500 dark:text-gray-400">
                Montants en XOF. Les ventes comptent au mois où elles sont enregistrées, avec leur prix d'achat ; les dépenses à leur date, payées ou à régler. Ce compte ne comprend que ce qui est enregistré dans Hironda.
              </p>
            </CarteListe>
          </>
        )}

      <Modal open={fenetre?.quoi === 'voir' && !!choisi} onClose={() => setFenetre(null)} title={choisi ? `Résultat ${deMois(choisi.mois)}` : ''} widthClass="max-w-2xl">
        {choisi && d && (() => {
          const rang = d.mois.findIndex((m) => m.mois === choisi.mois)
          return (
            <>
              <Compte label={`Compte de résultat, ${nomMois(choisi.mois)}`} lignes={lignesDuMois(d.lignes, rang)} colonnes={rang > 0 ? [NomMois(choisi.mois), 'Depuis janvier'] : [NomMois(choisi.mois)]} />
              <div className="ut-pied-form">
                <Button variant="outlined" startIcon={<FileDown size={18} />} onClick={() => { void pdf({ mois: choisi.mois }) }} sx={{ minHeight: 40 }}>PDF</Button>
                <Button variant="outlined" startIcon={<LogoExcel />} disabled={prepare} onClick={() => { void excel({ mois: choisi.mois }) }} sx={{ minHeight: 40 }}>Excel</Button>
                {!choisi.cloture && !choisi.en_cours && <Button variant="contained" startIcon={<Lock size={18} />} onClick={() => setFenetre({ quoi: 'cloturer', mois: choisi.mois })} sx={{ minHeight: 40 }}>Clôturer</Button>}
              </div>
            </>
          )
        })()}
      </Modal>
      <Modal open={fenetre?.quoi === 'cloturer' && !!choisi} onClose={() => setFenetre(null)} title={choisi ? `Clôturer ${nomMois(choisi.mois)}` : ''} widthClass="max-w-lg">
        {choisi && <CloturerMois m={choisi} onClose={() => setFenetre(null)} onPrixAchat={() => versPrixAchat(choisi.mois)} />}
      </Modal>
      <Modal open={fenetre?.quoi === 'rouvrir' && !!choisi} onClose={() => setFenetre(null)} title={choisi ? `Rouvrir ${nomMois(choisi.mois)}` : ''} widthClass="max-w-lg">
        {choisi && <RouvrirMois m={choisi} onClose={() => setFenetre(null)} />}
      </Modal>
    </div>
  )
}
