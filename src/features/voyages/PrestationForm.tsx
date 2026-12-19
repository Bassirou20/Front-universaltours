// src/features/voyages/PrestationForm.tsx
// Les trois petites fenêtres des prestations : ajouter ou modifier, changer de statut, faire le bon d'échange.
import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Building2, CalendarCheck, Clock, FileText, Hash, MapPin, PenLine, Plus, StickyNote, Users } from '../../ui/icons'
import { Champ, ChampListe, ChampMontant, Depliant, ErreurFormulaire, GrilleChamps, Pastilles, PiedFormulaire } from '../../ui/Champs'
import { api } from '../../lib/axios'
import { useToast } from '../../ui/Toasts'
import { ChampFournisseur, useFournisseurVente } from '../fournisseurs/ChampFournisseur'
import { errorMessage } from '../visas/visaShared'
import { CATEGORIES_PRESTATION, STATUTS, type Prestation, type StatutPrestation } from './prestationShared'
import { auj, ouvrirPdf, pluriel, useRafraichir, type DepartDetail } from './voyageShared'

const OPTIONS_STATUT = STATUTS.map((s) => ({ value: s.value, label: s.label }))

/** Date limite d'une option, ou numéro donné par le prestataire : seulement quand ils servent. */
function SuiteStatut({ statut, option, onOption, numero, onNumero, erreur, className }: {
  statut: StatutPrestation; option: string; onOption: (v: string) => void; numero?: string; onNumero?: (v: string) => void; erreur?: string | false; className?: string
}) {
  if (statut === 'option') return <Champ className={className} label="Option gardée jusqu'au" requis type="date" min={auj()} value={option} onChange={onOption} erreur={erreur} aide="Vous serez prévenu trois jours avant." />
  if (statut === 'reservee' && onNumero) return <Champ className={className} label="Numéro de confirmation" Icone={Hash} maxLength={100} value={numero ?? ''} onChange={onNumero} aide="Donné par le prestataire, imprimé sur le bon et le carnet." />
  return null
}

