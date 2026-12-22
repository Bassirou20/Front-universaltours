// src/features/cotations/PropositionPage.tsx
// La proposition ouverte par le CLIENT avec son lien (sans compte) : photo, programme jour
// par jour, ce qui est inclus, prix total. Il accepte en ligne ou pose une question ;
// l'agence est prévenue. Ni coût, ni gain, ni prix par personne ici.
import React, { useEffect, useState } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import { API_BASE } from '../../lib/axios'
import { cx, money, nombreFr } from '../../lib/helpers'
import { CaseACocher, Champ } from '../../ui/Champs'
import { Check, CheckCircle2, ChevronLeft, ChevronRight, FileText, MessageCircle, Send, X } from '../../ui/icons'
import { CadrePublic, Contact, couleurSure, dateFr, EnTete, http, Indisponible, messageErreur, Section, type AgencePublique } from '../suivi/pagePublique'
import { dateDuJour } from './texte'

type Prix = { cle: string | null; nom: string | null; total: number; total_eur: number | null }
type Page = {
  agence: AgencePublique | null; reference: string | null; titre: string; destination: string | null; client: string | null
  date_debut: string | null; date_fin: string | null; duree: string | null; voyageurs: string
  photo: boolean; programme: { titre: string; texte: string; photos?: string[] }[]; inclus: string[]; conditions: string | null
  prix: Prix[]; valide_jusqu_au: string | null
  etat: 'ouverte' | 'acceptee' | 'brouillon' | 'close' | 'expiree'
  accord: { nom: string; le: string; formule: string | null; montant: number } | null
  questions: { message: string; le: string }[]
  peut_repondre: boolean
}

export default function PropositionPage() {
  const { token = '' } = useParams()
  const [sp] = useSearchParams()
  const apercu = sp.get('apercu') === '1'
  const cle = ['proposition-publique', token]

  const q = useQuery<Page>({
    queryKey: cle,
    queryFn: async () => (await http.get(`/proposition/${token}`, { params: apercu ? { apercu: 1 } : {} })).data,
    retry: (n, e: any) => n < 2 && !e?.response,
    staleTime: 60_000,
    // Chaque lecture compte comme une ouverture pour l'agence : pas de relecture en revenant sur l'onglet
    refetchOnWindowFocus: false,
  })
  const p = q.data
  const agence: AgencePublique | null = p?.agence ?? (q.error as any)?.response?.data?.agence ?? null

  return (
    <CadrePublic agence={agence} titre={p?.titre} chargement={q.isLoading ? 'Chargement de votre proposition' : null}>
      {q.isError && !p ? (
        <Indisponible erreur={q.error} agence={agence} quoi="La proposition" reessayer={() => q.refetch()} />
      ) : p ? <Contenu key={token} p={p} token={token} cle={cle} apercu={apercu} relire={() => q.refetch()} /> : null}
    </CadrePublic>
  )
}

