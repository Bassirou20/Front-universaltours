// src/features/reservations/ImportReservations.tsx
// Importer des ventes depuis Excel : l'état des ventes de l'agence ou le modèle Hironda.
// On vérifie d'abord (rien n'est écrit), puis on importe. Le même fichier deux fois ne double rien.
import React, { useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation } from '@tanstack/react-query'
import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import { AlertTriangle, ArrowRight, CalendarDays, Check, CheckCircle2, Inbox } from '../../ui/icons'
import { Champ, ChampListe, ErreurFormulaire, PiedFenetre, ZoneFichier } from '../../ui/Champs'
import { SectionFiche, TuileFiche } from '../../ui/Fiche'
import { Etat, type TonEtat } from '../../ui/Liste'
import { api } from '../../lib/axios'
import { money } from '../../lib/helpers'
import { errorMessage, downloadBlob } from '../visas/visaShared'
import { dateFr, pluriel } from '../voyages/voyageShared'
import { useRafraichirArgent } from '../factures/factureShared'
import { LogoExcel } from '../../ui/Logos'

type Ligne = { ligne: number; date: string | null; client: string; voyageur: string | null; type: string; libelle: string; pnr: string | null; total: number | null; indication: string | null; etat: 'nouvelle' | 'connue' | 'corrigee' | 'corbeille' | 'a_verifier' }
type Resultat = {
  format: 'etat' | 'modele'; feuilles: string[]; feuille: string | null; ecrit: boolean; lignes: number
  nouvelles: number; visas?: number; connues: number; corrigees: number; corbeille: number; a_verifier: { ligne: number; client: string; raison: string }[]; apercu: Ligne[]
}
const ETATS: Record<Ligne['etat'], [string, TonEtat]> = {
  nouvelle: ['Nouvelle', 'vert'],
  connue: ['Déjà là', 'gris'],
  corrigee: ['Prix corrigé', 'ciel'],
  corbeille: ['Supprimée', 'gris'],
  a_verifier: ['Pas importée', 'ambre'],
}

