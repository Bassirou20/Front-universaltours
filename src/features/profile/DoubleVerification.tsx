// src/features/profile/DoubleVerification.tsx
// Double vérification de mon compte : après le mot de passe, le code d'une application du téléphone.
import React, { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'
import { Check, Copy, Download, KeyRound, Lock, Smartphone, XCircle } from '../../ui/icons'
import { api } from '../../lib/axios'
import { useAuth } from '../../store/auth'
import { useToast } from '../../ui/Toasts'
import { Modal } from '../../ui/Modal'
import { LoadError } from '../../ui/LoadError'
import { Champ, ErreurFormulaire, PiedFormulaire } from '../../ui/Champs'
import { SectionFiche } from '../../ui/Fiche'
import { Etat } from '../../ui/Liste'
import { downloadBlob, errorMessage } from '../visas/visaShared'
import { SkeletonListe } from '../voyages/voyageShared'

type EtatDouble = { active: boolean; depuis: string | null; codes_restants: number }
type Preparation = { cle: string; qr: string }
type Fenetre = 'activer' | 'codes' | 'retirer'

const CLE = ['me', 'double']

export default function DoubleVerification() {
  const qc = useQueryClient()
  const { refreshMe } = useAuth()
  const [fenetre, setFenetre] = useState<Fenetre | null>(null)
  const q = useQuery({ queryKey: CLE, queryFn: async () => (await api.get('/double-verification')).data as EtatDouble })
  const e = q.data
  const relire = () => { qc.invalidateQueries({ queryKey: CLE }); refreshMe() }

  return (
    <SectionFiche titre="Double vérification" Icone={Smartphone} actions={e && <Etat ton={e.active ? 'vert' : 'gris'}>{e.active ? 'Activée' : 'Non activée'}</Etat>}>
      {q.isError ? <LoadError what="la double vérification" erreur={q.error} onRetry={() => q.refetch()} />
        : !e ? <SkeletonListe rows={1} />
        : e.active ? (
          <div className="space-y-3">
            <p className="text-sm text-gray-600 dark:text-gray-300">
              Un code de votre application est demandé à chaque nouvelle connexion{e.depuis ? `, depuis le ${new Date(e.depuis).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}` : ''}.
            </p>
            {e.codes_restants <= 2 ? (
              <Alert severity="warning" sx={{ borderRadius: '10px' }}>
                {e.codes_restants === 0 ? "Vous n'avez plus de code de secours" : `Il vous reste ${e.codes_restants} code${e.codes_restants > 1 ? 's' : ''} de secours`} : demandez-en de nouveaux.
              </Alert>
            ) : <p className="text-[13px] text-gray-500 dark:text-gray-400">{e.codes_restants} codes de secours encore utilisables.</p>}
            <div className="flex flex-wrap gap-2">
              <Button variant="outlined" startIcon={<KeyRound size={18} />} onClick={() => setFenetre('codes')}>Nouveaux codes de secours</Button>
              <Button color="error" startIcon={<XCircle size={18} />} onClick={() => setFenetre('retirer')}>Retirer</Button>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-sm text-gray-600 dark:text-gray-300">
              Même si quelqu'un devine votre mot de passe, il ne peut pas entrer sans le code affiché sur votre téléphone. Conseillée surtout aux propriétaires et aux responsables.
            </p>
            <Button variant="contained" startIcon={<Smartphone size={18} />} onClick={() => setFenetre('activer')}>Activer</Button>
          </div>
        )}

      <Modal open={fenetre === 'activer'} onClose={() => { setFenetre(null); relire() }} title="Activer la double vérification" widthClass="max-w-md" guardUnsaved={false}>
        <Activer onFini={() => { setFenetre(null); relire() }} onAnnuler={() => setFenetre(null)} />
      </Modal>
      <Modal open={fenetre === 'codes'} onClose={() => { setFenetre(null); relire() }} title="Nouveaux codes de secours" widthClass="max-w-md" guardUnsaved={false}>
        <NouveauxCodes onFini={() => { setFenetre(null); relire() }} onAnnuler={() => setFenetre(null)} />
      </Modal>
      <Modal open={fenetre === 'retirer'} onClose={() => setFenetre(null)} title="Retirer la double vérification" widthClass="max-w-md" guardUnsaved={false}>
        <Retirer onFini={() => { setFenetre(null); relire() }} onAnnuler={() => setFenetre(null)} />
      </Modal>
    </SectionFiche>
  )
}

/** Le mot de passe actuel, demandé avant tout changement : une session laissée ouverte ne suffit pas. */
function AvecMotDePasse({ texte, libelle, danger, agir, onAnnuler }: {
  texte: React.ReactNode; libelle: string; danger?: boolean; agir: (motDePasse: string) => Promise<unknown>; onAnnuler: () => void
}) {
  const [mdp, setMdp] = useState('')
  const m = useMutation({ mutationFn: () => agir(mdp) })
  return (
    <form noValidate onSubmit={(ev) => { ev.preventDefault(); if (mdp && !m.isPending) m.mutate() }}>
      <div className="space-y-4">
        <p className="text-sm text-gray-600 dark:text-gray-300">{texte}</p>
        <Champ label="Votre mot de passe actuel" type="password" Icone={Lock} autoFocus autoComplete="current-password" maxLength={190} value={mdp} onChange={setMdp} />
        <ErreurFormulaire>{m.isError && errorMessage(m.error, "La double vérification n'a pas pu être modifiée.")}</ErreurFormulaire>
      </div>
      <PiedFormulaire onAnnuler={onAnnuler} enCours={m.isPending} libelle={libelle} desactive={!mdp} danger={danger} />
    </form>
  )
}

function Activer({ onFini, onAnnuler }: { onFini: () => void; onAnnuler: () => void }) {
  const toast = useToast()
  const [prep, setPrep] = useState<Preparation | null>(null)
  const [codes, setCodes] = useState<string[] | null>(null)
  const [code, setCode] = useState('')
  const m = useMutation({
    mutationFn: async (c: string) => (await api.post('/double-verification/confirmer', { code: c })).data.codes as string[],
    onSuccess: (c) => { setCodes(c); toast.push({ title: 'Double vérification activée', tone: 'success' }) },
    onError: () => setCode(''),
  })

  if (codes) return <CodesDeSecours codes={codes} onFini={onFini} />
  if (!prep) return (
    <AvecMotDePasse libelle="Continuer" onAnnuler={onAnnuler}
      texte="Il vous faut une application de codes sur votre téléphone : Google Authenticator ou Microsoft Authenticator, par exemple. Elles sont gratuites."
      agir={async (current_password) => setPrep((await api.post('/double-verification', { current_password })).data)} />
  )
  const saisir = (v: string) => {
    const chiffres = v.replace(/\D/g, '').slice(0, 6)
    setCode(chiffres)
    if (chiffres.length === 6 && !m.isPending) m.mutate(chiffres)
  }
  return (
    <form noValidate onSubmit={(ev) => { ev.preventDefault(); if (code.length === 6 && !m.isPending) m.mutate(code) }}>
      <div className="space-y-4">
        <p className="text-sm text-gray-600 dark:text-gray-300">Dans l'application, ajoutez un compte et scannez cette image.</p>
        <div className="flex justify-center"><img src={prep.qr} alt="Image à scanner avec l'application de codes" width={200} height={200} className="rounded-xl border border-black/[0.08] bg-white p-1" /></div>
        <div className="text-[13px] text-gray-500 dark:text-gray-400">
          Sur ce même téléphone ? Copiez plutôt cette clé dans l'application :
          <div className="mt-1.5 flex items-center gap-2">
            <code className="min-w-0 flex-1 select-all break-all rounded-lg bg-[#F3F6FB] px-3 py-2 text-[13px] font-semibold text-[var(--ut-navy)] dark:bg-[#151f35] dark:text-white">{prep.cle}</code>
            <Button size="small" variant="outlined" startIcon={<Copy size={16} />} onClick={() => navigator.clipboard?.writeText(prep.cle.replace(/\s/g, '')).then(() => toast.push({ title: 'Clé copiée', tone: 'success' }), () => undefined)}>Copier</Button>
          </div>
        </div>
        <Champ label="Le code à 6 chiffres affiché" Icone={KeyRound} autoFocus inputMode="numeric" autoComplete="one-time-code" maxLength={7} placeholder="123456" value={code} onChange={saisir} />
        <ErreurFormulaire>{m.isError && errorMessage(m.error, "Ce code n'a pas pu être vérifié.")}</ErreurFormulaire>
      </div>
      <PiedFormulaire onAnnuler={onAnnuler} enCours={m.isPending} libelle="Activer" IconeAction={Check} desactive={code.length !== 6} />
    </form>
  )
}

function NouveauxCodes({ onFini, onAnnuler }: { onFini: () => void; onAnnuler: () => void }) {
  const [codes, setCodes] = useState<string[] | null>(null)
  if (codes) return <CodesDeSecours codes={codes} onFini={onFini} />
  return (
    <AvecMotDePasse libelle="Créer de nouveaux codes" onAnnuler={onAnnuler} texte="Les anciens codes de secours ne marcheront plus."
      agir={async (current_password) => setCodes((await api.post('/double-verification/codes', { current_password })).data.codes)} />
  )
}

function Retirer({ onFini, onAnnuler }: { onFini: () => void; onAnnuler: () => void }) {
  const toast = useToast()
  return (
    <AvecMotDePasse libelle="Retirer" danger onAnnuler={onAnnuler} texte="Votre mot de passe suffira de nouveau pour se connecter à votre compte."
      agir={async (current_password) => {
        await api.delete('/double-verification', { data: { current_password } })
        toast.push({ title: 'Double vérification retirée', tone: 'success' })
        onFini()
      }} />
  )
}

/** Montrés une seule fois : ils remplacent le téléphone s'il est perdu. */
function CodesDeSecours({ codes, onFini }: { codes: string[]; onFini: () => void }) {
  const toast = useToast()
  const texte = `Codes de secours Hironda\nChaque code ne sert qu'une fois.\n\n${codes.join('\n')}\n`
  return (
    <div className="space-y-4">
      <Alert severity="warning" sx={{ borderRadius: '10px' }}><strong>Gardez ces codes.</strong> Si vous perdez votre téléphone, ils sont le moyen de vous connecter. Ils ne seront plus affichés.</Alert>
      <ul className="grid grid-cols-2 gap-2 rounded-xl border border-[#052468]/20 bg-[#F3F6FB] p-3 dark:border-white/[0.16] dark:bg-[#151f35]">
        {codes.map((c) => <li key={c}><code className="select-all text-[15px] font-semibold tracking-wide text-[var(--ut-navy)] dark:text-white">{c}</code></li>)}
      </ul>
      <div className="flex flex-wrap gap-2">
        <Button variant="outlined" startIcon={<Download size={18} />} onClick={() => downloadBlob(new Blob([texte], { type: 'text/plain;charset=utf-8' }), 'codes-de-secours-hironda.txt')}>Télécharger</Button>
        <Button variant="outlined" startIcon={<Copy size={18} />} onClick={() => navigator.clipboard?.writeText(texte).then(() => toast.push({ title: 'Codes copiés', tone: 'success' }), () => undefined)}>Copier</Button>
      </div>
      <div className="ut-pied-form"><Button variant="contained" onClick={onFini} startIcon={<Check size={18} />} sx={{ minHeight: { xs: 44, sm: 40 }, px: 2.5 }}>Je les ai gardés</Button></div>
    </div>
  )
}