export function PrestationForm({ d, prestation, onDone, onCancel }: { d: DepartDetail; prestation?: Prestation; onDone: () => void; onCancel: () => void }) {
  const toast = useToast()
  const qc = useQueryClient()
  const rafraichir = useRafraichir()
  const p = prestation
  const [f, setF] = useState({
    categorie: p?.categorie ?? '', libelle: p?.libelle ?? '', detail: p?.detail ?? '', date_debut: p?.date_debut ?? '', date_fin: p?.date_fin ?? '',
    heure: p?.heure ?? '', lieu: p?.lieu ?? '', inscription_id: p?.inscription_id ? String(p.inscription_id) : '', statut: (p?.statut ?? 'a_reserver') as StatutPrestation,
    option_jusqu_au: p?.option_jusqu_au ?? '', numero_confirmation: p?.numero_confirmation ?? '', remarques: p?.remarques ?? '',
  })
  const [cout, setCout] = useState<number | null>(p?.cout ?? null)
  const fournisseur = useFournisseurVente('prestation', p)
  const [plus, setPlus] = useState(!!(p?.detail || p?.heure || p?.lieu || p?.remarques))
  const [essai, setEssai] = useState(false)
  const [erreur, setErreur] = useState('')
  const maj = (x: Partial<typeof f>) => setF((v) => ({ ...v, ...x }))

  const inscrits = d.inscriptions.filter((i) => i.statut !== 'annulee' || String(i.id) === f.inscription_id)
  const finAvantDebut = !!f.date_debut && !!f.date_fin && f.date_fin < f.date_debut
  const sansOption = f.statut === 'option' && !f.option_jusqu_au

  const m = useMutation({
    mutationFn: async () => {
      const vide = (s: string) => s.trim() || null
      const body = {
        categorie: f.categorie, libelle: f.libelle.trim(), detail: vide(f.detail), date_debut: vide(f.date_debut), date_fin: vide(f.date_fin), heure: vide(f.heure), lieu: vide(f.lieu),
        inscription_id: f.inscription_id ? Number(f.inscription_id) : null, statut: f.statut, option_jusqu_au: f.statut === 'option' ? vide(f.option_jusqu_au) : null,
        numero_confirmation: vide(f.numero_confirmation), remarques: vide(f.remarques), ...fournisseur.payload,
        ...(d.module_depenses && !p?.cout_paye ? { cout } : {}),
      }
      return p ? api.put(`/prestations/${p.id}`, body) : api.post(`/departs/${d.id}/prestations`, body)
    },
    onSuccess: () => {
      rafraichir()
      qc.invalidateQueries({ queryKey: ['fournisseurs'] })
      toast.push({ title: p ? 'Prestation enregistrée' : 'Prestation ajoutée', tone: 'success' })
      onDone()
    },
    onError: (e) => setErreur(errorMessage(e, "La prestation n'a pas pu être enregistrée.")),
  })

  return (
    <form noValidate onSubmit={(e) => {
      e.preventDefault(); setEssai(true)
      if (!f.categorie || !f.libelle.trim() || finAvantDebut || sansOption || fournisseur.erreur || m.isPending) return
      setErreur(''); m.mutate()
    }}>
      <div className="space-y-5">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-[200px_minmax(0,1fr)]">
          <ChampListe label="Catégorie" requis vide="Choisir" value={f.categorie} onChange={(v) => maj({ categorie: v })} erreur={essai && !f.categorie && 'Choisissez la catégorie.'}
            options={Object.entries(CATEGORIES_PRESTATION).map(([value, Icone]) => ({ value, label: <span className="inline-flex items-center gap-2"><Icone size={18} className="text-[var(--ut-navy)] dark:text-[var(--ut-bleu)]" />{value}</span> }))} />
          <Champ label="Prestation" requis maxLength={190} placeholder="Hôtel, bus, guide…" value={f.libelle} onChange={(v) => maj({ libelle: v })}
            erreur={essai && !f.libelle.trim() && 'Indiquez la prestation.'} aide="Imprimée sur le bon d'échange et le carnet de voyage." />
        </div>
        <ChampFournisseur f={fournisseur} erreur={essai && fournisseur.erreur} className="" />
        <GrilleChamps>
          <Champ label="Début" type="date" value={f.date_debut} onChange={(v) => maj({ date_debut: v })} />
          <Champ label="Fin" type="date" min={f.date_debut || undefined} value={f.date_fin} onChange={(v) => maj({ date_fin: v })} erreur={finAvantDebut && 'La fin ne peut pas précéder le début.'} />
          {inscrits.length > 0 && (
            <ChampListe label="Pour qui" Icone={Users} vide="Tout le groupe" value={f.inscription_id} onChange={(v) => maj({ inscription_id: v })}
              options={inscrits.map((i) => ({ value: String(i.id), label: i.client?.nom ?? i.reference }))} />
          )}
          {d.module_depenses && (
            <ChampMontant label="Prix d'achat" value={cout} onChange={setCout} zeroVide disabled={p?.cout_paye}
              aide={p?.cout_paye ? 'Déjà payé : il se corrige dans Dépenses.' : 'Ajouté aux coûts du départ, à payer. Le client ne le voit jamais.'} />
          )}
        </GrilleChamps>
        <Pastilles label="Où en est la réservation ?" options={OPTIONS_STATUT} value={f.statut} onChange={(v) => maj({ statut: v })} />
        <SuiteStatut className="sm:max-w-[320px]" statut={f.statut} option={f.option_jusqu_au} onOption={(v) => maj({ option_jusqu_au: v })}
          numero={f.numero_confirmation} onNumero={(v) => maj({ numero_confirmation: v })} erreur={essai && sansOption && "Indiquez jusqu'à quand l'option est gardée."} />
        <Depliant label="Détail, heure, lieu et remarques" ouvert={plus} onBasculer={() => setPlus(!plus)}>
          <div className="space-y-4">
            <Champ label="Détail" Icone={PenLine} maxLength={190} placeholder="2 nuits, chambre double, petit-déjeuner" value={f.detail} onChange={(v) => maj({ detail: v })} />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-[160px_minmax(0,1fr)]">
              <Champ label="Heure" Icone={Clock} type="time" value={f.heure} onChange={(v) => maj({ heure: v })} />
              <Champ label="Lieu" Icone={MapPin} maxLength={190} placeholder="Ville, adresse ou point de prise en charge" value={f.lieu} onChange={(v) => maj({ lieu: v })} />
            </div>
            <Champ label="Remarques pour le prestataire" Icone={StickyNote} lignes={2} maxLength={2000} placeholder="Arrivée tardive, régime alimentaire…" value={f.remarques} onChange={(v) => maj({ remarques: v })}
              aide="Imprimées sur le bon d'échange." />
          </div>
        </Depliant>
        <ErreurFormulaire>{erreur}</ErreurFormulaire>
      </div>
      <PiedFormulaire onAnnuler={onCancel} enCours={m.isPending} libelle={p ? 'Enregistrer' : 'Ajouter'} IconeAction={p ? undefined : Plus} orange={!p} />
    </form>
  )
}