export function ImportReservations({ onClose }: { onClose: () => void }) {
  const rafraichir = useRafraichirArgent()
  const [fichier, setFichier] = useState<File | null>(null)
  const [annee, setAnnee] = useState(new Date().getFullYear())
  const [feuille, setFeuille] = useState<string | null>(null)
  const [res, setRes] = useState<Resultat | null>(null)
  const [erreur, setErreur] = useState('')
  const [modele, setModele] = useState(false)

  const envoyer = (ecrire: boolean, f: File, opts: { annee: number; feuille: string | null }) => {
    const d = new FormData()
    d.append('fichier', f); d.append('annee', String(opts.annee))
    if (opts.feuille) d.append('feuille', opts.feuille)
    return api.post(ecrire ? '/reservations/import' : '/reservations/import/verifier', d, { headers: { 'Content-Type': 'multipart/form-data' } }).then((r) => r.data as Resultat)
  }
  const mVerifier = useMutation({
    mutationFn: (o: { f: File; annee: number; feuille: string | null }) => envoyer(false, o.f, o),
    onSuccess: (r) => { setRes(r); setFeuille(r.feuille); setErreur('') },
    onError: (e) => { setRes(null); setErreur(errorMessage(e, "Le fichier n'a pas pu être lu.")) },
  })
  const mImporter = useMutation({
    mutationFn: () => envoyer(true, fichier!, { annee, feuille }),
    onSuccess: (r) => { setRes(r); rafraichir() },
    onError: (e) => setErreur(errorMessage(e, "Les ventes n'ont pas été importées, rien n'a été enregistré.")),
  })
  const verifier = (o: Partial<{ f: File; annee: number; feuille: string | null }> = {}) => {
    const f = o.f ?? fichier
    if (f) mVerifier.mutate({ f, annee: o.annee ?? annee, feuille: o.feuille !== undefined ? o.feuille : feuille })
  }
  const telechargerModele = async () => {
    setModele(true)
    try { downloadBlob((await api.get('/reservations/import/modele', { responseType: 'blob' })).data, 'modele-import-reservations.xlsx') }
    catch (e) { setErreur(errorMessage(e, "Le modèle n'a pas pu être téléchargé.")) } finally { setModele(false) }
  }
  const recommencer = () => { setFichier(null); setRes(null); setFeuille(null); setErreur('') }
  const occupe = mVerifier.isPending || mImporter.isPending

  // Après l'import
  if (res?.ecrit) {
    return (
      <div>
        <div className="space-y-4">
          <div className="flex flex-col items-center gap-1 py-2 text-center">
            <span aria-hidden className="mb-2 inline-flex h-16 w-16 items-center justify-center rounded-full border-4 border-emerald-100 bg-emerald-50 text-emerald-600 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-300">
              <CheckCircle2 size={30} />
            </span>
            <p className="text-lg font-bold text-gray-900 dark:text-gray-100">{pluriel(res.nouvelles, 'vente')} {res.nouvelles > 1 ? 'importées' : 'importée'}</p>
            {(res.visas ?? 0) > 0 && <p className="text-sm text-gray-600 dark:text-gray-300">Dont {pluriel(res.visas ?? 0, 'visa')}, {(res.visas ?? 0) > 1 ? 'rangés' : 'rangé'} dans <Link to="/visas" onClick={onClose} className="font-semibold text-[var(--ut-navy)] hover:underline dark:text-[var(--ut-bleu)]">Demandes de visa</Link>.</p>}
            <p className="text-sm text-gray-600 dark:text-gray-300">{res.connues > 0 ? `${pluriel(res.connues, 'vente')} déjà dans l'application, laissées telles quelles. ` : ''}{res.a_verifier.length > 0 ? `${pluriel(res.a_verifier.length, 'ligne')} à saisir à la main.` : ''}</p>
          </div>
          {res.nouvelles > 0 && (
            <Alert severity="info" sx={{ borderRadius: '10px' }}>
              Les ventes importées sont confirmées, sans facture : indiquez ce qui est payé pour qu'elles entrent dans le reste à encaisser.
            </Alert>
          )}
        </div>
        <PiedFenetre>
          <Button variant="outlined" startIcon={<LogoExcel size={18} />} sx={{ minHeight: 40 }} onClick={recommencer}>Autre fichier</Button>
          {res.nouvelles > 0
            ? <Button variant="contained" component={Link} to="/factures/tri" onClick={onClose} endIcon={<ArrowRight size={18} />} sx={{ minHeight: 40, px: 2.5 }}>Dire ce qui est payé</Button>
            : <Button variant="contained" onClick={onClose} sx={{ minHeight: 40, px: 2.5 }}>Fermer</Button>}
        </PiedFenetre>
      </div>
    )
  }

  const anneeMax = new Date().getFullYear() + 1
  return (
    <div>
      <div className="space-y-4">
        {!res ? (
          <>
            <div className="space-y-1.5 text-sm text-gray-700 dark:text-gray-300">
              <p>Deux fichiers sont reconnus : <strong>votre état des ventes</strong> (colonnes Date, Client Payeur, Itinéraire, Référence Billet, Vente TTC…) ou <strong>le modèle Hironda</strong>.</p>
              <p className="text-gray-600 dark:text-gray-400">Billets, assurances et visas s'importent ; chaque visa devient une demande dans « Demandes de visa ». Rien n'est écrit avant que vous confirmiez, et une vente déjà importée n'est jamais doublée.</p>
            </div>
            <div className="flex flex-wrap items-end justify-between gap-3">
              <Champ label="Année des dates sans année" Icone={CalendarDays} type="number" min={2015} max={anneeMax} className="w-full sm:w-60"
                value={String(annee)} onChange={(v) => setAnnee(Number(v) || new Date().getFullYear())} />
              <Button variant="outlined" onClick={telechargerModele} disabled={modele} sx={{ minHeight: 40 }}
                startIcon={modele ? <CircularProgress size={16} color="inherit" /> : <LogoExcel size={18} />}>Télécharger le modèle</Button>
            </div>
            <ZoneFichier accept=".xlsx,.xls" Icone={LogoExcel} enCours={occupe} label="Fichier Excel des ventes"
              onFichier={(f) => { setFichier(f); setFeuille(null); verifier({ f, feuille: null }) }}
              titre={occupe ? 'Lecture du fichier…' : 'Choisir le fichier Excel'}
              aide={fichier && !occupe ? fichier.name : 'Fichiers .xlsx ou .xls'} />
          </>
        ) : (
          <>
            <div className="flex flex-wrap items-end gap-3">
              <div className="min-w-0 flex-1 basis-48">
                <p className="truncate text-sm font-semibold text-gray-900 dark:text-gray-100">{fichier?.name}</p>
                <p className="text-xs text-gray-500 dark:text-gray-400">{res.format === 'etat' ? 'État des ventes reconnu' : 'Modèle Hironda reconnu'}, {pluriel(res.lignes, 'vente')} lues</p>
              </div>
              {res.feuilles.length > 1 && (
                <ChampListe label="Feuille" className="w-full sm:w-48" value={feuille ?? ''} disabled={occupe} options={res.feuilles}
                  onChange={(v) => { setFeuille(v); verifier({ feuille: v }) }} />
              )}
              <Champ label="Année" type="number" min={2015} max={anneeMax} className="w-28" disabled={occupe}
                value={String(annee)} onChange={(v) => setAnnee(Number(v) || annee)} onBlur={() => verifier()} />
            </div>

            <div className="grid grid-cols-3 gap-2 sm:gap-3" aria-label="Résumé">
              <TuileFiche Icone={CheckCircle2} label="À importer" valeur={res.nouvelles} ton={res.nouvelles ? 'ok' : 'neutre'} />
              <TuileFiche Icone={Inbox} label="Déjà là" valeur={res.connues + res.corbeille} />
              <TuileFiche Icone={AlertTriangle} label="À saisir à la main" valeur={res.a_verifier.length} ton={res.a_verifier.length ? 'alerte' : 'neutre'} />
            </div>
            {res.corrigees > 0 && <Alert severity="info" sx={{ borderRadius: '10px' }}>{pluriel(res.corrigees, 'vente')} importée{res.corrigees > 1 ? 's' : ''} auparavant {res.corrigees > 1 ? 'auront leur' : 'aura son'} prix corrigé d'après le fichier.</Alert>}

            {res.a_verifier.length > 0 && (
              <Alert severity="warning" sx={{ borderRadius: '10px', '& .MuiAlert-message': { width: '100%' } }}>
                <p className="font-semibold">{pluriel(res.a_verifier.length, 'ligne')} ne {res.a_verifier.length > 1 ? 'seront' : 'sera'} pas importée{res.a_verifier.length > 1 ? 's' : ''}</p>
                <ul className="mt-1 max-h-36 space-y-0.5 overflow-y-auto text-xs">
                  {res.a_verifier.map((v, i) => <li key={i}><strong>Ligne {v.ligne}</strong>, {v.client} : {v.raison}</li>)}
                </ul>
              </Alert>
            )}

            <SectionFiche titre="Ventes du fichier" Icone={LogoExcel} sansMarge>
              <ul className="max-h-64 divide-y divide-[#052468]/[0.07] overflow-y-auto text-xs dark:divide-white/[0.07]" aria-label="Ventes du fichier">
                {res.apercu.map((l) => (
                  <li key={l.ligne} className="flex items-start gap-3 px-4 py-2.5">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">{l.client}{l.voyageur ? ` pour ${l.voyageur}` : ''}</p>
                      <p className="text-gray-500 dark:text-gray-400">{[l.date ? dateFr(l.date) : 'date ?', l.libelle, l.pnr].filter(Boolean).join(', ')}</p>
                      {l.type === 'evisa' && l.etat === 'nouvelle' && <p className="font-medium text-[var(--ut-navy)] dark:text-[var(--ut-bleu)]">Ira dans Demandes de visa</p>}
                      {l.indication && <p className="text-gray-500 dark:text-gray-400">Paiement noté : {l.indication}</p>}
                    </div>
                    <div className="shrink-0 space-y-1 text-right">
                      <p className="whitespace-nowrap text-sm font-semibold tabular-nums text-gray-900 dark:text-gray-100">{l.total ? money(l.total) : 'Sans prix'}</p>
                      <Etat ton={ETATS[l.etat][1]}>{ETATS[l.etat][0]}</Etat>
                    </div>
                  </li>
                ))}
              </ul>
            </SectionFiche>
            <p className="text-xs text-gray-500 dark:text-gray-400">Les ventes importées seront confirmées sans facture ; vous direz ensuite ce qui est payé. Les colonnes de paiement du fichier restent de simples indications.</p>
          </>
        )}
        <ErreurFormulaire>{erreur}</ErreurFormulaire>
      </div>

      <PiedFenetre>
        {res && <Button variant="outlined" startIcon={<LogoExcel size={18} />} sx={{ minHeight: 40, mr: { sm: 'auto' } }} onClick={recommencer} disabled={occupe}>Autre fichier</Button>}
        <Button variant="outlined" sx={{ minHeight: 40 }} onClick={onClose} disabled={mImporter.isPending}>{res ? 'Annuler' : 'Fermer'}</Button>
        {res && (
          <Button variant="contained" disabled={occupe || res.nouvelles === 0} onClick={() => mImporter.mutate()} sx={{ minHeight: 40, px: 2.5 }}
            startIcon={mImporter.isPending ? <CircularProgress size={16} color="inherit" /> : <Check size={18} />}>
            {res.nouvelles ? `Importer ${pluriel(res.nouvelles, 'vente')}` : 'Rien de nouveau à importer'}
          </Button>
        )}
      </PiedFenetre>
    </div>
  )
}

export default ImportReservations
