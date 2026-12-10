// src/features/home/AccessRequestModal.tsx
import React, { useEffect, useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { api } from '../../lib/axios'
import Button from '@mui/material/Button'
import { useToast } from '../../ui/Toasts'
import { Modal } from '../../ui/Modal'
import { Champ, GrilleChamps, PiedFormulaire } from '../../ui/Champs'
import { User, Mail, Phone, Building2, MessageSquare, Send, CheckCircle2 } from '../../ui/icons'

type Form = {
  nom: string
  prenom: string
  email: string
  telephone: string
  societe: string
  message: string
}

const EMPTY: Form = {
  nom: '', prenom: '', email: '', telephone: '', societe: '', message: '',
}

const isValidEmail = (e: string) => /^\S+@\S+\.\S+$/.test(e)

export default function AccessRequestModal({
  open,
  onClose,
}: {
  open: boolean
  onClose: () => void
}) {
  const toast = useToast()
  const [form, setForm] = useState<Form>(EMPTY)
  const [errors, setErrors] = useState<Partial<Record<keyof Form, string>>>({})
  const [sent, setSent] = useState(false)

  // Formulaire vide à chaque ouverture
  useEffect(() => {
    if (open) {
      setForm(EMPTY)
      setErrors({})
      setSent(false)
    }
  }, [open])

  const set = <K extends keyof Form>(k: K, v: Form[K]) =>
    setForm((s) => ({ ...s, [k]: v }))

  const validate = (): boolean => {
    const e: Partial<Record<keyof Form, string>> = {}
    if (!form.nom.trim()) e.nom = 'Indiquez votre nom.'
    if (!form.email.trim()) e.email = 'Indiquez votre email.'
    else if (!isValidEmail(form.email.trim())) e.email = "Cet email n'est pas valide."
    setErrors(e)
    return Object.keys(e).length === 0
  }

  const mSubmit = useMutation({
    mutationFn: async () => {
      const { data } = await api.post('/access-requests', {
        nom:       form.nom.trim(),
        prenom:    form.prenom.trim() || null,
        email:     form.email.trim(),
        telephone: form.telephone.trim() || null,
        societe:   form.societe.trim() || null,
        message:   form.message.trim() || null,
      })
      return data
    },
    onSuccess: () => {
      setSent(true)
      toast.push({ title: 'Demande envoyée', tone: 'success' })
    },
    onError: (err: any) => {
      const status = err?.response?.status
      const msg = err?.response?.data?.message
      if (status === 429) {
        toast.push({ title: msg || 'Trop de demandes envoyées. Réessayez dans quelques minutes.', tone: 'error' })
      } else if (status === 422) {
        // Erreurs de validation
        const apiErrors = err?.response?.data?.errors as Record<string, string[]> | undefined
        if (apiErrors) {
          const fieldErrors: Partial<Record<keyof Form, string>> = {}
          for (const [field, msgs] of Object.entries(apiErrors)) {
            (fieldErrors as any)[field] = msgs[0]
          }
          setErrors(fieldErrors)
        }
        toast.push({ title: 'Certains champs sont à corriger.', tone: 'error' })
      } else {
        toast.push({ title: msg || "La demande n'est pas partie. Vérifiez votre connexion et réessayez.", tone: 'error' })
      }
    },
  })

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (sent || mSubmit.isPending) return
    if (!validate()) return
    mSubmit.mutate()
  }

  const occupe = mSubmit.isPending

  return (
    <Modal open={open} onClose={onClose} title="Demander un accès" widthClass="max-w-lg" guardUnsaved={!sent}>
      {sent ? (
        <div className="py-6 text-center" role="status">
          <span className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
            <CheckCircle2 size={30} />
          </span>
          <p className="text-base font-bold text-gray-900 dark:text-white">Demande envoyée</p>
          <p className="mx-auto mt-1 max-w-[320px] text-sm text-gray-600 dark:text-gray-300">
            Notre équipe lit votre demande et vous répond par email.
          </p>
          <Button variant="contained" onClick={onClose} sx={{ mt: 3, minHeight: 40, px: 3 }}>Fermer</Button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <p className="text-sm text-gray-600 dark:text-gray-300">
            Laissez vos coordonnées : notre équipe vous recontacte pour ouvrir votre accès.
          </p>
          <GrilleChamps>
            <Champ label="Nom" requis autoFocus Icone={User} value={form.nom} onChange={(v) => set('nom', v)}
              erreur={errors.nom} disabled={occupe} autoComplete="family-name" />
            <Champ label="Prénom" value={form.prenom} onChange={(v) => set('prenom', v)}
              erreur={errors.prenom} disabled={occupe} autoComplete="given-name" />
          </GrilleChamps>
          <Champ label="Email" requis type="email" Icone={Mail} placeholder="vous@exemple.com" value={form.email}
            onChange={(v) => set('email', v)} erreur={errors.email} disabled={occupe} autoComplete="email" />
          <Champ label="Téléphone" type="tel" Icone={Phone} placeholder="+221 77 123 45 67" value={form.telephone}
            onChange={(v) => set('telephone', v)} erreur={errors.telephone} disabled={occupe} autoComplete="tel" />
          <Champ label="Agence ou société" Icone={Building2} placeholder="Nom de votre structure" value={form.societe}
            onChange={(v) => set('societe', v)} erreur={errors.societe} disabled={occupe} autoComplete="organization" />
          <Champ label="Message" Icone={MessageSquare} lignes={3} maxLength={2000} value={form.message}
            onChange={(v) => set('message', v)} erreur={errors.message} aide="Votre activité, vos besoins, vos questions."
            disabled={occupe} />
          <PiedFormulaire onAnnuler={onClose} enCours={occupe} orange IconeAction={Send}
            libelle={occupe ? 'Envoi…' : 'Envoyer la demande'} />
        </form>
      )}
    </Modal>
  )
}
