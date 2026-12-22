// src/ui/Modal.tsx
// Fenêtre de l'application (Material UI) : barre de titre teintée avec la croix,
// contenu défilant. Même usage qu'avant : open, onClose, title, widthClass, guardUnsaved.
import React, { useId, useRef, useState } from 'react'
import Dialog from '@mui/material/Dialog'
import DialogContent from '@mui/material/DialogContent'
import DialogTitle from '@mui/material/DialogTitle'
import IconButton from '@mui/material/IconButton'
import { X } from './icons'
import { ConfirmDialog } from './ConfirmDialog'

export type ModalProps = {
  open: boolean
  onClose: () => void
  title?: string
  widthClass?: string
  /**
   * Demande confirmation avant de fermer (clic dehors, Échap, croix) si
   * l'utilisateur a saisi quelque chose dans la fenêtre. Activé par défaut.
   * Les boutons du contenu (« Annuler », « Enregistrer ») ne sont pas concernés :
   * ils appellent directement le parent.
   */
  guardUnsaved?: boolean
  children?: React.ReactNode
}

/**
 * Largeurs passées par les pages (max-w-lg…), en pixels. Plus larges que celles de
 * Tailwind depuis le texte à 14 px : les formulaires gardent leurs champs côte à côte
 * et les phrases ne se coupent pas mot par mot. L'écran reste la limite.
 */
const LARGEURS: Record<string, number> = { sm: 440, md: 520, lg: 620, xl: 700, '2xl': 800, '3xl': 900, '4xl': 1040, '5xl': 1240, '6xl': 1320 }
const largeur = (widthClass: string) => {
  const libre = /max-w-\[(\d+)px\]/.exec(widthClass)?.[1]
  if (libre) return Math.round(Number(libre) * 1.2)
  return LARGEURS[/max-w-(\w+)/.exec(widthClass)?.[1] ?? ''] ?? LARGEURS['2xl']
}

/** Titre et contenu gardés pendant la fermeture : la fenêtre s'efface pleine, pas vide. */
function useDernier<T>(open: boolean, valeur: T) {
  const ref = useRef(valeur)
  if (open) ref.current = valeur
  return open ? valeur : ref.current
}

export const Modal: React.FC<ModalProps> = ({ open, onClose, title, widthClass = 'max-w-2xl', guardUnsaved = true, children }) => {
  const titleId = useId()
  const dirtyRef = useRef(false)
  const [askClose, setAskClose] = useState(false)
  const contenu = useDernier(open, children)
  const titre = useDernier(open, title)

  const requestClose = () => {
    if (guardUnsaved && dirtyRef.current) setAskClose(true)
    else onClose()
  }
  const markDirty = () => { dirtyRef.current = true }

  return (
    <Dialog
      open={open}
      onClose={requestClose}
      fullWidth
      maxWidth={false}
      // Menus, sélecteurs et recherche s'ouvrent hors de la fenêtre : on ne leur reprend pas le focus
      disableEnforceFocus
      aria-labelledby={title ? titleId : undefined}
      slotProps={{
        transition: { onEnter: () => { dirtyRef.current = false; setAskClose(false) } },
        paper: {
          onInputCapture: markDirty,
          onChangeCapture: markDirty,
          sx: {
            maxWidth: largeur(widthClass),
            m: { xs: 1.5, sm: 4 },
            width: { xs: 'calc(100% - 24px)', sm: 'calc(100% - 64px)' },
            maxHeight: { xs: 'calc(100% - 24px)', sm: 'calc(100% - 64px)' },
          },
        },
      }}
    >
      <DialogTitle id={titleId} component="div" className="ut-dialog-titre">
        <h2 className="min-w-0 flex-1 truncate">{titre}</h2>
        <IconButton aria-label="Fermer" onClick={requestClose} size="small" edge="end" sx={{ color: 'text.secondary' }}>
          <X size={20} />
        </IconButton>
      </DialogTitle>
      <DialogContent className="ut-dialog-contenu">{contenu}</DialogContent>

      {/* Confirmation avant de perdre une saisie en cours : même modèle que toutes les confirmations */}
      <ConfirmDialog open={askClose} title="Fermer sans enregistrer ?" message="Les informations saisies seront perdues."
        confirmLabel="Fermer" cancelLabel="Continuer la saisie"
        onCancel={() => setAskClose(false)} onConfirm={() => { setAskClose(false); onClose() }} />
    </Dialog>
  )
}

export default Modal