function Contenu({ p, token, cle, apercu, relire }: { p: Page; token: string; cle: string[]; apercu: boolean; relire: () => Promise<unknown> }) {
  const couleur = couleurSure(p.agence?.couleur)
  const [choix, setChoix] = useState<string | null>(null)
  const [sansPhoto, setSansPhoto] = useState(false)
  // Photo agrandie : les photos du jour, et celle qu'on regarde
  const [agrandie, setAgrandie] = useState<{ photos: string[]; i: number; titre: string } | null>(null)
  const plusieurs = p.prix.length > 1
  const choisi = plusieurs ? p.prix.find((x) => x.cle === choix) ?? null : p.prix[0]
  const url = `${API_BASE}/proposition/${token}`
  const suffixe = apercu ? '?apercu=1' : ''
  const ouverte = p.etat === 'ouverte'

  return (
    <>
      {apercu && (
        <p className="bg-[#f1f2f5] px-5 py-2 text-xs text-[#4b5563]">
          Aperçu : voici ce que voit votre client. {p.etat === 'brouillon' ? 'Son lien ouvrira quand la proposition sera envoyée.' : 'Les réponses sont désactivées.'}
        </p>
      )}
      <EnTete agence={p.agence} reference={p.reference} />
      {agrandie && (
        <PhotoAgrandie base={url} suffixe={suffixe} photos={agrandie.photos} i={agrandie.i} titre={agrandie.titre}
          onChanger={(i) => setAgrandie({ ...agrandie, i })} onFermer={() => setAgrandie(null)} />
      )}

      <main className="flex-1">
        {p.photo && !sansPhoto && <img src={`${url}/photo${suffixe}`} alt="" onError={() => setSansPhoto(true)} className="aspect-[16/9] w-full object-cover" />}

        <Section>
          {p.client && <p className="text-xs text-[#6b7280]">Proposition pour {p.client}</p>}
          <h1 className="mt-0.5 text-[22px] font-bold leading-snug">{p.titre}</h1>
          <dl className="mt-3 space-y-1.5">
            {([
              ['Destination', p.destination],
              ['Dates', p.date_debut && p.date_fin ? `Du ${dateFr(p.date_debut)} au ${dateFr(p.date_fin)}` : p.date_debut ? `Départ le ${dateFr(p.date_debut)}` : 'À convenir'],
              ['Durée', p.duree],
              ['Pour', p.voyageurs],
            ] as [string, string | null][]).filter(([, v]) => v).map(([label, v]) => (
              <div key={label} className="flex items-baseline justify-between gap-4">
                <dt className="shrink-0 text-xs text-[#6b7280]">{label}</dt><dd className="min-w-0 text-right">{v}</dd>
              </div>
            ))}
          </dl>
        </Section>

        {p.programme.length > 0 && (
          <Section titre="Votre programme">
            <ol className="relative space-y-5 before:absolute before:bottom-3 before:left-[15px] before:top-3 before:w-px before:bg-[#e5e7eb]">
              {p.programme.map((j, i) => (
                <li key={i} className="relative flex gap-3">
                  <span aria-hidden className="relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white" style={{ background: couleur }}>J{i + 1}</span>
                  <div className="min-w-0 pt-0.5">
                    <p className="text-xs text-[#6b7280]">Jour {i + 1}{p.date_debut ? `, ${dateDuJour(p.date_debut, i)}` : ''}</p>
                    {j.titre && <h3 className="font-semibold leading-snug">{j.titre}</h3>}
                    {j.texte && <p className="mt-1 whitespace-pre-line text-[#4b5563]">{j.texte}</p>}
                    {!!j.photos?.length && (
                      <div className={`mt-2 grid gap-2 ${j.photos.length === 1 ? 'grid-cols-1' : 'grid-cols-2'}`}>
                        {j.photos.map((nom, n) => (
                          <button key={nom} type="button" onClick={() => setAgrandie({ photos: j.photos!, i: n, titre: j.titre || `Jour ${i + 1}` })}
                            aria-label={`Agrandir la photo ${n + 1} : ${j.titre || `jour ${i + 1}`}`} className="block overflow-hidden rounded-[10px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2">
                            <img src={`${url}/photos/${nom}${suffixe}`} alt="" loading="lazy"
                              className={`w-full object-cover transition-transform duration-300 hover:scale-[1.03] ${j.photos!.length === 1 ? 'aspect-[16/9]' : 'aspect-[4/3]'}`} />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </li>
              ))}
            </ol>
          </Section>
        )}

        {p.inclus.length > 0 && (
          <Section titre="Ce qui est inclus">
            <ul className="space-y-1.5">
              {p.inclus.map((x, i) => (
                <li key={i} className="flex items-start gap-2.5"><Check size={17} className="mt-[3px] shrink-0" style={{ color: couleur }} aria-hidden />{x}</li>
              ))}
            </ul>
          </Section>
        )}

        <Section titre={plusieurs ? 'Choisissez votre formule' : 'Prix total'} droite={p.voyageurs}>
          {plusieurs ? (
            <div role={ouverte ? 'radiogroup' : undefined} aria-label="Formule" className="space-y-2.5">
              {p.prix.map((x) => {
                const actif = ouverte ? x.cle === choix : p.accord?.formule === x.nom
                const contenu = (
                  <>
                    <span className="flex min-w-0 items-center gap-2.5">
                      <span aria-hidden className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2" style={{ borderColor: actif ? couleur : '#cbd5e1' }}>
                        {actif && <span className="h-2.5 w-2.5 rounded-full" style={{ background: couleur }} />}
                      </span>
                      <span className="truncate font-semibold">{x.nom}</span>
                    </span>
                    <span className="shrink-0 text-right"><Somme x={x} /></span>
                  </>
                )
                const classe = cx('flex w-full items-center justify-between gap-3 rounded-[10px] border-2 px-3.5 py-3 text-left', !actif && 'border-[#e5e7eb]')
                return ouverte
                  ? <button key={x.cle} type="button" role="radio" aria-checked={actif} onClick={() => setChoix(x.cle)} className={classe} style={actif ? { borderColor: couleur } : undefined}>{contenu}</button>
                  : <div key={x.cle} className={classe} style={actif ? { borderColor: couleur } : undefined}>{contenu}</div>
              })}
            </div>
          ) : p.prix[0] && <Somme x={p.prix[0]} grand />}
          {p.valide_jusqu_au && ouverte && <p className="mt-2.5 text-xs text-[#6b7280]">Prix valable jusqu'au {dateFr(p.valide_jusqu_au)}.</p>}
        </Section>

        {p.conditions && (
          <Section titre="Conditions"><p className="whitespace-pre-line text-[#4b5563]">{p.conditions}</p></Section>
        )}

        <Section titre="Votre réponse">
          <Reponse p={p} token={token} cle={cle} choisi={choisi} plusieurs={plusieurs} apercu={apercu} relire={relire} />
        </Section>
      </main>

      <footer className="space-y-3 px-5 py-5">
        <Button component="a" variant="outlined" fullWidth href={`${url}/pdf${suffixe}`} target="_blank" rel="noopener noreferrer" startIcon={<FileText size={18} />}
          sx={{ minHeight: 48, color: '#111827', borderColor: '#d1d5db' }}>Ouvrir la proposition en PDF</Button>
        <Contact agence={p.agence} reference={p.reference} quoi="la proposition" />
        <p className="text-center text-xs text-[#6b7280]">Lien personnel, ne le partagez pas.</p>
      </footer>
    </>
  )
}

/** Photo d'un jour en grand, avec les autres photos du même jour. */
function PhotoAgrandie({ base, suffixe, photos, i, titre, onChanger, onFermer }: {
  base: string; suffixe: string; photos: string[]; i: number; titre: string; onChanger: (i: number) => void; onFermer: () => void
}) {
  const n = photos.length
  useEffect(() => {
    const touche = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onFermer()
      if (n > 1 && e.key === 'ArrowRight') onChanger((i + 1) % n)
      if (n > 1 && e.key === 'ArrowLeft') onChanger((i - 1 + n) % n)
    }
    window.addEventListener('keydown', touche)
    return () => window.removeEventListener('keydown', touche)
  }, [i, n, onChanger, onFermer])
  const bouton = 'flex h-10 w-10 items-center justify-center rounded-full bg-white/90 text-[#111827] hover:bg-white'

  return (
    <div role="dialog" aria-modal="true" aria-label={`${titre}, photo ${i + 1} sur ${n}`} onClick={onFermer}
      className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-3 bg-black/85 p-4">
      <div className="flex w-full max-w-4xl items-center justify-between text-sm text-white">
        <span className="min-w-0 truncate">{titre}{n > 1 ? ` (${i + 1}/${n})` : ''}</span>
        <button type="button" autoFocus onClick={onFermer} aria-label="Fermer la photo" className={bouton}><X size={20} /></button>
      </div>
      <div className="flex w-full max-w-4xl items-center gap-3" onClick={(e) => e.stopPropagation()}>
        {n > 1 && <button type="button" onClick={() => onChanger((i - 1 + n) % n)} aria-label="Photo précédente" className={bouton}><ChevronLeft size={22} /></button>}
        <img src={`${base}/photos/${photos[i]}${suffixe}`} alt={`${titre}, photo ${i + 1}`} className="max-h-[78vh] min-w-0 flex-1 rounded-[10px] object-contain" />
        {n > 1 && <button type="button" onClick={() => onChanger((i + 1) % n)} aria-label="Photo suivante" className={bouton}><ChevronRight size={22} /></button>}
      </div>
    </div>
  )
}

function Somme({ x, grand }: { x: Prix; grand?: boolean }) {
  return (
    <>
      <span className={cx('block font-bold tabular-nums', grand ? 'text-2xl' : 'text-base')}>{money(x.total)}</span>
      {!!x.total_eur && <span className="block text-xs tabular-nums text-[#6b7280]">soit environ {nombreFr(x.total_eur)} EUR</span>}
    </>
  )
}

/** Accepter ou poser une question ; sinon, où en est la proposition. */
function Reponse({ p, token, cle, choisi, plusieurs, apercu, relire }: {
  p: Page; token: string; cle: string[]; choisi: Prix | null; plusieurs: boolean; apercu: boolean; relire: () => Promise<unknown>
}) {
  const qc = useQueryClient()
  const couleur = couleurSure(p.agence?.couleur)
  const [ouvert, setOuvert] = useState<'accord' | 'question' | null>(null)
  const [nom, setNom] = useState(p.client ?? '')
  const [coche, setCoche] = useState(false)
  const [message, setMessage] = useState('')
  const [erreur, setErreur] = useState<string | null>(null)
  const basculer = (v: typeof ouvert) => { setOuvert(v); setErreur(null) }

  const accepter = useMutation({
    mutationFn: async () => (await http.post(`/proposition/${token}/accepter`, { nom: nom.trim(), formule: choisi?.cle ?? null, montant: choisi?.total, accord: coche })).data as Page,
    onSuccess: (n) => { qc.setQueryData(cle, n); basculer(null) },
    onError: async (e: any) => {
      const texte = messageErreur(e, "Votre accord n'a pas pu être envoyé.")
      // Le prix a changé pendant la lecture : on montre le nouveau avant de redemander son accord
      if (e?.response?.status === 409) { setCoche(false); await relire() }
      setErreur(texte)
    },
  })
  const demander = useMutation({
    mutationFn: async () => (await http.post(`/proposition/${token}/questions`, { message: message.trim() })).data as Page,
    onSuccess: (n) => { qc.setQueryData(cle, n); setMessage(''); basculer(null) },
    onError: (e) => setErreur(messageErreur(e, "Votre question n'a pas pu être envoyée.")),
  })

  const envoyees = p.questions.length > 0 && (
    <div role="status" className="rounded-lg border border-[#e5e7eb] bg-[#f9fafb] px-3 py-2.5">
      <p className="text-xs font-semibold text-[#374151]">{p.questions.length > 1 ? 'Vos questions envoyées' : 'Votre question envoyée'}</p>
      <ul className="mt-1 space-y-1">{p.questions.map((x, i) => <li key={i} className="whitespace-pre-line text-[#4b5563]">{x.message}</li>)}</ul>
      <p className="mt-1.5 text-xs text-[#6b7280]">L'agence vous répond directement.</p>
    </div>
  )
  const boutonQuestion = p.peut_repondre && ouvert !== 'question' && (
    <Button variant="outlined" fullWidth disabled={apercu} onClick={() => basculer('question')} startIcon={<MessageCircle size={18} />} sx={{ minHeight: 48, color: '#111827', borderColor: '#d1d5db' }}>
      Poser une question
    </Button>
  )
  const formulaireQuestion = ouvert === 'question' && (
    <form className="space-y-3 rounded-[10px] border border-[#e5e7eb] p-4" onSubmit={(e) => { e.preventDefault(); if (message.trim().length < 3) { setErreur('Écrivez votre question.'); return } demander.mutate() }}>
      <Champ label="Votre question" lignes={4} maxLength={2000} autoFocus value={message} onChange={setMessage} placeholder="Peut-on partir un jour plus tard ?" />
      {erreur && <p role="alert" className="text-xs text-[#b91c1c]">{erreur}</p>}
      <Boutons enCours={demander.isPending} libelle="Envoyer" onAnnuler={() => basculer(null)} icone={<Send size={18} />} />
    </form>
  )

  if (p.etat === 'acceptee') {
    return (
      <div className="space-y-3">
        <div role="status" className="flex gap-3 rounded-[10px] border border-[#a7f3d0] bg-[#ecfdf5] px-3.5 py-3 text-[#065f46]">
          <CheckCircle2 size={20} className="mt-0.5 shrink-0" aria-hidden />
          <div>
            <p className="font-semibold">Proposition acceptée</p>
            {p.accord && <p>Par {p.accord.nom}, le {dateFr(p.accord.le)}{p.accord.formule ? `, formule ${p.accord.formule}` : ''}, pour {money(p.accord.montant)}.</p>}
            <p>{p.agence?.nom ?? 'Votre agence'} vous contacte pour la suite.</p>
          </div>
        </div>
        {envoyees}{boutonQuestion}{formulaireQuestion}
      </div>
    )
  }

  const ferme = p.etat === 'expiree' ? "Le prix de cette proposition n'est plus garanti. Demandez à l'agence de la mettre à jour."
    : p.etat === 'close' ? "Cette proposition est close. L'agence peut vous en préparer une autre."
      : !p.peut_repondre ? "Pour accepter ou poser une question, contactez l'agence." : null

  return (
    <div className="space-y-3">
      {ferme && <p className="rounded-lg border border-[#e5e7eb] bg-[#f9fafb] px-3 py-2.5 text-[#374151]">{ferme}</p>}
      {envoyees}
      {!ferme && (ouvert === 'accord' && choisi ? (
        <form className="space-y-3 rounded-[10px] border border-[#e5e7eb] p-4"
          onSubmit={(e) => {
            e.preventDefault()
            if (nom.trim().length < 2) { setErreur('Indiquez votre nom et votre prénom.'); return }
            if (!coche) { setErreur('Cochez la case pour donner votre accord.'); return }
            accepter.mutate()
          }}>
          <Champ label="Votre prénom et votre nom" requis maxLength={150} value={nom} onChange={setNom} />
          <CaseACocher checked={coche} onChange={(v) => { setCoche(v); setErreur(null) }}
            label={`J'accepte cette proposition${choisi.nom ? `, formule ${choisi.nom},` : ''} au prix total de ${money(choisi.total)}${p.conditions ? ', et ses conditions' : ''}.`} />
          {erreur && <p role="alert" className="text-xs text-[#b91c1c]">{erreur}</p>}
          <Boutons enCours={accepter.isPending} libelle="Confirmer" onAnnuler={() => basculer(null)} icone={<Check size={18} />} />
        </form>
      ) : (
        <>
          <Button variant="contained" fullWidth disabled={apercu || p.etat === 'brouillon' || !choisi} onClick={() => basculer('accord')} startIcon={<Check size={18} />} sx={{ minHeight: 50, fontSize: '1rem' }}>
            J'accepte la proposition
          </Button>
          {plusieurs && !choisi && <p className="text-center text-xs" style={{ color: couleur }}>Choisissez d'abord votre formule.</p>}
        </>
      ))}
      {boutonQuestion}{formulaireQuestion}
    </div>
  )
}

function Boutons({ enCours, libelle, icone, onAnnuler }: { enCours: boolean; libelle: string; icone: React.ReactNode; onAnnuler: () => void }) {
  return (
    <div className="flex gap-2">
      <Button variant="outlined" fullWidth onClick={onAnnuler} disabled={enCours} sx={{ minHeight: 44, color: '#111827', borderColor: '#d1d5db' }}>Annuler</Button>
      <Button type="submit" variant="contained" fullWidth disabled={enCours} startIcon={enCours ? <CircularProgress size={16} color="inherit" /> : icone} sx={{ minHeight: 44 }}>
        {enCours ? 'Envoi…' : libelle}
      </Button>
    </div>
  )
}
