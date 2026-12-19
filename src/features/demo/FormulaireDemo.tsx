// src/features/demo/FormulaireDemo.tsx
// Demande de la démo : le lien personnel vers la vidéo part tout de suite par e-mail.
// Utilisé dans la fenêtre de l'accueil et sur la page /demo.
import { useState, type FormEvent } from 'react'
import { useMutation } from '@tanstack/react-query'
import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import { api } from '../../lib/axios'
import { phraseErreur } from '../../lib/erreurs'
import { Champ, GrilleChamps } from '../../ui/Champs'
import { Building2, Mail, MailCheck, Phone, Send, User } from '../../ui/icons'

type Saisie = { nom: string; email: string; societe: string; telephone: string; site: string }
type Erreurs = Partial<Record<keyof Saisie, string>>
const VIDE: Saisie = { nom: '', email: '', societe: '', telephone: '', site: '' }

export function FormulaireDemo({ autoFocus = false }: { autoFocus?: boolean }) {
  const [saisie, setSaisie] = useState<Saisie>(VIDE)
  const [erreurs, setErreurs] = useState<Erreurs>({})
  const [envoyeA, setEnvoyeA] = useState<string | null>(null)

  const changer = (cle: keyof Saisie) => (valeur: string) => {
    setSaisie((s) => ({ ...s, [cle]: valeur }))
    setErreurs((e) => ({ ...e, [cle]: undefined }))
  }

  const envoi = useMutation({
    mutationFn: async () => (await api.post('/demo', {
      ...saisie, nom: saisie.nom.trim(), email: saisie.email.trim(), societe: saisie.societe.trim(), telephone: saisie.telephone.trim() || null,
    })).data as { email: string },
    onSuccess: (d) => setEnvoyeA(d.email),
    onError: (err: any) => {
      const champs = err?.response?.status === 422 ? err.response.data?.errors as Record<string, string[]> | undefined : undefined
      if (champs) setErreurs(Object.fromEntries(Object.entries(champs).map(([cle, textes]) => [cle, textes[0]])))
    },
  })

  const valider = (e: FormEvent) => {
    e.preventDefault()
    if (envoi.isPending) return
    const manque: Erreurs = {}
    if (!saisie.nom.trim()) manque.nom = 'Indiquez votre nom.'
    if (!/^\S+@\S+\.\S+$/.test(saisie.email.trim())) manque.email = saisie.email.trim() ? "Cette adresse e-mail n'est pas valide." : 'Indiquez votre adresse e-mail.'
    if (!saisie.societe.trim()) manque.societe = 'Indiquez le nom de votre agence.'
    setErreurs(manque)
    if (Object.keys(manque).length === 0) envoi.mutate()
  }

  if (envoyeA) return (
    <div className="py-4 text-center" role="status">
      <span className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-700"><MailCheck size={30} /></span>
      <p className="text-lg font-bold text-[#052468]">Regardez votre boîte mail</p>
      <p className="mx-auto mt-1.5 max-w-sm text-[15px] leading-relaxed text-gray-700">
        Le lien de la démo est parti à <strong className="break-all font-semibold text-gray-900">{envoyeA}</strong>.
        Rien après quelques minutes ? Regardez dans les courriers indésirables.
      </p>
      <Button variant="text" onClick={() => { setEnvoyeA(null); envoi.reset() }} sx={{ mt: 1.5, minHeight: 44 }}>Corriger l'adresse</Button>
    </div>
  )

  const occupe = envoi.isPending
  // Une erreur de champ s'affiche sous le champ ; le reste (réseau, trop de demandes) au-dessus du bouton
  const echec = envoi.isError && (envoi.error as any)?.response?.status !== 422

  return (
    <form onSubmit={valider} noValidate className="space-y-4">
      <GrilleChamps>
        <Champ label="Votre nom" requis autoFocus={autoFocus} Icone={User} value={saisie.nom} onChange={changer('nom')} erreur={erreurs.nom} maxLength={80} autoComplete="name" disabled={occupe} />
        <Champ label="Votre agence" requis Icone={Building2} value={saisie.societe} onChange={changer('societe')} erreur={erreurs.societe} maxLength={180} autoComplete="organization" disabled={occupe} />
      </GrilleChamps>
      <Champ label="Adresse e-mail" requis type="email" Icone={Mail} placeholder="vous@exemple.com" value={saisie.email} onChange={changer('email')} erreur={erreurs.email}
        aide="Le lien de la vidéo arrive à cette adresse." maxLength={180} autoComplete="email" disabled={occupe} />
      <Champ label="Téléphone (facultatif)" type="tel" Icone={Phone} value={saisie.telephone} onChange={changer('telephone')} erreur={erreurs.telephone} maxLength={30} autoComplete="tel" disabled={occupe} />
      {/* Piège à robots : invisible, ignoré au clavier et par les lecteurs d'écran */}
      <input type="text" name="site" value={saisie.site} onChange={(e) => changer('site')(e.target.value)} tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" />

      {echec && <Alert severity="error">{phraseErreur(envoi.error, "Votre demande n'est pas partie")}</Alert>}
      <Button type="submit" variant="contained" fullWidth disabled={occupe} startIcon={occupe ? <CircularProgress size={18} color="inherit" /> : <Send size={18} />} sx={{ minHeight: 48, fontSize: 15 }}>
        {occupe ? 'Envoi…' : 'Recevoir la démo par e-mail'}
      </Button>
      <p className="text-center text-[13px] leading-relaxed text-gray-600">Ces informations servent à vous envoyer la démo et à vous recontacter.</p>
    </form>
  )
}
