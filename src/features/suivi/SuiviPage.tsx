// src/features/suivi/SuiviPage.tsx
// Page ouverte par le CLIENT d'une agence avec son lien personnel (sans compte).
// Une fiche de suivi soignée, à la couleur de l'agence : en tête le voyage, son départ et
// ce qui reste à régler ; puis chaque prestation, l'argent, les documents et le contact.
// Sur téléphone tout se suit en une colonne ; sur ordinateur, l'argent passe à droite.
import React, { useRef, useState } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { API_BASE } from '../../lib/axios'
import { money } from '../../lib/helpers'
import logoHironda from '../../assets/brand/hironda-mark.png'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import { Champ } from '../../ui/Champs'
import {
  AlertCircle, Briefcase, CalendarDays, Car, Check, CheckCircle2, Clock, Compass, Copy, Download, FileText, Hotel, Lock, Mail,
  MapPin, Phone, Plane, Receipt, Send, Shield, Stamp, Ticket, Upload, Wallet, type IconComponent,
} from '../../ui/icons'
import { CadrePublic, Contact, couleurSure, dateFr, http, Indisponible, messageErreur, type AgencePublique } from './pagePublique'

type Etat = 'recue' | 'verification' | 'refusee' | 'manquante'
type Piece = { type: string; libelle: string; etat: Etat; motif: string | null }
type Agence = AgencePublique & { moyens: { label: string; valeur: string }[] }
type Etapes = { courante: number; total: number; libelle: string; libelles: string[] }
type EtatPieces = { demandeurs: { id: number; nom: string; pieces: Piece[] }[]; total: number; recues: number; ouvert: boolean }
type Element = {
  type: 'reservation' | 'visa' | 'inscription'; id: number; reference: string; nature: string; titre: string; sous_titre: string | null
  annule: boolean; etapes: Etapes | null; details: { label: string; valeur: string }[]; pieces: EtatPieces | null; date: string | null
}
type EtatEcheance = 'payee' | 'partielle' | 'a_venir' | 'en_retard'
type Suivi = {
  agence: Agence | null
  type: string; nature?: string; reference: string | null; client: string; titre: string; sous_titre: string | null; annule: boolean
  /** Premier jour du voyage (AAAA-MM-JJ) */
  depart?: string | null
  etapes: Etapes | null
  details: { label: string; valeur: string }[]
  pieces: EtatPieces | null
  /** Lien d'un dossier : chacun de ses achats. */
  elements?: Element[] | null
  /** Achat réglé avec la facture de son dossier. */
  facture_dossier?: { numero: string; reference: string | null } | null
  echeances?: { date: string; libelle: string | null; montant: number; reste: number; etat: EtatEcheance; facture: string }[]
  reglement: { total: number; paye: number; reste: number }
  paiements: { id: number; montant: number; date: string | null; mode: string }[]
  justificatifs: { id: number; nom: string | null; montant: number | null; statut: 'en_verification' | 'valide' | 'refuse'; motif: string | null; date: string }[]
  documents: { kind: 'document' | 'facture'; id: number; libelle: string }[]
  peut_envoyer: boolean
  expire_le: string
}

const MAX_OCTETS = 10 * 1024 * 1024
const ACCEPT = 'image/jpeg,image/png,application/pdf'

export default function SuiviPage() {
  const { token = '' } = useParams()
  const [sp] = useSearchParams()
  const apercu = sp.get('apercu') === '1'
  const qc = useQueryClient()
  const cle = ['suivi-public', token]

  const q = useQuery<Suivi>({
    queryKey: cle,
    queryFn: async () => (await http.get(`/suivi/${token}`, { params: apercu ? { apercu: 1 } : {} })).data,
    retry: (n, e: any) => n < 2 && !e?.response,
    staleTime: 60_000,
  })
  const s = q.data
  const agence: Agence | null = s?.agence ?? (q.error as any)?.response?.data?.agence ?? null
  const couleur = couleurSure(agence?.couleur)

  const maj = (next: Suivi) => qc.setQueryData(cle, next)

  return (
    <CadrePublic agence={agence} titre={s?.reference} chargement={q.isLoading ? 'Chargement de votre dossier' : null} large={!q.isError}>
      {q.isError ? (
        <Indisponible erreur={q.error} agence={agence} quoi="Le dossier" reessayer={() => q.refetch()} />
      ) : s ? (
        <Contenu s={s} agence={agence} token={token} couleur={couleur} maj={maj} apercu={apercu} />
      ) : null}
    </CadrePublic>
  )
}

// ─── Contenu ─────────────────────────────────────────────────────────────────

