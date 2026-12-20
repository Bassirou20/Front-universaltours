// src/features/demo/DemoVideoPage.tsx
// Page /demo/:token : la démo vidéo, ouverte par le lien personnel reçu par e-mail.
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import { api, API_BASE } from '../../lib/axios'
import { AGENCY, agencyWhatsAppUrl } from '../../lib/agencyConfig'
import { causeErreur } from '../../lib/erreurs'
import { JOURS_ESSAI } from '../../lib/essai'
import { ArrowRight, MessageCircle, RefreshCw } from '../../ui/icons'
import { CadreDemo } from './CadreDemo'
import { FormulaireDemo } from './FormulaireDemo'
import { LecteurFilm, type Depart } from './LecteurFilm'
import { CHAPITRES, DUREE_FILM } from './film'

const minutes = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

export default function DemoVideoPage() {
  const { token = '' } = useParams<{ token: string }>()
  const lien = useQuery({
    queryKey: ['demo', token],
    queryFn: async () => (await api.get(`/demo/${encodeURIComponent(token)}`)).data as { nom: string },
    retry: false,
    refetchOnWindowFocus: false,
  })

  if (lien.isPending) return (
    <CadreDemo>
      <p className="flex items-center justify-center gap-3 py-24 text-[15px] text-gray-700" role="status"><CircularProgress size={22} /> Ouverture de la démo…</p>
    </CadreDemo>
  )
  if (lien.isError) return <LienFerme erreur={lien.error} reessayer={() => lien.refetch()} occupe={lien.isFetching} />
  return <Film token={token} />
}

/** Lien inconnu ou expiré : on peut en redemander un sur place. Panne passagère : on réessaie. */
function LienFerme({ erreur, reessayer, occupe }: { erreur: unknown; reessayer: () => void; occupe: boolean }) {
  const perdu = [404, 410].includes((erreur as any)?.response?.status)
  return (
    <CadreDemo>
      <main className="mx-auto max-w-lg px-5 py-10 sm:py-14">
        <h1 className="text-2xl font-bold tracking-tight text-[#052468] sm:text-3xl">La démo ne s'est pas ouverte</h1>
        <p className="mt-3 text-[15px] leading-relaxed text-gray-700">{causeErreur(erreur)}</p>
        {perdu
          ? <section className="mt-6 rounded-xl border border-[#052468]/10 bg-white p-5 sm:p-7" aria-label="Recevoir un nouveau lien"><FormulaireDemo /></section>
          : <Button variant="contained" onClick={reessayer} disabled={occupe} startIcon={<RefreshCw size={18} />} sx={{ mt: 3, minHeight: 44 }}>Réessayer</Button>}
      </main>
    </CadreDemo>
  )
}

function Film({ token }: { token: string }) {
  const [depart, setDepart] = useState<Depart | null>(null)
  const allerA = (a: number) => {
    setDepart((d) => ({ a, cle: (d?.cle ?? 0) + 1 }))
    document.getElementById('film')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }

  return (
    <CadreDemo>
      <main className="mx-auto max-w-4xl px-5 py-8 sm:px-6 sm:py-12">
        <h1 className="text-2xl font-bold tracking-tight text-[#052468] sm:text-3xl">Hironda, toute l'application en {DUREE_FILM}</h1>
        <p className="mb-5 mt-2 text-[15px] leading-relaxed text-gray-700">De la connexion à la déconnexion. Montez le son : une voix vous guide.</p>
        <div id="film" className="scroll-mt-4"><LecteurFilm src={`${API_BASE}/demo/${encodeURIComponent(token)}/video`} depart={depart} /></div>

        <h2 className="mt-6 text-[15px] font-semibold text-[#052468]">Aller directement à</h2>
        <ul className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
          {CHAPITRES.map(({ nom, a }) => (
            <li key={nom}>
              <button type="button" onClick={() => allerA(a)}
                className="flex min-h-[44px] w-full items-center justify-between gap-2 rounded-lg border border-[#052468]/10 bg-white px-3 text-left text-sm font-medium text-gray-800 transition-colors hover:border-[#265EF2] hover:text-[#1E4FD8] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#265EF2]">
                <span>{nom}</span>
                <span className="text-[13px] tabular-nums text-gray-600">{minutes(a)}</span>
              </button>
            </li>
          ))}
        </ul>

        <section className="mt-10 rounded-xl bg-[#052468] px-6 py-8 text-white sm:px-9 sm:py-10" aria-labelledby="titre-essai">
          <h2 id="titre-essai" className="text-2xl font-bold tracking-tight">Essayez avec vos propres clients</h2>
          <p className="mt-2 text-[15px] leading-relaxed text-white/85">{JOURS_ESSAI} jours d'essai gratuit, sans carte bancaire.</p>
          <div className="mt-5 flex flex-col gap-2.5 sm:flex-row">
            <Button component={Link} to="/signup" variant="contained" endIcon={<ArrowRight size={18} />} sx={{ minHeight: 48, px: 3 }}>Créer mon agence</Button>
            <Button component="a" href={agencyWhatsAppUrl("Bonjour, j'ai vu la démo d'Hironda et j'ai une question.")} target="_blank" rel="noopener noreferrer"
              variant="outlined" startIcon={<MessageCircle size={18} />}
              sx={{ minHeight: 48, px: 3, color: '#fff', borderColor: 'rgba(255,255,255,0.4)', '&:hover': { borderColor: '#fff', bgcolor: 'rgba(255,255,255,0.1)' } }}>
              Poser une question
            </Button>
          </div>
          <p className="mt-4 text-sm text-white/85">
            Sur WhatsApp : <a href={agencyWhatsAppUrl()} target="_blank" rel="noopener noreferrer" className="font-semibold text-white underline underline-offset-2">{AGENCY.whatsappAffiche}</a>
          </p>
        </section>

        <p className="mt-6 text-sm text-gray-600">L'agence, les clients et les montants montrés dans la vidéo sont fictifs.</p>
      </main>
    </CadreDemo>
  )
}