/** Un même statut pour une prestation, ou pour toutes celles d'un fournisseur. */
export function StatutForm({ departId, prestations, onDone, onCancel }: { departId: number; prestations: Prestation[]; onDone: () => void; onCancel: () => void }) {
  const toast = useToast()
  const rafraichir = useRafraichir()
  const seule = prestations.length === 1 ? prestations[0] : null
  const [statut, setStatut] = useState<StatutPrestation>(seule && seule.statut !== 'a_reserver' ? seule.statut : 'reservee')
  const [option, setOption] = useState(seule?.option_jusqu_au ?? '')
  const [numero, setNumero] = useState(seule?.numero_confirmation ?? '')
  const [essai, setEssai] = useState(false)
  const [erreur, setErreur] = useState('')
  const sansOption = statut === 'option' && !option
  const m = useMutation({
    mutationFn: async () => api.post(`/departs/${departId}/prestations/statut`, {
      ids: prestations.map((p) => p.id), statut, option_jusqu_au: statut === 'option' ? option : null,
      // Vide pour un groupe : chaque prestation garde alors son propre numéro
      ...(seule || numero.trim() ? { numero_confirmation: numero.trim() || null } : {}),
    }),
    onSuccess: () => {
      rafraichir()
      const s = STATUTS.find((x) => x.value === statut)!
      toast.push({ title: seule ? `${seule.libelle} : ${s.label.toLowerCase()}` : `${pluriel(prestations.length, 'prestation')} ${s.pluriel}`, tone: 'success' })
      onDone()
    },
    onError: (e) => setErreur(errorMessage(e, "Le statut n'a pas pu être changé.")),
  })
  return (
    <form noValidate onSubmit={(e) => { e.preventDefault(); setEssai(true); if (sansOption || m.isPending) return; setErreur(''); m.mutate() }}>
      <div className="space-y-5">
        {!seule && <ul className="list-disc space-y-0.5 pl-5 text-sm text-gray-600 dark:text-gray-300">{prestations.map((p) => <li key={p.id}>{p.libelle}</li>)}</ul>}
        <Pastilles label={seule ? 'Où en est la réservation ?' : 'Tout passer en'} options={OPTIONS_STATUT} value={statut} onChange={setStatut} />
        <SuiteStatut statut={statut} option={option} onOption={setOption} numero={numero} onNumero={setNumero} erreur={essai && sansOption && "Indiquez jusqu'à quand l'option est gardée."} />
        <ErreurFormulaire>{erreur}</ErreurFormulaire>
      </div>
      <PiedFormulaire onAnnuler={onCancel} enCours={m.isPending} IconeAction={CalendarCheck} />
    </form>
  )
}

/** Bon d'échange : le nom à y mettre, puis le PDF. Le numéro est donné la première fois et gardé. */
export function BonForm({ p, onDone, onCancel }: { p: Prestation; onDone: () => void; onCancel: () => void }) {
  const rafraichir = useRafraichir()
  const [nom, setNom] = useState(p.bon_numero ? p.bon_destinataire ?? '' : p.bon_destinataire ?? p.fournisseur_nom ?? '')
  const [erreur, setErreur] = useState('')
  const m = useMutation({
    mutationFn: () => ouvrirPdf(`/prestations/${p.id}/bon`, () => api.post(`/prestations/${p.id}/bon`, { destinataire: nom.trim() || null })),
    onSuccess: () => { rafraichir(); onDone() },
    onError: (e) => setErreur(errorMessage(e, "Le bon d'échange n'a pas pu être fait.")),
  })
  return (
    <form noValidate onSubmit={(e) => { e.preventDefault(); if (m.isPending) return; setErreur(''); m.mutate() }}>
      <div className="space-y-4">
        <p className="text-sm text-gray-600 dark:text-gray-300">Le bon porte la prestation, les dates, le numéro de confirmation et le nom des voyageurs. Aucun prix n'y figure.</p>
        <Champ label="Prestataire nommé sur le bon" Icone={Building2} maxLength={150} value={nom} onChange={setNom} placeholder="Hôtel, transporteur, guide…"
          aide="Le client verra ce nom, ici et dans son carnet. Laissez vide pour ne pas le montrer." />
        <ErreurFormulaire>{erreur}</ErreurFormulaire>
      </div>
      <PiedFormulaire onAnnuler={onCancel} enCours={m.isPending} libelle="Ouvrir le bon" IconeAction={FileText} />
    </form>
  )
}
