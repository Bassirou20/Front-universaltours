// src/features/voyages/VoyageForm.tsx — programme et tarifs
import React, { useState } from 'react'
import Button from '@mui/material/Button'
import IconButton from '@mui/material/IconButton'
import { useMutation } from '@tanstack/react-query'
import { CheckCheck, Clock, Info, MapPin, Megaphone, Plus, Tag, Trash2, Users } from '../../ui/icons'
import { CaseACocher, Champ, ChampListe, ChampMontant, Depliant, ErreurFormulaire, GrilleChamps, GroupeChamps, PiedFormulaire } from '../../ui/Champs'
import { api } from '../../lib/axios'
import { useAgency } from '../../hooks/useAgency'
import { useToast } from '../../ui/Toasts'
import { ProgrammeJours } from '../cotations/ProgrammeJours'
import { errorMessage } from '../visas/visaShared'
import { auj, useRafraichir, type Voyage } from './voyageShared'

type L = { id?: number; libelle: string; prix: number | null; personnes: number; actif: boolean }
const CATEGORIES = ['Excursion', 'Circuit', 'Séjour', 'Oumrah', 'Hajj', 'Événement']
const PROPOSES: Record<string, [string, number][]> = {
  Oumrah: [['Chambre quadruple', 1], ['Chambre triple', 1], ['Chambre double', 1]],
  Hajj: [['Chambre quadruple', 1], ['Chambre triple', 1], ['Chambre double', 1]],
}

/** Pèlerinage : le passeport est toujours demandé (la même règle que l'API). */
const pelerinage = (c: string) => /^(oumrah?|omra|hajj)$/i.test(c.trim())
/** « 3 jours » : 3, et « 2 » tout court : 2 */
const joursDe = (duree: string) => Number((/(\d{1,2})\s*j/i.exec(duree) ?? /^\s*(\d{1,2})\s*$/.exec(duree))?.[1] ?? 0)

