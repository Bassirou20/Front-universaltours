// src/features/fournisseurs/ChampFournisseur.tsx
// Le champ « Fournisseur » d'une vente (billet, assurance, hôtel, voiture, visa) : la liste des
// fournisseurs enregistrés du bon type, « Nouveau fournisseur », et pour les responsables
// « Modifier » (nom, type) sans quitter la vente. Information interne : jamais montrée au client.
import React, { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Building2, Layers, Pencil, Plus } from '../../ui/icons'
import { Champ, ChampListe, ErreurFormulaire, PiedFormulaire } from '../../ui/Champs'
import { Modal } from '../../ui/Modal'
import { useToast } from '../../ui/Toasts'
import { api } from '../../lib/axios'
import { errorMessage } from '../visas/visaShared'
import { LISTE_TYPES_FOURNISSEUR, TYPES_FOURNISSEUR, typeFournisseurDe, type TypeFournisseur } from './typesFournisseur'

export type VenteAvecFournisseur = 'billet_avion' | 'assurance' | 'hotel' | 'voiture' | 'evisa'

/** « Il sera ajouté à vos fournisseurs de billets. » */
const DE_QUOI: Record<VenteAvecFournisseur, string> = {
  billet_avion: 'de billets', assurance: "d'assurances", hotel: "d'hôtels", voiture: 'de location de voitures', evisa: 'de visas',
}
const EXEMPLE: Record<VenteAvecFournisseur, string> = {
  billet_avion: 'Compagnie, consolidateur ou agence qui vous vend le billet',
  assurance: 'Par exemple : AXA Assurances',
  hotel: "Hôtel, réceptif ou centrale qui vous vend le séjour",
  voiture: 'Loueur qui vous fournit le véhicule',
  evisa: 'Centre de visa, consulat ou prestataire',
}

/** Choix « Nouveau fournisseur » de la liste. */
const NOUVEAU = 'nouveau'

type Fournisseur = { id: number; nom: string; type: TypeFournisseur | null }
type Depart = { fournisseur_id?: number | null; fournisseur_nom?: string | null } | null | undefined

const propre = (s: string) => s.trim().replace(/\s+/g, ' ')

/** L'état du champ : à garder dans le formulaire de la vente. */
export function useFournisseurVente(vente: VenteAvecFournisseur, dv: Depart) {
  const idDepart = dv?.fournisseur_id ? Number(dv.fournisseur_id) : 0
  const liste = useQuery({
    // Seulement les fournisseurs du type de la vente, ceux sans type, et celui déjà choisi
    queryKey: ['reservations', 'fournisseurs', vente, idDepart],
    queryFn: async () => ((await api.get('/reservations/fournisseurs', { params: { vente, inclure: idDepart || undefined } })).data?.data ?? []) as Fournisseur[],
    // Rechargée à chaque ouverture : un fournisseur ajouté depuis une autre vente y est tout de suite
    staleTime: 0,
  })
  const fournisseurs = liste.data ?? []
  const [choix, setChoix] = useState(idDepart ? String(idDepart) : dv?.fournisseur_nom ? NOUVEAU : '')
  const [nouveau, setNouveau] = useState(idDepart ? '' : String(dv?.fournisseur_nom ?? ''))
  const nouveauPropre = propre(nouveau)
  // Le nom tapé est déjà dans la liste : c'est lui qui sera repris, sans doublon
  const dejaEnregistre = choix === NOUVEAU && nouveauPropre
    ? fournisseurs.find((x) => x.nom.trim().toLowerCase() === nouveauPropre.toLowerCase()) : undefined
  const choisi = choix && choix !== NOUVEAU ? fournisseurs.find((x) => String(x.id) === choix) : undefined
  const nom = choix === NOUVEAU ? (dejaEnregistre?.nom ?? nouveauPropre)
    : choix ? (choisi?.nom ?? String(dv?.fournisseur_nom ?? '')) : ''

  return {
    vente, liste, fournisseurs, choix, setChoix, nouveau, setNouveau, nouveauPropre, dejaEnregistre, choisi,
    nomDepart: String(dv?.fournisseur_nom ?? ''),
    /** Nom du fournisseur choisi (pour les phrases d'aide). */
    nom,
    /** Message à montrer si le formulaire ne peut pas partir. */
    erreur: choix === NOUVEAU && !nouveauPropre ? 'Indiquez le nom du nouveau fournisseur.' : undefined,
    /** Un fournisseur enregistré par son numéro ; un nouveau par son nom (l'API l'ajoute à la liste). */
    payload: {
      fournisseur_id: choix && choix !== NOUVEAU ? Number(choix) : null,
      fournisseur_nom: choix === NOUVEAU ? nouveauPropre || null : null,
    },
  }
}

export type EtatFournisseur = ReturnType<typeof useFournisseurVente>

