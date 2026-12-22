// src/features/profile/ProfilePage.tsx
// Mon profil : mes informations, mon mot de passe, mes appareils connectés.
import React, { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useMutation } from '@tanstack/react-query'
import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'
import IconButton from '@mui/material/IconButton'
import { User as UserIcon, KeyRound, Eye, EyeOff, Check, LogOut, Mail, Smartphone, Lock } from '../../ui/icons'
import { useAuth } from '../../store/auth'
import { api } from '../../lib/axios'
import { REGLE_MOT_DE_PASSE, motDePasseValide } from '../../lib/motDePasse'
import { useToast } from '../../ui/Toasts'
import { PasswordStrength } from '../../ui/PasswordStrength'
import { Champ, GrilleChamps, PiedFormulaire } from '../../ui/Champs'
import { SectionFiche } from '../../ui/Fiche'
import { Etat } from '../../ui/Liste'
import { fullName } from '../visas/visaShared'
import { initiales } from '../clients/clientShared'
import SessionsList from './SessionsList'
import DoubleVerification from './DoubleVerification'
import { PhotoProfil } from './PhotoProfil'
import { toastErreur } from '../../lib/erreurs'
import { ERREUR_TELEPHONE, erreurEmail, numeroWhatsAppValide } from '../../lib/saisie'

const ROLES: Record<string, string> = { super_admin: 'Support Hironda', owner: 'Propriétaire', admin: 'Responsable', agent: 'Agent', comptable: 'Comptable', employee: 'Agent' }

/** Champ mot de passe avec le bouton « afficher » à la taille du doigt. */
function MotDePasse({ label, value, onChange, visible, onVoir, autoComplete, aide, erreur, children }: {
  label: string; value: string; onChange: (v: string) => void; visible: boolean; onVoir?: () => void; autoComplete: string
  aide?: string; erreur?: string | false; children?: React.ReactNode
}) {
  return (
    <div>
      <Champ label={label} type={visible ? 'text' : 'password'} Icone={Lock} value={value} onChange={onChange} autoComplete={autoComplete} aide={aide} erreur={erreur}
        fin={onVoir && (
          <IconButton edge="end" onClick={onVoir} aria-label={visible ? 'Masquer le mot de passe' : 'Afficher le mot de passe'} aria-pressed={visible}>
            {visible ? <EyeOff size={20} /> : <Eye size={20} />}
          </IconButton>
        )} />
      {children}
    </div>
  )
}

