// src/features/suivi/SuiviPage.tsx
// Page ouverte par le CLIENT d'une agence avec son lien personnel (sans compte).
// Sobre, pensée pour le téléphone, toujours en clair, à la couleur de l'agence.
// Le lien ouvre un achat (réservation, visa) ou un dossier entier : chacun de ses achats,
// puis l'argent de tout le dossier, ses échéances et ses documents.
import React, { useRef, useState } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { API_BASE } from '../../lib/axios'
import { money } from '../../lib/helpers'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import { Champ } from '../../ui/Champs'
import { Copy, Send, Upload } from '../../ui/icons'
import { CadrePublic, Contact, couleurSure, dateFr, EnTete, http, Indisponible, messageErreur, Section, type AgencePublique } from './pagePublique'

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
  type: string; reference: string | null; client: string; titre: string; sous_titre: string | null; annule: boolean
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
    <CadrePublic agence={agence} titre={s?.reference} chargement={q.isLoading ? 'Chargement de votre dossier' : null}>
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

  return (
    <>
      {apercu && <p className="bg-[#f1f2f5] px-5 py-2 text-xs text-[#4b5563]">Aperçu : voici ce que voit votre client. Les envois sont désactivés.</p>}
      <EnTete agence={agence} reference={s.reference} />

      <main className="flex-1">
        <Section>
          {s.client && <p className="text-xs text-[#6b7280]">{s.client}</p>}
          <h1 className="text-xl font-semibold leading-snug mt-0.5">{s.titre}</h1>
          {s.sous_titre && <p className="text-[#4b5563]">{s.sous_titre}</p>}
          {s.annule ? (
            <p className="mt-3 rounded-lg border border-[#d1d5db] px-3 py-2 font-medium">Ce dossier est annulé.</p>
          ) : s.etapes && <Progression etapes={s.etapes} couleur={couleur} />}
        </Section>

        {s.pieces && !s.annule && <Pieces p={s.pieces} peutEnvoyer={s.peut_envoyer} token={token} maj={maj} bloque={apercu} />}

        {(s.elements ?? []).map((e) => (
          <Section key={`${e.type}-${e.id}`} titre={e.nature} droite={e.reference}>
            <p className={e.annule ? 'font-semibold text-[#6b7280] line-through' : 'font-semibold'}>{e.titre}</p>
            {e.sous_titre && <p className="text-[#4b5563]">{e.sous_titre}</p>}
            {e.annule ? <p className="mt-1 text-xs text-[#6b7280]">Annulé.</p> : e.etapes && <Progression etapes={e.etapes} couleur={couleur} />}
            {!e.annule && e.details.length > 0 && <Details lignes={e.details} className="mt-3" />}
            {e.pieces && !e.annule && (
              <div className="mt-4">
                <Pieces p={e.pieces} visaId={e.id} peutEnvoyer={s.peut_envoyer} token={token} maj={maj} bloque={apercu} imbrique />
              </div>
            )}
          </Section>
        ))}

        {s.details.length > 0 && (
          <Section titre="Votre dossier"><Details lignes={s.details} /></Section>
        )}

        <Reglement s={s} agence={agence} token={token} couleur={couleur} maj={maj} recus={recus} bloque={apercu} />

        {s.documents.length > 0 && (
          <Section titre="Documents">
            <ul className="divide-y divide-[#f1f2f5]">
              {s.documents.map((d) => (
                <li key={`${d.kind}-${d.id}`}>
                  <a href={fichier(d)} target="_blank" rel="noopener noreferrer" className="flex items-center justify-between gap-3 py-2.5 group">
                    <span className="min-w-0 break-words">{d.libelle}</span>
                    <span className="shrink-0 text-xs font-semibold group-hover:underline" style={{ color: couleur }}>Ouvrir</span>
                  </a>
                </li>
              ))}
            </ul>
          </Section>
        )}
      </main>

      <footer className="px-5 py-5 space-y-3">
        <Contact agence={agence} reference={s.reference} />
        <p className="text-center text-xs text-[#6b7280]">Lien personnel, ne le partagez pas. Valable jusqu'au {dateFr(s.expire_le)}.</p>
      </footer>
    </>
  )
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

  return (
    <Section titre="Règlement">
      {s.facture_dossier && (
        <p className="mb-2.5 text-xs text-[#4b5563]">
          Ce voyage se règle avec la facture de votre dossier{s.facture_dossier.reference ? ` ${s.facture_dossier.reference}` : ''} ({s.facture_dossier.numero}).
        </p>
      )}
      <dl className="space-y-1.5 tabular-nums">
        <Ligne label="Montant total" valeur={money(total)} />
        <Ligne label="Déjà réglé" valeur={money(paye)} />
      </dl>
      {!s.annule && (
        <div className="mt-2 flex items-baseline justify-between gap-4 border-t border-[#d1d5db] pt-2 font-semibold tabular-nums">
          <span>{reste > 0 ? 'Reste à régler' : 'Réglé'}</span><span>{reste > 0 ? money(reste) : money(paye)}</span>
        </div>
      )}

      {echeances.length > 0 && (
        <div className="mt-4">
          <h3 className="mb-1 text-xs font-semibold text-[#374151]">Échéances</h3>
          <ul className="divide-y divide-[#f1f2f5] border-y border-[#f1f2f5]">
            {echeances.map((e, k) => (
              <li key={`${e.facture}-${e.date}-${k}`} className="flex items-center justify-between gap-3 py-2">
                <span className="min-w-0">
                  <span className="block text-sm">{e.libelle || `Versement ${k + 1}`}</span>
                  <span className="block text-xs text-[#6b7280]">{dateFr(e.date)}</span>
                </span>
                <span className="shrink-0 text-right tabular-nums">
                  <span className={e.etat === 'payee' ? 'block text-sm text-[#6b7280]' : 'block text-sm font-semibold'}>{money(e.etat === 'payee' ? e.montant : e.reste)}</span>
                  <span className={`block text-xs ${e.etat === 'en_retard' ? 'font-semibold text-[#b91c1c]' : 'text-[#6b7280]'}`}>{ETAT_ECHEANCE[e.etat]}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {recus.length > 0 && (
        <ul className="mt-3 divide-y divide-[#f1f2f5] border-t border-[#f1f2f5]">
          {recus.map(({ p, url }) => (
            <li key={p.id}>
              <a href={url} target="_blank" rel="noopener noreferrer" className="flex items-center justify-between gap-3 py-2 group">
                <span className="text-xs text-[#4b5563] tabular-nums">{money(p.montant)}, {p.mode}{p.date ? `, ${p.date}` : ''}</span>
                <span className="shrink-0 text-xs font-semibold group-hover:underline" style={{ color: couleur }}>Reçu</span>
              </a>
            </li>
          ))}
        </ul>
      )}

      {reste > 0 && !s.annule && (
        <>
          {(agence?.moyens ?? []).map((m) => <Moyen key={m.label} {...m} />)}

          {enCours.length > 0 && (
            <p role="status" className="mt-3 rounded-lg border border-[#e5e7eb] bg-[#f9fafb] px-3 py-2 text-xs text-[#374151]">
              {enCours.length > 1 ? `${enCours.length} justificatifs reçus` : 'Justificatif reçu'}{enCours[0].montant ? ` (${money(enCours[0].montant)})` : ''} : vérification en cours par l'agence.
            </p>
          )}
          {refuse && (
            <p role="status" className="mt-3 rounded-lg border border-[#fecaca] bg-[#fef2f2] px-3 py-2 text-xs text-[#991b1b]">
              Votre dernier justificatif n'a pas été accepté{refuse.motif ? ` : ${refuse.motif}` : '.'}
            </p>
          )}
          {s.peut_envoyer
            ? <Justificatif token={token} reste={reste} maj={maj} bloque={bloque} />
            : <p className="mt-3 text-xs text-[#6b7280]">Pour transmettre un justificatif de paiement, contactez l'agence.</p>}
        </>
      )}
    </Section>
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
    onError: (e) => setErreur(messageErreur(e, "L'envoi a échoué. Vérifiez votre connexion et réessayez.")),
  })

  if (!ouvert) {
    return (
      <Button variant="contained" fullWidth disabled={bloque} startIcon={<Upload size={18} />} sx={{ mt: 1.5, minHeight: 48 }}
        onClick={() => { setMontant(String(Math.round(reste))); setOuvert(true) }}>
        Transmettre un justificatif de paiement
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

function Pieces({ p, visaId, peutEnvoyer, token, maj, bloque, imbrique }: {
  p: EtatPieces; visaId?: number; peutEnvoyer: boolean; token: string; maj: (n: Suivi) => void; bloque: boolean; imbrique?: boolean
}) {
  const [cible, setCible] = useState<{ demandeur: number; type: string } | null>(null)
  const [erreur, setErreur] = useState<{ cle: string; texte: string } | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const cibleRef = useRef<{ demandeur: number; type: string } | null>(null)
  const cleDe = (c: { demandeur: number; type: string }) => `${c.demandeur}:${c.type}`
  const peut = p.ouvert && peutEnvoyer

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
    onError: (e, { c }) => setErreur({ cle: cleDe(c), texte: messageErreur(e, "L'envoi a échoué. Réessayez.") }),
    onSettled: () => setCible(null),
  })

  const Cadre = imbrique ? SousSection : Section
  return (
    <Cadre titre="Pièces justificatives" droite={`${p.recues} reçue${p.recues > 1 ? 's' : ''} sur ${p.total}`}>
      <input ref={input} type="file" accept={ACCEPT} className="sr-only" tabIndex={-1} aria-hidden="true"
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          const c = cibleRef.current
          if (!f || !c) return
          if (f.size > MAX_OCTETS) { setErreur({ cle: cleDe(c), texte: 'Le fichier dépasse 10 Mo.' }); return }
          setErreur(null); setCible(c); m.mutate({ f, c })
        }} />
      <div className="space-y-4">
        {p.demandeurs.map((d) => (
          <div key={d.id}>
            <p className="text-xs text-[#6b7280]">{d.nom}</p>
            <ul className="divide-y divide-[#f1f2f5]">
              {d.pieces.map((x) => {
                const c = { demandeur: d.id, type: x.type }
                const envoi = m.isPending && cible && cleDe(cible) === cleDe(c)
                const err = erreur?.cle === cleDe(c) ? erreur.texte : null
                return (
                  <li key={x.type} className="py-2.5">
                    <div className="flex items-center justify-between gap-3">
                      <span>{x.libelle}</span>
                      {x.etat === 'recue' ? <span className="shrink-0 text-xs text-[#6b7280]">Reçue</span>
                        : x.etat === 'verification' ? <span className="shrink-0 text-xs text-[#6b7280]">En vérification</span>
                          : peut ? (
                            <Button size="small" variant="outlined" disabled={m.isPending || bloque}
                              aria-label={`${x.etat === 'refusee' ? 'Renvoyer' : 'Ajouter'} : ${x.libelle}, ${d.nom}`}
                              onClick={() => { cibleRef.current = c; input.current?.click() }}
                              startIcon={envoi ? <CircularProgress size={14} color="inherit" /> : <Upload size={16} />}
                              sx={{ flexShrink: 0, minHeight: { xs: 40, sm: 32 } }}>
                              {envoi ? 'Envoi' : x.etat === 'refusee' ? 'Renvoyer' : 'Ajouter'}
                            </Button>
                          ) : <span className="shrink-0 text-xs text-[#6b7280]">{x.etat === 'refusee' ? 'À refaire' : 'Manquante'}</span>}
                    </div>
                    {x.etat === 'refusee' && <p className="mt-0.5 text-xs text-[#991b1b]">Non acceptée{x.motif ? ` : ${x.motif}` : '.'}</p>}
                    {err && <p role="alert" className="mt-0.5 text-xs text-[#b91c1c]">{err}</p>}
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
    </Cadre>
  )
}

// ─── Petits blocs ────────────────────────────────────────────────────────────

const ETAT_ECHEANCE: Record<EtatEcheance, string> = { payee: 'Réglée', partielle: 'Entamée', a_venir: 'À venir', en_retard: 'En retard' }

function Progression({ etapes, couleur }: { etapes: Etapes; couleur: string }) {
  return (
    <div className="mt-4">
      <div className="flex gap-1" aria-hidden="true">
        {etapes.libelles.map((l, i) => (
          <span key={l} className="h-[3px] flex-1 rounded-full" style={{ background: i < etapes.courante ? couleur : '#e5e7eb' }} />
        ))}
      </div>
      <div className="mt-2 flex items-baseline justify-between gap-3">
        <span className="font-semibold">{etapes.libelle}</span>
        <span className="shrink-0 text-xs text-[#6b7280]">Étape {etapes.courante} sur {etapes.total}</span>
      </div>
    </div>
  )
}

function Details({ lignes, className }: { lignes: { label: string; valeur: string }[]; className?: string }) {
  return (
    <dl className={`space-y-1.5 ${className ?? ''}`}>
      {lignes.map((d) => (
        <div key={d.label} className="flex items-baseline justify-between gap-4">
          <dt className="shrink-0 text-xs text-[#6b7280]">{d.label}</dt>
          <dd className="text-right break-words min-w-0">{d.valeur}</dd>
        </div>
      ))}
    </dl>
  )
}

/** Bloc dans une section (les pièces d'un visa, dans la carte de ce visa). */
function SousSection({ titre, droite, children }: { titre?: string; droite?: string; children: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-[#eceef2] px-3 py-3">
      {titre && (
        <div className="mb-2 flex items-baseline justify-between gap-3">
          <h3 className="text-xs font-semibold text-[#374151]">{titre}</h3>
          {droite && <span className="text-xs text-[#6b7280]">{droite}</span>}
        </div>
      )}
      {children}
    </div>
  )
}

const Ligne = ({ label, valeur }: { label: string; valeur: string }) => (
  <div className="flex items-baseline justify-between gap-4"><dt className="text-xs text-[#6b7280]">{label}</dt><dd>{valeur}</dd></div>
)

function Moyen({ label, valeur }: { label: string; valeur: string }) {
  const [copie, setCopie] = useState(false)
  return (
    <div className="mt-3 rounded-lg border border-[#e5e7eb] px-3 py-2">
      <div className="flex items-center justify-between gap-3">
        <span className="text-xs text-[#6b7280]">{label}</span>
        <Button size="small" aria-label={`Copier ${label}`} startIcon={<Copy size={16} />} sx={{ mr: -1, minHeight: { xs: 40, sm: 32 } }}
          onClick={async () => { try { await navigator.clipboard.writeText(valeur); setCopie(true); setTimeout(() => setCopie(false), 1800) } catch { /* le numéro reste affiché */ } }}>
          {copie ? 'Copié' : 'Copier'}
        </Button>
      </div>
      <p className="break-words select-all tabular-nums">{valeur}</p>
    </div>
  )
}