export function ChampFournisseur({ f, erreur, className = 'sm:col-span-3' }: { f: EtatFournisseur; erreur?: string | false; className?: string }) {
  const [modifier, setModifier] = useState<Fournisseur | null>(null)
  const deQuoi = DE_QUOI[f.vente]

  const options = [
    ...f.fournisseurs.map((x) => ({ value: String(x.id), label: x.nom })),
    // Pendant le chargement, le fournisseur déjà choisi reste affiché
    ...(f.choix && f.choix !== NOUVEAU && !f.choisi ? [{ value: f.choix, label: f.nomDepart || 'Fournisseur' }] : []),
    { value: NOUVEAU, label: <span className="inline-flex items-center gap-1.5 font-semibold text-[#265EF2] dark:text-[#8fb0ff]"><Plus size={16} />Nouveau fournisseur</span> },
  ]

  // Sous la liste : le type du fournisseur choisi et « Modifier »
  const type = typeFournisseurDe(f.choisi?.type)
  const aide = f.choisi ? (
    <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-0.5">
      <span>{type ? type.label : 'Type à préciser'}</span>
      <button type="button" onClick={() => setModifier(f.choisi!)}
        className="inline-flex items-center gap-1 font-semibold text-[#265EF2] hover:underline dark:text-[#8fb0ff]">
        <Pencil size={13} />{type ? 'Modifier ce fournisseur' : 'Préciser le type'}
      </button>
    </span>
  ) : f.liste.isSuccess && !f.fournisseurs.length && f.choix !== NOUVEAU
    ? `Aucun fournisseur ${deQuoi} enregistré : choisissez « Nouveau fournisseur ».` : undefined

  return (
    <>
      <ChampListe className={className} label="Fournisseur" Icone={Building2} vide="Non précisé"
        value={f.choix} onChange={f.setChoix} options={options} aide={aide} />
      {f.choix === NOUVEAU && (
        <Champ className={className} label="Nom du nouveau fournisseur" requis autoFocus={!f.nouveau} maxLength={150}
          value={f.nouveau} onChange={f.setNouveau} erreur={erreur} placeholder={EXEMPLE[f.vente]}
          aide={f.dejaEnregistre ? `Déjà enregistré : « ${f.dejaEnregistre.nom} » sera repris.` : `Il sera ajouté à vos fournisseurs ${deQuoi}.`} />
      )}
      <Modal open={!!modifier} onClose={() => setModifier(null)} title={`Modifier ${modifier?.nom ?? 'le fournisseur'}`} widthClass="max-w-md">
        {modifier && <FormulaireFournisseur key={modifier.id} f={modifier} onFini={() => setModifier(null)} />}
      </Modal>
    </>
  )
}

/** Nom et type d'un fournisseur, modifiés depuis la vente. */
function FormulaireFournisseur({ f, onFini }: { f: Fournisseur; onFini: () => void }) {
  const qc = useQueryClient()
  const toast = useToast()
  const [nom, setNom] = useState(f.nom)
  const [type, setType] = useState<string>(f.type ?? '')
  const [essai, setEssai] = useState(false)
  const [erreur, setErreur] = useState('')
  const m = useMutation({
    mutationFn: () => api.patch(`/reservations/fournisseurs/${f.id}`, { nom: propre(nom), type: type || null }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['reservations', 'fournisseurs'] })
      qc.invalidateQueries({ queryKey: ['fournisseurs'] })
      toast.push({ title: 'Fournisseur modifié', tone: 'success' })
      onFini()
    },
    onError: (x) => setErreur(errorMessage(x, "Le fournisseur n'a pas pu être modifié.")),
  })
  const renomme = propre(nom) !== '' && propre(nom) !== f.nom.trim()
  return (
    <form noValidate onSubmit={(e) => { e.preventDefault(); e.stopPropagation(); setEssai(true); if (!propre(nom) || !type || m.isPending) return; setErreur(''); m.mutate() }}>
      <div className="space-y-4">
        <Champ label="Nom" requis Icone={Building2} maxLength={150} value={nom} onChange={setNom}
          erreur={essai && !propre(nom) && 'Le nom est requis.'}
          aide={renomme ? 'Le nouveau nom sera repris dans ses ventes et ses dépenses.' : undefined} />
        <ChampListe label="Type" requis Icone={Layers} vide="Choisir le type" value={type} onChange={setType}
          options={LISTE_TYPES_FOURNISSEUR.map((t) => {
            const { label, Icone } = TYPES_FOURNISSEUR[t]
            return { value: t, label: <span className="inline-flex items-center gap-2"><Icone size={16} className="text-[var(--ut-navy)] dark:text-[var(--ut-bleu)]" />{label}</span> }
          })}
          erreur={essai && !type && 'Choisissez le type du fournisseur.'} />
        <ErreurFormulaire>{erreur}</ErreurFormulaire>
      </div>
      <PiedFormulaire onAnnuler={onFini} enCours={m.isPending} />
    </form>
  )
}
