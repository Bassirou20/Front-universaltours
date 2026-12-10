// src/ui/ConfirmDialog.tsx
// Confirmation Material : une pastille d'icône, la question, ce qu'elle entraîne, deux boutons.
import React, { useId, useRef } from 'react'
import Button from '@mui/material/Button'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import { AlertTriangle, HelpCircle } from './icons'

export type ConfirmDialogProps = {
  open: boolean
  title?: string
  message?: string
  itemName?: string
  confirmLabel?: string
  /** danger (défaut) = action destructrice ; primary = confirmation simple */
  tone?: 'danger' | 'primary'
  cancelLabel?: string
  onConfirm: () => void
  onCancel: () => void
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  title = 'Confirmer la suppression',
  message = 'Cette action est irréversible.',
  itemName,
  confirmLabel = 'Supprimer',
  tone = 'danger',
  cancelLabel = 'Annuler',
  onConfirm,
  onCancel,
}) => {
  const id = useId()
  const props = { title: itemName ? `Supprimer « ${itemName} » ?` : title, message, confirmLabel, cancelLabel, tone }
  // Le texte reste affiché pendant que la fenêtre s'efface, même si la page l'a déjà vidé
  const dernier = useRef(props)
  if (open) dernier.current = props
  const t = open ? props : dernier.current
  const danger = t.tone === 'danger'

  return (
    <Dialog open={open} onClose={onCancel} maxWidth="xs" fullWidth role="alertdialog" aria-labelledby={`${id}-t`} aria-describedby={`${id}-m`}
      slotProps={{ paper: { sx: { m: { xs: 1.5, sm: 4 }, width: { xs: 'calc(100% - 24px)', sm: 'calc(100% - 64px)' } } } }}>
      <DialogContent sx={{ pt: 4, px: { xs: 2.5, sm: 4 }, pb: 1, textAlign: 'center' }}>
        <span aria-hidden className={`mx-auto flex h-16 w-16 items-center justify-center rounded-full border-4 ${danger ? 'border-red-100 bg-red-50 text-red-600 dark:border-red-500/20 dark:bg-red-500/10 dark:text-red-400' : 'border-[#F07A1C]/20 bg-[#F07A1C]/10 text-[var(--ut-orange-texte)] dark:text-[#fdba74]'}`}>
          {danger ? <AlertTriangle size={30} /> : <HelpCircle size={30} />}
        </span>
        <h2 id={`${id}-t`} className="mt-4 text-lg font-bold text-gray-900 dark:text-gray-100">{t.title}</h2>
        <p id={`${id}-m`} className="mt-1.5 text-sm text-gray-600 dark:text-gray-300">{t.message}</p>
      </DialogContent>
      <DialogActions sx={{ px: { xs: 2.5, sm: 4 }, pb: 3, pt: 2, gap: 1, '& > :not(style) ~ :not(style)': { ml: 0 }, '& > *': { flex: 1 } }}>
        <Button variant="outlined" onClick={onCancel} autoFocus>{t.cancelLabel}</Button>
        <Button variant="contained" color={danger ? 'error' : 'secondary'} onClick={onConfirm}>{t.confirmLabel}</Button>
      </DialogActions>
    </Dialog>
  )
}
