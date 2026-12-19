// src/features/fournisseurs/ChampFournisseur.tsx
// Le champ « Fournisseur » d'une vente (billet, assurance, hôtel, voiture, visa) : la liste des
// fournisseurs enregistrés du bon type, avec une recherche par nom ou par ville (lue dans la
// note), « Nouveau fournisseur », et « Modifier » (nom, type) sans quitter la vente.
// Information interne : jamais montrée au client.
import React, { useId, useMemo, useState } from 'react'
import Autocomplete from '@mui/material/Autocomplete'
import InputAdornment from '@mui/material/InputAdornment'
import TextField from '@mui/material/TextField'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Building2, Layers, Pencil, Plus } from '../../ui/icons'
import { Champ, ChampLibre, ChampListe, ErreurFormulaire, PiedFormulaire } from '../../ui/Champs'
import { Modal } from '../../ui/Modal'
import { useToast } from '../../ui/Toasts'
import { api } from '../../lib/axios'
import { errorMessage } from '../visas/visaShared'
import { filtrerFournisseurs } from './rechercheFournisseur'
import { LISTE_TYPES_FOURNISSEUR, TYPES_FOURNISSEUR, typeFournisseurDe, type TypeFournisseur } from './typesFournisseur'

export type VenteAvecFournisseur = 'billet_avion' | 'assurance' | 'hotel' | 'voiture' | 'evisa' | 'prestation'

/** « Il sera ajouté à vos fournisseurs de billets. » */
const DE_QUOI: Record<VenteAvecFournisseur, string> = {
  billet_avion: 'de billets', assurance: "d'assurances", hotel: "d'hôtels", voiture: 'de location de voitures', evisa: 'de visas', prestation: '',
}
const EXEMPLE: Record<VenteAvecFournisseur, string> = {
  billet_avion: 'Compagnie, consolidateur ou agence qui vous vend le billet',
  assurance: 'Par exemple : AXA Assurances',
  hotel: "Hôtel, réceptif ou centrale qui vous vend le séjour",
  voiture: 'Loueur qui vous fournit le véhicule',
  evisa: 'Centre de visa, consulat ou prestataire',
  prestation: 'Hôtel, transporteur, guide ou réceptif',
}

/** Choix « Nouveau fournisseur » de la liste. */
const NOUVEAU = 'nouveau'

type Fournisseur = { id: number; nom: string; type: TypeFournisseur | null; note?: string | null }
/** Une ligne de la liste : un fournisseur enregistré, ou « Nouveau fournisseur » */
type Ligne = { cle: string; nom: string; note?: string | null }
const LIGNE_NOUVEAU: Ligne = { cle: NOUVEAU, nom: 'Nouveau fournisseur' }
const AUCUN: Fournisseur[] = []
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
  const fournisseurs = liste.data ?? AUCUN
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
  const [saisie, setSaisie] = useState('') // ce qui est tapé pour chercher, vide une fois le choix fait
  const id = useId()
  const deQuoi = DE_QUOI[f.vente]

  // Pendant le chargement, le fournisseur déjà choisi reste affiché
  const enAttente = f.choix && f.choix !== NOUVEAU && !f.choisi ? f.choix : ''
  // Gardées d'un rendu à l'autre : des lignes recréées à chaque frappe effaceraient ce qui est tapé
  const lignes = useMemo<Ligne[]>(() => [
    ...f.fournisseurs.map((x) => ({ cle: String(x.id), nom: x.nom, note: x.note })),
    ...(enAttente ? [{ cle: enAttente, nom: f.nomDepart || 'Fournisseur' }] : []),
    LIGNE_NOUVEAU,
  ], [f.fournisseurs, enAttente, f.nomDepart])
  const taper = (texte: string, raison: string) => {
    // Cherché sans le trouver : le nom tapé est repris pour le nouveau fournisseur. Ici plutôt
    // qu'au changement de choix, qui ne se produit pas si « Nouveau » était déjà choisi.
    if (raison === 'selectOption' && texte === LIGNE_NOUVEAU.nom && propre(saisie)) f.setNouveau(propre(saisie))
    setSaisie(raison === 'input' ? texte : '')
  }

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
    ? `Aucun fournisseur ${deQuoi && `${deQuoi} `}enregistré : choisissez « Nouveau fournisseur ».` : undefined

  return (
    <>
      <ChampLibre className={className} label="Fournisseur" htmlFor={id} aide={aide}>
        <Autocomplete<Ligne>
          id={id} fullWidth autoHighlight options={lignes} loading={f.liste.isLoading}
          value={lignes.find((l) => l.cle === f.choix) ?? null}
          onChange={(_, l) => f.setChoix(l?.cle ?? '')}
          onInputChange={(_, texte, raison) => taper(texte, raison)}
          // « Nouveau fournisseur » au bout de la liste, une fois chargée : seul, Entrée le choisirait par erreur
          filterOptions={(toutes, { inputValue }) => [...filtrerFournisseurs(toutes.filter((l) => l.cle !== NOUVEAU), inputValue), ...(f.liste.isLoading ? [] : [LIGNE_NOUVEAU])]}
          getOptionLabel={(l) => l.nom} getOptionKey={(l) => l.cle} isOptionEqualToValue={(a, b) => a.cle === b.cle}
          loadingText="Chargement des fournisseurs…" openText="Ouvrir la liste" closeText="Fermer la liste" clearText="Retirer le fournisseur"
          slotProps={{ listbox: { sx: { maxHeight: 320 } } }}
          renderOption={(props, l) => {
            const { key, ...reste } = props as typeof props & { key: string }
            return (
              <li key={key} {...reste}>
                {l.cle === NOUVEAU
                  ? <span className="inline-flex min-w-0 items-center gap-1.5 font-semibold text-[#265EF2] dark:text-[#8fb0ff]"><Plus size={16} className="shrink-0" /><span className="truncate">Nouveau fournisseur{propre(saisie) && ` « ${propre(saisie)} »`}</span></span>
                  : (
                    <span className="block min-w-0">
                      <span className="block truncate">{l.nom}</span>
                      {l.note && <span className="block truncate text-xs text-gray-500 dark:text-gray-400">{l.note}</span>}
                    </span>
                  )}
              </li>
            )
          }}
          renderInput={(params) => (
            <TextField {...params} placeholder={f.vente === 'hotel' || f.vente === 'prestation' ? 'Nom ou ville' : 'Non précisé'}
              slotProps={{
                ...params.slotProps,
                input: { ...params.slotProps.input, startAdornment: <InputAdornment position="start" sx={{ ml: 0.5 }}><Building2 size={18} /></InputAdornment> },
              }} />
          )}
        />
      </ChampLibre>
      {f.choix === NOUVEAU && (
        <Champ className={className} label="Nom du nouveau fournisseur" requis autoFocus={!f.nouveau} maxLength={150}
          value={f.nouveau} onChange={f.setNouveau} erreur={erreur} placeholder={EXEMPLE[f.vente]}
          aide={f.dejaEnregistre ? `Déjà enregistré : « ${f.dejaEnregistre.nom} » sera repris.` : `Il sera ajouté à vos fournisseurs${deQuoi && ` ${deQuoi}`}.`} />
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
