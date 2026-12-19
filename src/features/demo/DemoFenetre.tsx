// src/features/demo/DemoFenetre.tsx
// Fenêtre ouverte par « Demander une démo » sur l'accueil.
import { Modal } from '../../ui/Modal'
import { FormulaireDemo } from './FormulaireDemo'
import { DUREE_FILM } from './film'

export default function DemoFenetre({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Modal open={open} onClose={onClose} title="Recevoir la démo d'Hironda" widthClass="max-w-xl" guardUnsaved={false}>
      <p className="mb-4 text-[15px] leading-relaxed text-gray-700">
        Une visite commentée de {DUREE_FILM}, de la connexion à la déconnexion. Vous recevez le lien de la vidéo par e-mail.
      </p>
      {/* Remonté à chaque ouverture : le formulaire repart vide */}
      {open && <FormulaireDemo autoFocus />}
    </Modal>
  )
}