function Contenu({ s, agence, token, couleur, maj, apercu }: { s: Suivi; agence: Agence | null; token: string; couleur: string; maj: (n: Suivi) => void; apercu: boolean }) {
  const fichier = (d: Suivi['documents'][number]) =>
    `${API_BASE}/suivi/${token}/${d.kind === 'facture' ? `factures/${d.id}/pdf` : `documents/${d.id}`}`
  const recus = s.paiements.map((p) => ({ p, url: `${API_BASE}/suivi/${token}/paiements/${p.id}/recu` }))
  const elements = s.elements ?? []
  const dossier = s.elements != null

  return (
    <>
      {apercu && <p className="bg-[#111827] px-5 py-2 text-center text-xs text-white">Aperçu : voici ce que voit votre client. Les envois sont désactivés.</p>}
      <Bandeau agence={agence} reference={s.reference} />

      <main className="mx-auto w-full max-w-5xl flex-1 space-y-4 px-3 py-4 sm:space-y-5 sm:px-6 sm:py-7">
        <Resume s={s} couleur={couleur} />

        <div className="grid items-start gap-4 sm:gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
          <div className="min-w-0 space-y-4 sm:space-y-5">
            {dossier ? (
              <Carte titre="Vos prestations" droite={`${elements.filter((e) => !e.annule).length} au total`} Icone={Briefcase} couleur={couleur}>
                <ul className="space-y-3">
                  {elements.map((e) => (
                    <li key={`${e.type}-${e.id}`}>
                      <Prestation e={e} couleur={couleur} peutEnvoyer={s.peut_envoyer} token={token} maj={maj} bloque={apercu} />
                    </li>
                  ))}
                </ul>
              </Carte>
            ) : (
              <Carte titre={`Votre ${(s.nature ?? 'dossier').toLowerCase()}`} droite={s.reference ?? undefined} Icone={iconeDe(s.nature ?? s.type)} couleur={couleur}>
                {s.annule ? <Annule /> : s.etapes && <Progression etapes={s.etapes} couleur={couleur} />}
                {s.details.length > 0 && <Details lignes={s.details} className={s.etapes || s.annule ? 'mt-5' : ''} />}
              </Carte>
            )}

            {s.pieces && !s.annule && (
              <Carte titre="Pièces justificatives" Icone={FileText} couleur={couleur}>
                <Pieces p={s.pieces} peutEnvoyer={s.peut_envoyer} token={token} maj={maj} bloque={apercu} couleur={couleur} />
              </Carte>
            )}
          </div>

          <aside className="min-w-0 space-y-4 sm:space-y-5 lg:sticky lg:top-[5.25rem]">
            <Reglement s={s} agence={agence} token={token} couleur={couleur} maj={maj} recus={recus} bloque={apercu} />

            {s.documents.length > 0 && (
              <Carte titre="Vos documents" droite={String(s.documents.length)} Icone={FileText} couleur={couleur}>
                <ul className="-mx-1 divide-y divide-[#eef0f3]">
                  {s.documents.map((d) => (
                    <li key={`${d.kind}-${d.id}`}>
                      <a href={fichier(d)} target="_blank" rel="noopener noreferrer"
                        className="group flex items-center gap-3 rounded-lg px-1 py-2.5 hover:bg-[#f7f8fa] focus-visible:outline focus-visible:outline-2" style={{ outlineColor: couleur }}>
                        <Pastille couleur={couleur}>{d.kind === 'facture' ? <Receipt size={18} /> : <FileText size={18} />}</Pastille>
                        <span className="min-w-0 flex-1 break-words font-medium">{d.libelle}</span>
                        <Download size={18} className="shrink-0 text-[#9ca3af] group-hover:text-current"  aria-hidden="true" />
                        <span className="sr-only">Ouvrir</span>
                      </a>
                    </li>
                  ))}
                </ul>
              </Carte>
            )}

            <VotreAgence agence={agence} reference={s.reference} couleur={couleur} />
          </aside>
        </div>
      </main>

      <footer className="mx-auto w-full max-w-5xl px-4 pb-8 pt-2 sm:px-6">
        <p className="flex items-center justify-center gap-1.5 text-center text-xs text-[#6b7280]">
          <Lock size={14} aria-hidden="true" />
          <span>Lien personnel, ne le partagez pas. Valable jusqu'au {dateFr(s.expire_le)}.</span>
        </p>
      </footer>
    </>
  )
}

// ─── En-tête et résumé ───────────────────────────────────────────────────────