export default function ProfilePage() {
  const { user, logout, refreshMe } = useAuth()
  const navigate = useNavigate()
  const toast = useToast()

  const depart = { prenom: user?.prenom ?? '', nom: user?.nom ?? '', email: user?.email ?? '', telephone: user?.telephone ?? '' }
  const [profil, setProfil] = useState(depart)
  useEffect(() => { setProfil({ prenom: user?.prenom ?? '', nom: user?.nom ?? '', email: user?.email ?? '', telephone: user?.telephone ?? '' }) }, [user?.id, user?.prenom, user?.nom, user?.email, user?.telephone])
  const modifie = JSON.stringify(profil) !== JSON.stringify(depart)
  const errEmail = erreurEmail(profil.email, "Indiquez votre adresse e-mail : elle sert à vous connecter.")
  const errTel = profil.telephone.trim() && !numeroWhatsAppValide(profil.telephone) ? ERREUR_TELEPHONE : ''
  // Changer d'adresse, c'est changer la clé du compte : le mot de passe est demandé
  const emailChange = profil.email.trim().toLowerCase() !== depart.email.toLowerCase()
  const [mdpEmail, setMdpEmail] = useState('')
  const profilPret = modifie && !errEmail && !errTel && (!emailChange || !!mdpEmail)

  const mProfil = useMutation({
    mutationFn: () => api.put('/profile', { prenom: profil.prenom.trim() || null, nom: profil.nom.trim() || null, email: profil.email.trim(), telephone: profil.telephone.trim() || null, ...(emailChange ? { current_password: mdpEmail } : {}) }),
    onSuccess: async ({ data }) => {
      toast.push({ title: 'Profil enregistré', description: data?.email_a_confirmer ? `Ouvrez le lien de confirmation envoyé à ${profil.email.trim()}.` : undefined, tone: 'success' })
      setMdpEmail('')
      await refreshMe()
    },
    onError: (e) => toast.push(toastErreur("Le profil n'a pas pu être enregistré", e)),
  })

  const aChanger = !!user?.must_change_password
  const [voir, setVoir] = useState({ actuel: false, nouveau: false })
  const [mdp, setMdp] = useState({ actuel: '', nouveau: '', confirmation: '' })
  const mdpPret = !!mdp.actuel && motDePasseValide(mdp.nouveau) && mdp.nouveau === mdp.confirmation
  const mMdp = useMutation({
    mutationFn: () => api.post('/password/change', { current_password: mdp.actuel, password: mdp.nouveau, password_confirmation: mdp.confirmation }),
    onSuccess: async () => { toast.push({ title: 'Mot de passe changé', tone: 'success' }); setMdp({ actuel: '', nouveau: '', confirmation: '' }); await refreshMe(); if (aChanger) navigate('/dashboard') },
    onError: (e) => toast.push(toastErreur("Le mot de passe n'a pas pu être changé", e)),
  })

  const seDeconnecter = async () => { await logout(); navigate('/login') }
  const nom = fullName(user) || user?.email || 'Mon compte'
  const identiques = mdp.nouveau && mdp.confirmation ? mdp.nouveau === mdp.confirmation : null

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2.5">
        <span className="w-9 h-9 rounded-xl bg-[#052468]/10 text-[var(--ut-navy)] dark:bg-[#7D9CF7]/15 dark:text-[var(--ut-bleu)] flex items-center justify-center"><UserIcon size={18} /></span>
        <div>
          <h1 className="text-lg font-bold text-gray-900 dark:text-gray-100">Mon profil</h1>
          <p className="text-xs text-gray-500 dark:text-gray-400">Votre photo, vos informations, votre mot de passe et vos appareils connectés.</p>
        </div>
      </div>

      {aChanger && (
        <Alert severity="warning" sx={{ borderRadius: '10px' }}>
          <strong>Choisissez votre mot de passe.</strong> Celui que vous avez reçu est provisoire : remplacez-le ci-dessous.
        </Alert>
      )}

      <div className="rounded-xl border border-[#052468]/[0.1] bg-white p-4 dark:border-white/[0.1] dark:bg-transparent">
        <PhotoProfil initiales={initiales(user ?? {}) || 'IT'}>
          <h2 className="break-words text-xl font-bold text-gray-900 dark:text-white">{nom}</h2>
          {user?.email && <div className="mt-0.5 text-sm text-gray-500 dark:text-gray-400">{user.email}</div>}
          <div className="mt-2 flex flex-wrap gap-2">
            <Etat ton="marine">{ROLES[user?.role ?? ''] ?? user?.role}</Etat>
            {user?.actif === false && <Etat ton="gris">Compte désactivé</Etat>}
          </div>
        </PhotoProfil>
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <SectionFiche titre="Mes informations" Icone={UserIcon}>
          <form noValidate onSubmit={(e) => { e.preventDefault(); if (profilPret && !mProfil.isPending) mProfil.mutate() }}>
            <div className="space-y-4">
              <GrilleChamps>
                <Champ label="Prénom" autoComplete="given-name" maxLength={150} value={profil.prenom} onChange={(v) => setProfil({ ...profil, prenom: v })} />
                <Champ label="Nom" autoComplete="family-name" maxLength={150} value={profil.nom} onChange={(v) => setProfil({ ...profil, nom: v })} />
              </GrilleChamps>
              <Champ label="Email de connexion" requis type="email" Icone={Mail} autoComplete="email" value={profil.email} onChange={(v) => setProfil({ ...profil, email: v })}
                erreur={errEmail} aide="Sert à vous connecter et à recevoir les notifications." />
              {emailChange && !errEmail && (
                <MotDePasse label="Mot de passe actuel" value={mdpEmail} onChange={setMdpEmail} visible={false} autoComplete="current-password"
                  aide="Demandé pour changer d'adresse. Un lien de confirmation partira à la nouvelle." />
              )}
              <Champ label="Numéro WhatsApp" type="tel" Icone={Smartphone} inputMode="tel" autoComplete="tel" maxLength={30} placeholder="77 123 45 67"
                value={profil.telephone} onChange={(v) => setProfil({ ...profil, telephone: v })} erreur={errTel} aide="Facultatif. Proposé aux clients dans vos annonces de voyages." />
            </div>
            <PiedFormulaire onAnnuler={modifie ? () => { setProfil(depart); setMdpEmail('') } : undefined} enCours={mProfil.isPending} IconeAction={Check} desactive={!profilPret}
              gauche={modifie && <span className="text-[13px] font-medium text-[var(--ut-orange-texte)] dark:text-[#fdba74]">Modifications non enregistrées</span>} />
          </form>
        </SectionFiche>

        <SectionFiche titre="Mot de passe" Icone={KeyRound}>
          <form noValidate onSubmit={(e) => { e.preventDefault(); if (mdpPret && !mMdp.isPending) mMdp.mutate() }}>
            <div className="space-y-4">
              <MotDePasse label="Mot de passe actuel" value={mdp.actuel} onChange={(v) => setMdp({ ...mdp, actuel: v })} visible={voir.actuel}
                onVoir={() => setVoir({ ...voir, actuel: !voir.actuel })} autoComplete="current-password" />
              <MotDePasse label="Nouveau mot de passe" value={mdp.nouveau} onChange={(v) => setMdp({ ...mdp, nouveau: v })} visible={voir.nouveau}
                onVoir={() => setVoir({ ...voir, nouveau: !voir.nouveau })} autoComplete="new-password" aide={mdp.nouveau && motDePasseValide(mdp.nouveau) ? undefined : REGLE_MOT_DE_PASSE}>
                <PasswordStrength password={mdp.nouveau} />
              </MotDePasse>
              <MotDePasse label="Le même, une seconde fois" value={mdp.confirmation} onChange={(v) => setMdp({ ...mdp, confirmation: v })} visible={voir.nouveau} autoComplete="new-password"
                erreur={identiques === false && 'Les deux ne sont pas identiques.'} aide={identiques ? 'Les deux sont identiques.' : undefined} />
              <p className="text-[13px] text-gray-500 dark:text-gray-400">Changer de mot de passe déconnecte vos autres appareils.</p>
            </div>
            <PiedFormulaire enCours={mMdp.isPending} libelle="Changer le mot de passe" IconeAction={KeyRound} desactive={!mdpPret} />
          </form>
        </SectionFiche>
      </div>

      {/* Provisoire : le mot de passe d'abord, le reste ensuite */}
      {!aChanger && (
        <div className="grid items-start gap-4 lg:grid-cols-2">
          <DoubleVerification />
          <SessionsList />
        </div>
      )}

      <div className="flex justify-end">
        <Button variant="outlined" color="error" onClick={seDeconnecter} startIcon={<LogOut size={18} />} sx={{ minHeight: 40, px: 2.5 }}>Se déconnecter</Button>
      </div>
    </div>
  )
}