export function VoyageForm({ voyage, modele, onDone, onCancel }: { voyage?: Voyage; modele?: Voyage; onDone: (v: Voyage) => void; onCancel: () => void }) {
  const toast = useToast()
  const rafraichir = useRafraichir()
  const { agency } = useAgency()
  const cats = agency?.voyage_reglages?.categories ?? CATEGORIES
  const base = voyage ?? modele
  const [f, setF] = useState({
    categorie: base?.categorie ?? cats[0], nom: voyage?.nom ?? (modele ? `${modele.nom} (copie)` : ''), destination: base?.destination ?? '', duree: base?.duree ?? '',
    description: base?.description ?? '', inclus: base?.inclus ?? '', accroche: base?.accroche ?? '', conditions: base?.conditions ?? '', infos_pratiques: base?.infos_pratiques ?? '', actif: voyage?.actif ?? true,
  })
  const [programme, setProgramme] = useState(base?.programme ?? [])
  // Coché tout seul pour un pèlerinage, tant que l'agent n'a pas choisi lui-même
  const [passeport, setPasseport] = useState<boolean | null>(base?.passeport_requis ?? null)
  const passeportRequis = passeport ?? pelerinage(f.categorie)
  const [date, setDate] = useState('')
  const [places, setPlaces] = useState<number | null>(null)
  const defaut = (c: string): L[] => (PROPOSES[c] ?? [['Adulte', 1], ['Enfant', 1]]).map(([libelle, personnes]) => ({ libelle, prix: null, personnes, actif: true }))
  const [tarifs, setTarifs] = useState<L[]>(voyage?.tarifs?.length ? voyage.tarifs.filter((t) => t.actif).map((t) => ({ ...t }))
    : modele?.tarifs?.length ? modele.tarifs.filter((t) => t.actif).map((t) => ({ libelle: t.libelle, prix: t.prix, personnes: t.personnes, actif: true })) : defaut(f.categorie))
  const [touche, setTouche] = useState(!!base)
  const [plus, setPlus] = useState(!!(base?.description || base?.conditions || base?.accroche || base?.infos_pratiques))
  const [erreur, setErreur] = useState('')
  const maj = (p: Partial<typeof f>) => setF({ ...f, ...p })
  const majT = (i: number, p: Partial<L>) => { setTouche(true); setTarifs(tarifs.map((t, k) => (k === i ? { ...t, ...p } : t))) }

  const m = useMutation({
    mutationFn: async () => {
      const body = { ...f, programme, passeport_requis: passeportRequis, tarifs: tarifs.filter((t) => t.libelle.trim() && t.prix !== null), ...(!voyage && date ? { premier_depart: { date_depart: date, places } } : {}) }
      return (voyage ? await api.put(`/voyages/${voyage.id}`, body) : await api.post('/voyages', body)).data as Voyage
    },
    onSuccess: (v) => { rafraichir(); toast.push({ title: voyage ? 'Voyage enregistré' : 'Voyage créé', tone: 'success' }); onDone(v) },
    onError: (e) => setErreur(errorMessage(e, "Le voyage n'a pas pu être enregistré.")),
  })
  const valider = (e: React.FormEvent) => {
    e.preventDefault()
    if (!f.nom.trim()) return setErreur('Donnez un nom au voyage.')
    const sansPrix = tarifs.find((t) => t.libelle.trim() && t.prix === null)
    if (sansPrix) return setErreur(`Indiquez le prix de « ${sansPrix.libelle.trim()} », ou retirez cette ligne.`)
    if (tarifs.some((t) => !t.libelle.trim() && t.prix !== null)) return setErreur('Donnez un nom à chaque tarif.')
    if (!tarifs.some((t) => t.libelle.trim())) return setErreur('Ajoutez au moins un tarif.')
    setErreur('')
    m.mutate()
  }

  const placesOptions = (n: number) => [...new Set([0, 1, 2, 3, 4, 5, 6, n])].sort((a, b) => a - b)
    .map((k) => ({ value: String(k), label: k === 0 ? 'Sans place (bébé)' : k === 1 ? '1 place' : `${k} places` }))
  const cache = (texte: string) => <span className="sr-only">{texte}</span>

  return (
    <form onSubmit={valider} noValidate>
      <div className="space-y-5">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-[200px_minmax(0,1fr)]">
          <ChampListe label="Catégorie" Icone={Tag} value={f.categorie} options={[...new Set([...cats, f.categorie])]}
            onChange={(v) => { maj({ categorie: v }); if (!touche) setTarifs(defaut(v)) }} />
          <Champ label="Nom du voyage" requis autoFocus maxLength={150} placeholder="Excursion îles du Saloum" value={f.nom} onChange={(v) => maj({ nom: v })} />
          <Champ label="Durée" Icone={Clock} maxLength={60} placeholder="1 jour" value={f.duree} onChange={(v) => maj({ duree: v })} />
          <Champ label="Destination" Icone={MapPin} maxLength={150} placeholder="Sine Saloum" value={f.destination} onChange={(v) => maj({ destination: v })} />
        </div>

        <GroupeChamps titre="Tarifs" aide={voyage ? 'Les inscriptions déjà faites gardent leur prix.' : undefined}>
          <div>
          <div className="hidden grid-cols-[minmax(0,1fr)_150px_170px_40px] gap-2 text-[13px] font-semibold text-[#1f2a44] dark:text-gray-200 sm:grid">
            <span>Nom du tarif<span aria-hidden className="text-red-700 dark:text-red-400"> *</span></span><span>Prix</span><span>Places prises</span>
          </div>
          <div className="space-y-3 sm:space-y-2">
            {tarifs.map((t, i) => (
              <div key={i} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_40px] items-end gap-2 rounded-xl border border-[#052468]/[0.1] p-2.5 dark:border-white/[0.1] sm:grid-cols-[minmax(0,1fr)_150px_170px_40px] sm:rounded-none sm:border-0 sm:p-0">
                <IconButton aria-label={`Retirer le tarif ${i + 1}`} disabled={tarifs.length === 1} onClick={() => { setTouche(true); setTarifs(tarifs.filter((_, k) => k !== i)) }}
                  className="col-start-3 row-start-1 sm:col-start-4" sx={{ width: 40, height: 40, color: 'text.secondary', '&:hover': { color: 'error.main' } }}><Trash2 size={18} /></IconButton>
                <Champ className="col-span-2 col-start-1 row-start-1 sm:col-span-1" label={cache(`Nom du tarif ${i + 1}`)} placeholder="Adulte, enfant, couple…" maxLength={100}
                  value={t.libelle} onChange={(v) => majT(i, { libelle: v })} />
                <ChampMontant className="col-start-1 sm:col-start-2 sm:row-start-1" label={cache(`Prix du tarif ${i + 1}`)} placeholder="Prix" value={t.prix} onChange={(n) => majT(i, { prix: n })} />
                <ChampListe className="sm:col-start-3 sm:row-start-1" label={cache(`Places prises par le tarif ${i + 1}`)} value={String(t.personnes)} options={placesOptions(t.personnes)}
                  onChange={(v) => majT(i, { personnes: Number(v) })} />
              </div>
            ))}
          </div>
          </div>
          <Button startIcon={<Plus size={18} />} sx={{ ml: -1 }} onClick={() => { setTouche(true); setTarifs([...tarifs, { libelle: '', prix: null, personnes: 1, actif: true }]) }}>Ajouter un tarif</Button>
        </GroupeChamps>

        <Champ label="Ce qui est inclus" aide="Une ligne par élément." Icone={CheckCheck} lignes={3} maxLength={5000} placeholder={'Transport aller-retour\nDéjeuner\nGuide'} value={f.inclus} onChange={(v) => maj({ inclus: v })} />
        <ProgrammeJours jours={programme} nbJours={joursDe(f.duree)} onChange={setProgramme} ou="dans son carnet de voyage"
          sauf={voyage ? { voyage: voyage.id } : undefined} onInclus={(inclus) => { if (!f.inclus.trim()) maj({ inclus }) }} />
        <CaseACocher label="Passeport demandé pour ce voyage" aide="Chaque voyageur est alors suivi : passeport valide, à vérifier ou manquant." checked={passeportRequis} onChange={setPasseport} />
        <Depliant label="Accroche, présentation, informations pratiques et conditions" ouvert={plus} onBasculer={() => setPlus(!plus)}>
          <div className="space-y-4">
            <Champ label="Accroche des annonces" Icone={Megaphone} maxLength={200} placeholder="Sans accroche, l'application en propose" value={f.accroche} onChange={(v) => maj({ accroche: v })} />
            <Champ label="Présentation" lignes={3} maxLength={5000} value={f.description} onChange={(v) => maj({ description: v })} aide="Reprise dans le carnet de voyage quand il n'y a pas de programme jour par jour." />
            <Champ label="Informations pratiques" Icone={Info} lignes={3} maxLength={5000} placeholder={'Prévoir un anti-moustique\nRetrait d\'argent possible à Kaolack'} value={f.infos_pratiques} onChange={(v) => maj({ infos_pratiques: v })} aide="Imprimées dans le carnet de voyage." />
            <Champ label="Conditions" lignes={2} maxLength={5000} value={f.conditions} onChange={(v) => maj({ conditions: v })} />
          </div>
        </Depliant>
        {!voyage && (
          <div className="rounded-xl bg-[#F3F6FB] p-4 dark:bg-[#151f35]">
            <GrilleChamps>
              <Champ label="Première date de départ" aide="Facultatif" type="date" min={auj()} value={date} onChange={setDate} />
              <Champ label="Places" Icone={Users} inputMode="numeric" maxLength={4} placeholder="Sans limite" value={places == null ? '' : String(places)}
                onChange={(v) => { const n = parseInt(v.replace(/\D/g, ''), 10); setPlaces(Number.isFinite(n) ? n : null) }} />
            </GrilleChamps>
            <p className="mt-3 text-xs text-gray-600 dark:text-gray-400">Sans date, le voyage se vend sur demande. Vous pourrez en ajouter ensuite.</p>
          </div>
        )}
        {voyage && <CaseACocher label="En vente" aide="Décochez pour retirer le voyage des ventes sans le supprimer." checked={f.actif} onChange={(v) => maj({ actif: v })} />}
        <ErreurFormulaire>{erreur}</ErreurFormulaire>
      </div>
      <PiedFormulaire onAnnuler={onCancel} enCours={m.isPending} orange={!voyage} libelle={voyage ? 'Enregistrer' : 'Créer le voyage'} />
    </form>
  )
}