function Bandeau({ agence, reference }: { agence: AgencePublique | null; reference: string | null }) {
  const [casse, setCasse] = useState(false)
  return (
    <header className="sticky top-0 z-10 border-b border-[#e6e9ef] bg-white/95 backdrop-blur">
      <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          {/* Tant que l'agence n'a pas mis son logo : celui de Hironda, à côté de son nom */}
          {agence && !casse
            ? <img src={agence.logo_url || logoHironda} alt="" onError={() => setCasse(true)} className="h-10 max-w-[8rem] object-contain" />
            : <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-xs font-semibold text-white" style={{ background: couleurSure(agence?.couleur) }} aria-hidden="true">{(agence?.nom ?? '').split(/\s+/).map((m) => m[0]).join('').slice(0, 2).toUpperCase()}</span>}
          <div className="min-w-0">
            <p className="truncate font-semibold leading-tight">{agence?.nom}</p>
            <p className="truncate text-xs text-[#6b7280]">Suivi de votre dossier</p>
          </div>
        </div>
        {reference && <span className="hidden shrink-0 rounded-full border border-[#e6e9ef] bg-[#f7f8fa] px-2.5 py-1 font-mono text-[11px] text-[#4b5563] sm:inline">{reference}</span>}
      </div>
    </header>
  )
}

function Resume({ s, couleur }: { s: Suivi; couleur: string }) {
  const { total, paye, reste } = s.reglement
  const regle = total > 0 && reste <= 0
  const etat = s.annule ? 'Annulé' : regle ? 'Réglé' : s.etapes ? s.etapes.libelle : 'En cours'
  const actifs = (s.elements ?? []).filter((e) => !e.annule).length

  return (
    <section className="overflow-hidden rounded-2xl bg-white shadow-[0_1px_3px_rgba(16,24,40,0.06)] ring-1 ring-[#e6e9ef]">
      <div className="relative px-5 pb-6 pt-5 text-white sm:px-8 sm:pb-8 sm:pt-7" style={{ background: `linear-gradient(135deg, ${couleur} 0%, ${assombrir(couleur, 0.35)} 100%)` }}>
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-xs font-medium ring-1 ring-white/25">{s.nature ?? 'Dossier'}{s.reference ? <span className="sm:hidden"> {s.reference}</span> : null}</span>
          <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${s.annule ? 'bg-white/90 text-[#991b1b]' : 'bg-white text-[#111827]'}`}>
            {s.annule ? <AlertCircle size={14} aria-hidden="true" /> : regle ? <CheckCircle2 size={14} aria-hidden="true" /> : <Clock size={14} aria-hidden="true" />}
            {etat}
          </span>
        </div>
        {s.client && <p className="mt-4 text-[13px] text-white/85">Bonjour {s.client},</p>}
        <h1 className="mt-0.5 text-[22px] font-bold leading-tight sm:text-3xl">{s.titre}</h1>
        {/* Date et nombre de prestations sont déjà dans les chiffres ; le visa garde son type et ses demandeurs */}
        {s.sous_titre && s.type === 'visa' && <p className="mt-1 text-white/90">{s.sous_titre}</p>}
      </div>

      <dl className="grid grid-cols-3 divide-x divide-[#eef0f3]">
        <Chiffre Icone={CalendarDays} couleur={couleur} label="Départ"
          valeur={s.depart ? dateCourte(s.depart) : 'À préciser'} aide={s.depart && !s.annule ? compteARebours(s.depart) : null} aideToujours />
        {s.elements != null
          ? <Chiffre Icone={Briefcase} couleur={couleur} label="Prestations" valeur={String(actifs)} aide={actifs > 1 ? 'réunies dans ce dossier' : 'dans ce dossier'} />
          : <Chiffre Icone={Ticket} couleur={couleur} label="Avancement" valeur={s.annule ? 'Annulé' : s.etapes ? `Étape ${s.etapes.courante} sur ${s.etapes.total}` : 'En cours'} />}
        <Chiffre Icone={Wallet} couleur={couleur} label={reste > 0 ? 'Reste à régler' : 'Règlement'}
          valeur={total <= 0 && paye <= 0 ? 'Aucun montant' : reste > 0 ? money(reste) : 'Tout est réglé'}
          aide={total > 0 ? `Total ${money(total)}` : null} fort={reste > 0 && !s.annule} valeurCourte={reste > 0 ? undefined : 'Réglé'} />
      </dl>
    </section>
  )
}

function Chiffre({ Icone, couleur, label, valeur, valeurCourte, aide, aideToujours, fort }: {
  Icone: IconComponent; couleur: string; label: string; valeur: string
  /** Sur téléphone, à la place de la valeur (« Réglé » plutôt que « Tout est réglé ») */
  valeurCourte?: string
  aide?: string | null
  /** Sur téléphone aussi (le compte à rebours) ; sinon seulement sur grand écran */
  aideToujours?: boolean
  fort?: boolean
}) {
  return (
    <div className="flex min-w-0 items-center gap-3 px-3 py-3 sm:px-6 sm:py-4">
      <span className="hidden sm:flex"><Pastille couleur={couleur}><Icone size={18} /></Pastille></span>
      <div className="min-w-0">
        <dt className="text-[11px] text-[#6b7280] sm:text-xs">{label}</dt>
        <dd className={`font-semibold leading-snug tabular-nums text-[13px] sm:truncate sm:text-[15px] ${fort ? 'text-[#b45309]' : ''}`}>
          {valeurCourte ? <><span className="sm:hidden">{valeurCourte}</span><span className="hidden sm:inline">{valeur}</span></> : valeur}
        </dd>
        {aide && <dd className={`truncate text-[11px] text-[#6b7280] sm:text-xs ${aideToujours ? '' : 'hidden sm:block'}`}>{aide}</dd>}
      </div>
    </div>
  )
}

// ─── Prestations ─────────────────────────────────────────────────────────────

function Prestation({ e, couleur, peutEnvoyer, token, maj, bloque }: {
  e: Element; couleur: string; peutEnvoyer: boolean; token: string; maj: (n: Suivi) => void; bloque: boolean
}) {
  const Icone = iconeDe(e.nature)
  return (
    <article className={`rounded-xl border border-[#e6e9ef] p-4 ${e.annule ? 'bg-[#fafafa]' : 'bg-white'}`}>
      <div className="flex items-start gap-3">
        <Pastille couleur={e.annule ? '#9ca3af' : couleur} grande><Icone size={20} /></Pastille>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3">
            <p className="text-xs font-medium uppercase tracking-wide text-[#6b7280]">{e.nature}</p>
            <p className="font-mono text-[11px] text-[#9ca3af]">{e.reference}</p>
          </div>
          <h3 className={`mt-0.5 font-semibold leading-snug ${e.annule ? 'text-[#6b7280] line-through' : 'text-[15px]'}`}>{e.titre}</h3>
          {e.sous_titre && <p className="text-[13px] text-[#4b5563]">{e.sous_titre}</p>}
        </div>
      </div>
      {e.annule ? <div className="mt-3"><Annule court /></div> : e.etapes && <Progression etapes={e.etapes} couleur={couleur} />}
      {!e.annule && e.details.length > 0 && <Details lignes={e.details} className="mt-4" />}
      {e.pieces && !e.annule && (
        <div className="-mx-2 mt-4 rounded-lg bg-[#f7f8fa] p-2 sm:mx-0 sm:p-3">
          <Pieces p={e.pieces} visaId={e.id} peutEnvoyer={peutEnvoyer} token={token} maj={maj} bloque={bloque} couleur={couleur} imbrique />
        </div>
      )}
    </article>
  )
}

function Progression({ etapes, couleur }: { etapes: Etapes; couleur: string }) {
  const suivante = etapes.courante < etapes.total ? etapes.libelles[etapes.courante] : null
  return (
    <div className="mt-4">
      <ol className="flex items-center" aria-label={`Étape ${etapes.courante} sur ${etapes.total} : ${etapes.libelle}`}>
        {etapes.libelles.map((l, i) => {
          const n = i + 1
          const faite = n < etapes.courante || (n === etapes.courante && n === etapes.total)
          const courante = n === etapes.courante && !faite
          return (
            <li key={l} className={`flex items-center ${i < etapes.total - 1 ? 'flex-1' : ''}`} title={l}>
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold"
                style={faite ? { background: couleur, color: '#fff' } : courante ? { boxShadow: `inset 0 0 0 2px ${couleur}`, color: couleur, background: '#fff' } : { background: '#eef0f3', color: '#9ca3af' }}>
                {faite ? <Check size={14} /> : n}
              </span>
              {i < etapes.total - 1 && <span className="mx-1 h-[2px] flex-1 rounded-full" style={{ background: n < etapes.courante ? couleur : '#e5e7eb' }} />}
            </li>
          )
        })}
      </ol>
      <p className="mt-2.5 font-semibold">{etapes.libelle}</p>
      <p className="text-xs text-[#6b7280]">
        Étape {etapes.courante} sur {etapes.total}{suivante ? `. Prochaine étape : ${suivante.charAt(0).toLowerCase()}${suivante.slice(1)}.` : '.'}
      </p>
    </div>
  )
}

function Details({ lignes, className }: { lignes: { label: string; valeur: string }[]; className?: string }) {
  return (
    <dl className={`grid grid-cols-1 gap-x-6 gap-y-2 sm:grid-cols-2 sm:gap-y-3 ${className ?? ''}`}>
      {lignes.map((d) => (
        <div key={d.label} className="flex min-w-0 items-baseline justify-between gap-4 sm:block">
          <dt className="shrink-0 text-xs text-[#6b7280]">{d.label}</dt>
          <dd className="min-w-0 break-words text-right font-medium sm:text-left">{d.valeur}</dd>
        </div>
      ))}
    </dl>
  )
}

function Annule({ court }: { court?: boolean }) {
  return (
    <p className="flex items-center gap-2 rounded-lg border border-[#fecaca] bg-[#fef2f2] px-3 py-2 text-[13px] font-medium text-[#991b1b]">
      <AlertCircle size={16} aria-hidden="true" />{court ? 'Annulé.' : 'Ce dossier est annulé.'}
    </p>
  )
}

// ─── Règlement ───────────────────────────────────────────────────────────────

const ETAT_ECHEANCE: Record<EtatEcheance, { label: string; classe: string }> = {
  payee: { label: 'Réglée', classe: 'bg-[#ecfdf3] text-[#047857]' },
  partielle: { label: 'Entamée', classe: 'bg-[#fffbeb] text-[#b45309]' },
  a_venir: { label: 'À venir', classe: 'bg-[#f3f4f6] text-[#4b5563]' },
  en_retard: { label: 'En retard', classe: 'bg-[#fef2f2] text-[#b91c1c]' },
}

function Reglement({ s, agence, token, couleur, maj, recus, bloque }: {
  s: Suivi; agence: Agence | null; token: string; couleur: string; maj: (n: Suivi) => void; bloque: boolean
  recus: { p: Suivi['paiements'][number]; url: string }[]
}) {
  const { total, paye, reste } = s.reglement
  const echeances = s.echeances ?? []
  const enCours = s.justificatifs.filter((j) => j.statut === 'en_verification')
  const refuse = s.justificatifs[0]?.statut === 'refuse' ? s.justificatifs[0] : null
  if (total <= 0 && paye <= 0) return null
  const part = total > 0 ? Math.min(100, Math.round((paye / total) * 100)) : 100

  return (
    <Carte titre="Règlement" Icone={Wallet} couleur={couleur}>
      {s.facture_dossier && (
        <p className="mb-3 rounded-lg bg-[#f7f8fa] px-3 py-2 text-xs text-[#4b5563]">
          Ce voyage se règle avec la facture de votre dossier{s.facture_dossier.reference ? ` ${s.facture_dossier.reference}` : ''} ({s.facture_dossier.numero}).
        </p>
      )}
      {!s.annule && (
        <div className="rounded-xl p-4" style={{ background: `${couleur}0d` }}>
          <p className="text-xs text-[#4b5563]">{reste > 0 ? 'Reste à régler' : 'Réglé'}</p>
          <p className="text-2xl font-bold tabular-nums" style={{ color: reste > 0 ? '#111827' : '#047857' }}>{money(reste > 0 ? reste : paye)}</p>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-white" role="progressbar" aria-valuenow={part} aria-valuemin={0} aria-valuemax={100} aria-label="Part déjà réglée">
            <div className="h-full rounded-full" style={{ width: `${part}%`, background: reste > 0 ? couleur : '#059669' }} />
          </div>
          <p className="mt-1.5 text-xs text-[#4b5563]">{part} % réglé</p>
        </div>
      )}
      <dl className="mt-3 space-y-1.5 tabular-nums">
        <Ligne label="Montant total" valeur={money(total)} />
        <Ligne label="Déjà réglé" valeur={money(paye)} />
      </dl>

      {echeances.length > 0 && (
        <div className="mt-4">
          <h3 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-[#6b7280]">Échéances</h3>
          <ul className="divide-y divide-[#eef0f3] rounded-lg border border-[#eef0f3]">
            {echeances.map((e, k) => (
              <li key={`${e.facture}-${e.date}-${k}`} className="flex items-center justify-between gap-3 px-3 py-2.5">
                <span className="min-w-0">
                  <span className="block text-[13px] font-medium">{e.libelle || `Versement ${k + 1}`}</span>
                  <span className="block text-xs text-[#6b7280]">{dateFr(e.date)}</span>
                </span>
                <span className="shrink-0 text-right tabular-nums">
                  <span className={e.etat === 'payee' ? 'block text-[13px] text-[#6b7280]' : 'block text-[13px] font-semibold'}>{money(e.etat === 'payee' ? e.montant : e.reste)}</span>
                  <span className={`mt-0.5 inline-block rounded-full px-2 py-px text-[11px] font-semibold ${ETAT_ECHEANCE[e.etat].classe}`}>{ETAT_ECHEANCE[e.etat].label}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {recus.length > 0 && (
        <div className="mt-4">
          <h3 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-[#6b7280]">Vos paiements</h3>
          <ul className="divide-y divide-[#eef0f3]">
            {recus.map(({ p, url }) => (
              <li key={p.id}>
                <a href={url} target="_blank" rel="noopener noreferrer" className="group flex items-center gap-3 py-2">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#ecfdf3] text-[#047857]"><Check size={16} /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[13px] font-semibold tabular-nums">{money(p.montant)}</span>
                    <span className="block text-xs text-[#6b7280]">{p.mode}{p.date ? `, ${p.date}` : ''}</span>
                  </span>
                  <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold group-hover:underline" style={{ color: couleur }}>
                    <Download size={14} aria-hidden="true" />Reçu
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}

      {reste > 0 && !s.annule && (
        <div className="mt-4 border-t border-[#eef0f3] pt-4">
          {(agence?.moyens ?? []).length > 0 && <h3 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-[#6b7280]">Pour régler</h3>}
          {(agence?.moyens ?? []).map((m) => <Moyen key={m.label} {...m} />)}

          {enCours.length > 0 && (
            <p role="status" className="mt-3 flex items-start gap-2 rounded-lg border border-[#fde68a] bg-[#fffbeb] px-3 py-2 text-xs text-[#92400e]">
              <Clock size={14} className="mt-px shrink-0" aria-hidden="true" />
              <span>{enCours.length > 1 ? `${enCours.length} justificatifs reçus` : 'Justificatif reçu'}{enCours[0].montant ? ` (${money(enCours[0].montant)})` : ''} : vérification en cours par l'agence.</span>
            </p>
          )}
          {refuse && (
            <p role="status" className="mt-3 flex items-start gap-2 rounded-lg border border-[#fecaca] bg-[#fef2f2] px-3 py-2 text-xs text-[#991b1b]">
              <AlertCircle size={14} className="mt-px shrink-0" aria-hidden="true" />
              <span>Votre dernier justificatif n'a pas été accepté{refuse.motif ? ` : ${refuse.motif}` : '.'}</span>
            </p>
          )}
          {s.peut_envoyer
            ? <Justificatif token={token} reste={reste} maj={maj} bloque={bloque} />
            : <p className="mt-3 text-xs text-[#6b7280]">Pour transmettre un justificatif de paiement, contactez l'agence.</p>}
        </div>
      )}
    </Carte>
  )
}

function Justificatif({ token, reste, maj, bloque }: { token: string; reste: number; maj: (n: Suivi) => void; bloque: boolean }) {
  const [ouvert, setOuvert] = useState(false)
  const [fichier, setFichier] = useState<File | null>(null)
  const [montant, setMontant] = useState('')
  const [erreur, setErreur] = useState<string | null>(null)
  const m = useMutation({
    mutationFn: async () => {
      const fd = new FormData()
      fd.append('file', fichier!)
      if (montant) fd.append('montant', montant)
      return (await http.post(`/suivi/${token}/justificatifs`, fd)).data as Suivi
    },
    onSuccess: (n) => { maj(n); setOuvert(false); setFichier(null); setMontant(''); setErreur(null) },
    onError: (e) => setErreur(messageErreur(e, "Votre reçu n'a pas pu être envoyé.")),
  })

  if (!ouvert) {
    return (
      <Button variant="contained" fullWidth disabled={bloque} startIcon={<Upload size={18} />} sx={{ mt: 1.5, minHeight: 48, whiteSpace: 'normal', lineHeight: 1.25 }}
        onClick={() => { setMontant(String(Math.round(reste))); setOuvert(true) }}>
        Envoyer une preuve de paiement
      </Button>
    )
  }
  return (
    <form className="mt-3 rounded-[10px] border border-[#e5e7eb] p-4 space-y-4"
      onSubmit={(e) => { e.preventDefault(); if (!fichier) { setErreur('Choisissez la capture ou le reçu de votre paiement.'); return } m.mutate() }}>
      <div>
        <p className="label">Capture d'écran ou reçu</p>
        <Button component="label" variant="outlined" fullWidth startIcon={<Upload size={18} />} disabled={m.isPending}
          sx={{ minHeight: 48, justifyContent: 'flex-start', color: '#111827', borderColor: '#d1d5db', '& .nom': { overflow: 'hidden', textOverflow: 'ellipsis' } }}>
          <span className="nom">{fichier ? fichier.name : 'Choisir une photo ou un PDF'}</span>
          <input type="file" accept={ACCEPT} className="sr-only"
            onChange={(e) => {
              const f = e.target.files?.[0] ?? null
              const trop = !!f && f.size > MAX_OCTETS
              setFichier(trop ? null : f)
              setErreur(trop ? 'Le fichier dépasse 10 Mo.' : null)
              if (trop) e.target.value = ''
            }} />
        </Button>
        <p className="mt-1 text-xs text-[#6b7280]">Photo ou PDF, 10 Mo maximum.</p>
      </div>
      <Champ label="Montant payé" value={montant} onChange={(v) => setMontant(v.replace(/\D/g, '').slice(0, 9))}
        inputMode="numeric" chiffres fin="XOF" disabled={m.isPending} />
      {erreur && <p role="alert" className="text-xs text-[#b91c1c]">{erreur}</p>}
      <div className="flex gap-2">
        <Button variant="outlined" fullWidth onClick={() => { setOuvert(false); setErreur(null); setFichier(null) }} disabled={m.isPending}
          sx={{ minHeight: 44, color: '#111827', borderColor: '#d1d5db' }}>Annuler</Button>
        <Button type="submit" variant="contained" fullWidth disabled={m.isPending} sx={{ minHeight: 44 }}
          startIcon={m.isPending ? <CircularProgress size={16} color="inherit" /> : <Send size={18} />}>
          {m.isPending ? 'Envoi…' : 'Envoyer'}
        </Button>
      </div>
      <p className="text-xs text-[#6b7280]">L'agence vérifie la réception avant d'enregistrer votre paiement.</p>
    </form>
  )
}

// ─── Pièces justificatives ───────────────────────────────────────────────────

function Pieces({ p, visaId, peutEnvoyer, token, maj, bloque, couleur, imbrique }: {
  p: EtatPieces; visaId?: number; peutEnvoyer: boolean; token: string; maj: (n: Suivi) => void; bloque: boolean; couleur: string; imbrique?: boolean
}) {
  const [cible, setCible] = useState<{ demandeur: number; type: string } | null>(null)
  const [erreur, setErreur] = useState<{ cle: string; texte: string } | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const cibleRef = useRef<{ demandeur: number; type: string } | null>(null)
  const cleDe = (c: { demandeur: number; type: string }) => `${c.demandeur}:${c.type}`
  const peut = p.ouvert && peutEnvoyer
  const part = p.total > 0 ? Math.round((p.recues / p.total) * 100) : 0

  const m = useMutation({
    mutationFn: async ({ f, c }: { f: File; c: { demandeur: number; type: string } }) => {
      const fd = new FormData()
      fd.append('file', f)
      fd.append('type', c.type)
      fd.append('demandeur_id', String(c.demandeur))
      if (visaId) fd.append('demande_visa_id', String(visaId))
      return (await http.post(`/suivi/${token}/pieces`, fd)).data as Suivi
    },
    onSuccess: maj,
    onError: (e, { c }) => setErreur({ cle: cleDe(c), texte: messageErreur(e, "Votre document n'a pas pu être envoyé.") }),
    onSettled: () => setCible(null),
  })

  return (
    <div>
      <input ref={input} type="file" accept={ACCEPT} className="sr-only" tabIndex={-1} aria-hidden="true"
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          const c = cibleRef.current
          if (!f || !c) return
          if (f.size > MAX_OCTETS) { setErreur({ cle: cleDe(c), texte: 'Le fichier dépasse 10 Mo.' }); return }
          setErreur(null); setCible(c); m.mutate({ f, c })
        }} />
      <div className="mb-3">
        <div className="flex items-baseline justify-between gap-3">
          {imbrique ? <h4 className="text-[13px] font-semibold">Pièces justificatives</h4> : <span className="text-[13px] font-medium">Documents à fournir</span>}
          <span className="text-xs text-[#4b5563] tabular-nums">{p.recues} reçue{p.recues > 1 ? 's' : ''} sur {p.total}</span>
        </div>
        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[#e5e7eb]" aria-hidden="true">
          <div className="h-full rounded-full" style={{ width: `${part}%`, background: couleur }} />
        </div>
      </div>
      <div className="space-y-3">
        {p.demandeurs.map((d) => (
          <div key={d.id}>
            {p.demandeurs.length > 1 && <p className="mb-1 text-xs font-semibold text-[#374151]">{d.nom}</p>}
            <ul className={`divide-y divide-[#eef0f3] rounded-lg border border-[#eef0f3] ${imbrique ? 'bg-white' : ''}`}>
              {d.pieces.map((x) => {
                const c = { demandeur: d.id, type: x.type }
                const envoi = m.isPending && cible && cleDe(cible) === cleDe(c)
                const err = erreur?.cle === cleDe(c) ? erreur.texte : null
                return (
                  <li key={x.type} className="px-2.5 py-1.5 sm:px-3 sm:py-2">
                    <div className="flex min-h-[2.25rem] items-center justify-between gap-3">
                      <span className="flex min-w-0 items-center gap-2">
                        <EtatPiece etat={x.etat} />
                        <span className="min-w-0 break-words text-[13px]">{x.libelle}</span>
                      </span>
                      {x.etat === 'recue' ? <span className="shrink-0 text-xs font-medium text-[#047857]">Reçue</span>
                        : x.etat === 'verification' ? <span className="shrink-0 text-xs font-medium text-[#b45309]">En vérification</span>
                          : peut ? (
                            <Button size="small" variant="outlined" disabled={m.isPending || bloque}
                              aria-label={`${x.etat === 'refusee' ? 'Renvoyer' : 'Ajouter'} : ${x.libelle}, ${d.nom}`}
                              onClick={() => { cibleRef.current = c; input.current?.click() }}
                              startIcon={envoi ? <CircularProgress size={14} color="inherit" /> : <Upload size={16} />}
                              sx={{ flexShrink: 0, minHeight: { xs: 38, sm: 32 }, px: 1.25 }}>
                              {envoi ? 'Envoi' : x.etat === 'refusee' ? 'Renvoyer' : 'Ajouter'}
                            </Button>
                          ) : <span className="shrink-0 text-xs text-[#6b7280]">{x.etat === 'refusee' ? 'À refaire' : 'Manquante'}</span>}
                    </div>
                    {x.etat === 'refusee' && <p className="ml-6 text-xs text-[#991b1b]">Non acceptée{x.motif ? ` : ${x.motif}` : '.'}</p>}
                    {err && <p role="alert" className="ml-6 text-xs text-[#b91c1c]">{err}</p>}
                  </li>
                )
              })}
            </ul>
          </div>
        ))}
      </div>
      <p className="mt-2 text-xs text-[#6b7280]">
        {!p.ouvert ? 'Le dossier est déposé : contactez l’agence pour ajouter une pièce.' : peut ? 'Photo ou PDF, 10 Mo maximum par pièce.' : 'Pour envoyer une pièce, contactez l’agence.'}
      </p>
    </div>
  )
}

function EtatPiece({ etat }: { etat: Etat }) {
  if (etat === 'recue') return <CheckCircle2 size={16} className="shrink-0 text-[#059669]" aria-hidden="true" />
  if (etat === 'verification') return <Clock size={16} className="shrink-0 text-[#d97706]" aria-hidden="true" />
  if (etat === 'refusee') return <AlertCircle size={16} className="shrink-0 text-[#dc2626]" aria-hidden="true" />
  return <span className="ml-[3px] mr-[3px] h-2.5 w-2.5 shrink-0 rounded-full border-2 border-[#d1d5db]" aria-hidden="true" />
}

// ─── L'agence ────────────────────────────────────────────────────────────────

function VotreAgence({ agence, reference, couleur }: { agence: Agence | null; reference: string | null; couleur: string }) {
  if (!agence) return null
  const lignes = [
    agence.adresse ? { Icone: MapPin, texte: agence.adresse, href: null } : null,
    agence.telephone ? { Icone: Phone, texte: agence.telephone, href: `tel:${agence.telephone.replace(/\s/g, '')}` } : null,
    agence.email ? { Icone: Mail, texte: agence.email, href: `mailto:${agence.email}` } : null,
  ].filter(Boolean) as { Icone: typeof MapPin; texte: string; href: string | null }[]

  return (
    <Carte titre="Votre agence" Icone={Briefcase} couleur={couleur}>
      <p className="font-semibold">{agence.nom}</p>
      {lignes.length > 0 && (
        <ul className="mt-2 space-y-1.5">
          {lignes.map(({ Icone, texte, href }) => (
            <li key={texte} className="flex items-start gap-2 text-[13px] text-[#374151]">
              <Icone size={16} className="mt-0.5 shrink-0 text-[#9ca3af]" aria-hidden="true" />
              {href ? <a href={href} className="break-words hover:underline">{texte}</a> : <span className="break-words">{texte}</span>}
            </li>
          ))}
        </ul>
      )}
      <div className="mt-4"><Contact agence={agence} reference={reference} principal /></div>
      <p className="mt-2 text-center text-xs text-[#6b7280]">Une question sur votre voyage ? Votre conseiller vous répond.</p>
    </Carte>
  )
}

// ─── Petits blocs ────────────────────────────────────────────────────────────

function Carte({ titre, droite, Icone, couleur, children }: {
  titre: string; droite?: string; Icone: IconComponent; couleur: string; children: React.ReactNode
}) {
  return (
    <section className="rounded-2xl bg-white p-4 shadow-[0_1px_3px_rgba(16,24,40,0.06)] ring-1 ring-[#e6e9ef] sm:p-5">
      <div className="mb-3.5 flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-[15px] font-semibold">
          <span style={{ color: couleur }} className="flex"><Icone size={18} /></span>{titre}
        </h2>
        {droite && <span className="shrink-0 text-xs text-[#6b7280]">{droite}</span>}
      </div>
      {children}
    </section>
  )
}

function Pastille({ couleur, grande, children }: { couleur: string; grande?: boolean; children: React.ReactNode }) {
  return (
    <span className={`flex shrink-0 items-center justify-center rounded-xl ${grande ? 'h-10 w-10' : 'h-9 w-9'}`} style={{ background: `${couleur}14`, color: couleur }} aria-hidden="true">
      {children}
    </span>
  )
}

const Ligne = ({ label, valeur }: { label: string; valeur: string }) => (
  <div className="flex items-baseline justify-between gap-4"><dt className="text-xs text-[#6b7280]">{label}</dt><dd className="text-[13px]">{valeur}</dd></div>
)

function Moyen({ label, valeur }: { label: string; valeur: string }) {
  const [copie, setCopie] = useState(false)
  return (
    <div className="mt-2 rounded-lg border border-[#e5e7eb] px-3 py-2">
      <div className="flex items-center justify-between gap-3">
        <span className="text-xs text-[#6b7280]">{label}</span>
        <Button size="small" aria-label={`Copier ${label}`} startIcon={<Copy size={16} />} sx={{ mr: -1, minHeight: { xs: 40, sm: 32 } }}
          onClick={async () => { try { await navigator.clipboard.writeText(valeur); setCopie(true); setTimeout(() => setCopie(false), 1800) } catch { /* le numéro reste affiché */ } }}>
          {copie ? 'Copié' : 'Copier'}
        </Button>
      </div>
      <p className="break-words select-all font-medium tabular-nums">{valeur}</p>
    </div>
  )
}

/** L'icône d'une prestation d'après sa nature (« Billet d'avion », « Hôtel », « Visa »…). */
function iconeDe(nature: string): IconComponent {
  const n = nature.toLowerCase()
  if (n.includes('billet') || n.includes('vol') || n.includes('avion')) return Plane
  if (n.includes('hôtel') || n.includes('hotel')) return Hotel
  if (n.includes('voiture')) return Car
  if (n.includes('assurance')) return Shield
  if (n.includes('visa')) return Stamp
  if (n.includes('voyage') || n.includes('forfait') || n.includes('circuit')) return Compass
  if (n.includes('événement') || n.includes('evenement')) return Ticket
  return Briefcase
}

/** Couleur plus sombre, pour le dégradé de l'en-tête. */
function assombrir(hex: string, part: number): string {
  const v = [1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - part)))
  return `#${v.map((x) => x.toString(16).padStart(2, '0')).join('')}`
}

const dateCourte = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })

/** « dans 80 jours », « demain », « aujourd'hui », « voyage passé » */
function compteARebours(d: string): string {
  const jours = Math.round((new Date(`${d}T00:00:00`).getTime() - new Date(new Date().toDateString()).getTime()) / 86_400_000)
  if (jours > 1) return `dans ${jours} jours`
  if (jours === 1) return 'demain'
  if (jours === 0) return "aujourd'hui"
  return 'voyage commencé'
}
