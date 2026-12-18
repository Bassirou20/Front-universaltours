// src/features/agency/CachetSection.tsx
// Cachet et signature de l'agence, posés sur les factures, devis, reçus, avoirs et cotations.
// L'agence prend en photo son cachet signé sur une feuille blanche : le serveur retire le
// papier et garde le fichier hors du dossier public. L'aperçu passe donc par l'API.
import { useEffect, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import { Lock, Stamp, Trash2, Upload } from '../../ui/icons'
import { SectionFiche } from '../../ui/Fiche'
import { api } from '../../lib/axios'
import { useToast } from '../../ui/Toasts'
import { ConfirmDialog } from '../../ui/ConfirmDialog'
import { errorMessage } from '../visas/visaShared'

const TAILLE_MAX = 5 * 1024 * 1024

export function CachetSection({ aCachet, nomAgence }: { aCachet: boolean; nomAgence: string }) {
  const toast = useToast()
  const qc = useQueryClient()
  const fichier = useRef<HTMLInputElement>(null)
  const [retirer, setRetirer] = useState(false)

  const image = useQuery({
    queryKey: ['agency', 'cachet'],
    enabled: aCachet,
    staleTime: Infinity,
    queryFn: async () => (await api.get<Blob>('/agency/me/cachet', { responseType: 'blob' })).data,
  })
  const [apercu, setApercu] = useState<string | null>(null)
  useEffect(() => {
    if (!aCachet || !image.data) { setApercu(null); return }
    const url = URL.createObjectURL(image.data)
    setApercu(url)
    return () => URL.revokeObjectURL(url)
  }, [aCachet, image.data])

  // ['agency'] recharge aussi /agency/me (has_cachet) et l'image
  const rafraichir = () => qc.invalidateQueries({ queryKey: ['agency'] })
  const mEnvoyer = useMutation({
    mutationFn: async (f: File) => {
      const fd = new FormData()
      fd.append('cachet', f)
      return (await api.post('/agency/me/cachet', fd, { headers: { 'Content-Type': 'multipart/form-data' } })).data
    },
    onSuccess: () => { rafraichir(); toast.push({ tone: 'success', title: 'Cachet enregistré', description: 'Il apparaît maintenant sur vos documents.' }) },
    onError: (e) => toast.push({ tone: 'error', title: errorMessage(e, "Le cachet n'a pas pu être enregistré.") }),
  })
  const mRetirer = useMutation({
    mutationFn: async () => (await api.delete('/agency/me/cachet')).data,
    onSuccess: () => { rafraichir(); toast.push({ tone: 'success', title: 'Cachet retiré' }) },
    onError: (e) => toast.push({ tone: 'error', title: errorMessage(e, "Le cachet n'a pas pu être retiré.") }),
  })

  const choisir = (f: File | null) => {
    if (!f) return
    if (f.size > TAILLE_MAX) return toast.push({ tone: 'error', title: 'La photo dépasse 5 Mo.' })
    mEnvoyer.mutate(f)
  }

  return (
    <SectionFiche titre="Cachet et signature" Icone={Stamp}>
      <p className="mb-4 text-sm text-gray-600 dark:text-gray-400">
        Ils apparaissent en bas de vos factures, devis, reçus, avoirs et cotations : plus besoin d'imprimer pour tamponner.
        {!aCachet && ' En attendant le vôtre, vos reçus portent un cachet rond avec le nom, l\'adresse et le téléphone de l\'agence.'}
      </p>
      <div className="grid gap-6 md:grid-cols-2">
        {/* Aperçu : le bas d'un document, toujours sur fond blanc comme le PDF */}
        <div className="rounded-xl border border-black/10 bg-white px-5 py-4 text-right text-[11px] text-gray-600 shadow-[0_1px_2px_rgba(5,36,104,0.06)] dark:border-white/10" aria-label="Aperçu du bas de vos documents">
          <p className="font-semibold text-gray-800">La Direction, {nomAgence || 'votre agence'}</p>
          <div className="mt-2 flex h-[92px] items-center justify-end">
            {aCachet && apercu ? <img src={apercu} alt="Votre cachet et votre signature" className="max-h-[88px] max-w-[170px] object-contain" />
              : aCachet && image.isLoading ? <CircularProgress size={20} />
              : <span className="inline-block w-36 border-t border-gray-300 pt-1 text-gray-400">Cachet et signature</span>}
          </div>
        </div>

        <div className="min-w-0 space-y-3">
          <p className="text-sm text-gray-700 dark:text-gray-300">
            Tamponnez et signez une feuille blanche, puis prenez-la en photo de près, bien à plat et à la lumière. Le fond blanc est retiré tout seul.
          </p>
          <input ref={fichier} type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" tabIndex={-1} aria-hidden
            onChange={(e) => { choisir(e.target.files?.[0] ?? null); e.target.value = '' }} />
          <div className="flex flex-wrap gap-2">
            <Button variant="contained" onClick={() => fichier.current?.click()} disabled={mEnvoyer.isPending} sx={{ minHeight: 40 }}
              startIcon={mEnvoyer.isPending ? <CircularProgress size={16} color="inherit" /> : <Upload size={18} />}>
              {mEnvoyer.isPending ? 'Préparation du cachet' : aCachet ? 'Changer le cachet' : 'Ajouter le cachet'}
            </Button>
            {aCachet && <Button color="error" onClick={() => setRetirer(true)} disabled={mRetirer.isPending} startIcon={<Trash2 size={18} />} sx={{ minHeight: 40 }}>Retirer</Button>}
          </div>
          <p className="text-xs text-gray-500 dark:text-gray-400">Photo en PNG, JPG ou WebP, 5 Mo au plus.</p>
          <p className="flex items-start gap-1.5 text-xs text-gray-500 dark:text-gray-400">
            <Lock size={14} className="mt-0.5 shrink-0" />
            Le fichier reste privé : on ne peut pas le télécharger par une adresse. Seuls les administrateurs de l'agence le voient ici.
          </p>
        </div>
      </div>

      <ConfirmDialog
        open={retirer}
        title="Retirer le cachet ?"
        message="Vos documents afficheront de nouveau une case vide pour le cachet et la signature."
        confirmLabel="Retirer"
        onCancel={() => setRetirer(false)}
        onConfirm={() => { setRetirer(false); mRetirer.mutate() }}
      />
    </SectionFiche>
  )
}
