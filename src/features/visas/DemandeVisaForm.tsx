// src/features/visas/DemandeVisaForm.tsx
// Formulaire court : client, destination, noms des demandeurs, tarif.
// Passeport, identité, photo et pièces se complètent ensuite sur la fiche,
// demandeur par demandeur.
import React, { useMemo, useRef, useState } from 'react'
import Button from '@mui/material/Button'
import IconButton from '@mui/material/IconButton'
import InputAdornment from '@mui/material/InputAdornment'
import TextField from '@mui/material/TextField'
import { Globe, Plus, Save, Stamp, StickyNote, X } from '../../ui/icons'
import { ActionLibelle, Champ, ChampListe, ChampMontant, GrilleChamps, PiedFormulaire } from '../../ui/Champs'
import { money } from '../../lib/helpers'
import { useAgency } from '../../hooks/useAgency'
import { tauxTexte, tvaSur } from '../../lib/tva'
import { ChampFournisseur, useFournisseurVente } from '../fournisseurs/ChampFournisseur'
import { ClientPicker, type ClientSel, type NewClient } from './ClientPicker'
import { TYPES_VISA, fullName, type DemandeVisa } from './visaShared'

export type { NewClient } from './ClientPicker'

export type VisaFormSubmit = {
  payload: Record<string, any>
  /** Client à créer avant d'enregistrer la demande. */
  newClient: NewClient | null
}

type Props = {
  defaultValues?: DemandeVisa | null
  submitting?: boolean
  onCancel: () => void
  onSubmit: (data: VisaFormSubmit) => void
}

/** `orig` : prénom/nom enregistrés, renvoyés tels quels si le nom affiché n'a pas changé. */
type Row = { key: string; id?: number; name: string; orig?: { prenom: string | null; nom: string; full: string } }

const PAYS_FREQUENTS = [
  'France', 'Espagne', 'Italie', 'Belgique', 'Allemagne', 'Portugal', 'Suisse', 'Royaume-Uni', 'États-Unis', 'Canada',
  'Arabie saoudite', 'Émirats arabes unis', 'Turquie', 'Maroc', 'Chine', 'Inde', 'Brésil', 'Égypte', 'Qatar',
]
const day = (v: unknown) => (v ? String(v).slice(0, 10) : '')
let seq = 0
const newRow = (name = '', id?: number, orig?: Row['orig']): Row => ({ key: `r${++seq}`, id, name, orig })

/** « Mame Diarra Ndiaye » → prénom « Mame Diarra », nom « Ndiaye ». Un seul mot → nom. */
function splitName(full: string): { prenom: string | null; nom: string } {
  const parts = full.trim().split(/\s+/).filter(Boolean)
  if (parts.length <= 1) return { prenom: null, nom: parts[0] ?? '' }
  return { prenom: parts.slice(0, -1).join(' '), nom: parts[parts.length - 1] }
}

export function DemandeVisaForm({ defaultValues: dv, submitting, onCancel, onSubmit }: Props) {
  const isEdit = !!dv?.id

  // ── Client payeur ─────────────────────────────────────────────────────────
  const [client, setClient] = useState<ClientSel | null>(() =>
    dv?.client ? { id: dv.client.id, label: fullName(dv.client) || `Client #${dv.client.id}`, telephone: dv.client.telephone } : null
  )
  const [newClient, setNewClient] = useState<NewClient | null>(null)
  const autoName = useRef<string | null>(null)

  // ── Voyage ────────────────────────────────────────────────────────────────
  const [pays, setPays] = useState(dv?.pays_destination && dv.pays_destination !== '—' ? dv.pays_destination : '')
  const [typeVisa, setTypeVisa] = useState(dv?.type_visa ?? 'tourisme')
  const [depart, setDepart] = useState(day(dv?.date_voyage))
  const [retour, setRetour] = useState(day(dv?.date_retour))
  const [notes, setNotes] = useState(dv?.notes ?? '')
  const fournisseur = useFournisseurVente('evisa', dv)

  // ── Demandeurs : un nom par ligne ─────────────────────────────────────────
  const [rows, setRows] = useState<Row[]>(() =>
    dv?.demandeurs?.length ? dv.demandeurs.map((d) => {
          const full = fullName(d) || d.nom
          return newRow(full, d.id, { prenom: d.prenom ?? null, nom: d.nom, full })
        }) : [newRow()]
  )
  const inputs = useRef<Record<string, HTMLInputElement | null>>({})
  const addRow = (name = '') => {
    const r = newRow(name)
    setRows((rs) => [...rs, r])
    setTimeout(() => inputs.current[r.key]?.focus(), 0)
  }
  const clientName = client?.label || (newClient ? [newClient.prenom, newClient.nom].filter(Boolean).join(' ') : '')
  const clientListed = !!clientName && rows.some((r) => r.name.trim().toLowerCase() === clientName.toLowerCase())
  const addClient = () => setRows((rs) => {
    const empty = rs.findIndex((r) => !r.name.trim())
    return empty >= 0 ? rs.map((r, i) => (i === empty ? { ...r, name: clientName } : r)) : [...rs, newRow(clientName)]
  })

  // ── Tarif par demandeur ───────────────────────────────────────────────────
  const [fraisConsulaires, setFraisConsulaires] = useState<number>(Number(dv?.frais_consulaires ?? 0) || 0)
  const [fraisService, setFraisService] = useState<number>(Number(dv?.frais_service ?? 0) || 0)
  const filled = rows.filter((r) => r.name.trim())
  const nb = Math.max(1, filled.length)
  // TVA de l'agence sur les frais de service ; une demande déjà faite garde son taux
  const { tauxTva } = useAgency()
  const taux = isEdit ? (Number(dv?.tva_taux) > 0 ? Number(dv?.tva_taux) : null) : tauxTva
  const tva = tvaSur(fraisService * nb, taux)
  const total = (fraisConsulaires + fraisService) * nb + tva

  // ── Validation ────────────────────────────────────────────────────────────
  const [tried, setTried] = useState(false)
  const errors = useMemo(() => {
    const e: Record<string, string> = {}
    if (!client && !newClient) e.client = 'Choisissez ou créez le client.'
    if (newClient && !newClient.nom.trim()) e.client = 'Le nom du client est requis.'
    if (!pays.trim()) e.pays = 'Indiquez le pays.'
    if (filled.length === 0) e.demandeurs = 'Ajoutez au moins un demandeur.'
    if (depart && retour && retour < depart) e.retour = 'Le retour précède le départ.'
    if (fournisseur.erreur) e.fournisseur = fournisseur.erreur
    return e
  }, [client, newClient, pays, filled.length, depart, retour, fournisseur.erreur])
  const show = (k: string) => (tried ? errors[k] : undefined)

  const submit = (ev: React.FormEvent) => {
    ev.preventDefault()
    setTried(true)
    if (Object.keys(errors).length > 0) return
    const payload: Record<string, any> = {
      pays_destination: pays.trim(),
      type_visa: typeVisa || null,
      date_voyage: depart || null,
      frais_consulaires: fraisConsulaires,
      frais_service: fraisService,
      ...fournisseur.payload,
      demandeurs: filled.map((r) => ({
        ...(r.id ? { id: r.id } : {}),
        ...(r.orig && r.name.trim() === r.orig.full ? { prenom: r.orig.prenom, nom: r.orig.nom } : splitName(r.name)),
      })),
    }
    if (isEdit) {
      payload.date_retour = retour || null
      payload.notes = notes.trim() || null
    }
    if (client) payload.client_id = client.id
    onSubmit({ payload, newClient: client ? null : newClient })
  }

  return (
    <form onSubmit={submit} noValidate>
      <div className="space-y-5">
        <ClientPicker
          value={client}
          newClient={newClient}
          autoFocus={!isEdit}
          error={show('client')}
          onNewClient={setNewClient}
          onSelect={(c) => {
            setClient(c)
            // Cas le plus fréquent : le client est lui-même demandeur. Le nom
            // prérempli suit le client tant qu'il n'a pas été retouché.
            if (!c) return
            const r0 = rows[0]
            if (rows.length === 1 && (!r0.name.trim() || r0.name === autoName.current)) {
              autoName.current = c.label
              setRows([{ ...r0, name: c.label }])
            }
          }}
        />

        <GrilleChamps cols={3}>
          <Champ label="Pays" requis Icone={Globe} placeholder="Par exemple : France" suggestions={PAYS_FREQUENTS} value={pays} onChange={setPays} erreur={show('pays')} />
          <ChampListe label="Type de visa" Icone={Stamp} value={typeVisa} onChange={setTypeVisa} options={TYPES_VISA} />
          <Champ label="Départ prévu" type="date" value={depart} onChange={setDepart} />
          {isEdit && <Champ label="Retour prévu" type="date" min={depart || undefined} value={retour} onChange={setRetour} erreur={show('retour')} />}
        </GrilleChamps>

        <div>
          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
            <span className="label !mb-0">Demandeurs<span aria-hidden className="text-red-700 dark:text-red-400"> *</span> <span className="font-normal text-gray-500 dark:text-gray-400">(prénom et nom)</span></span>
            {clientName && !clientListed && <ActionLibelle onClick={addClient}>Ajouter {clientName}</ActionLibelle>}
          </div>
          <div className="space-y-2">
            {rows.map((r, i) => (
              <div key={r.key} className="flex items-center gap-1.5">
                <TextField fullWidth placeholder="Par exemple : Awa Diallo" value={r.name}
                  inputRef={(el: HTMLInputElement | null) => { inputs.current[r.key] = el }}
                  error={!!show('demandeurs') && i === 0}
                  onChange={(e) => setRows((rs) => rs.map((x) => (x.key === r.key ? { ...x, name: e.target.value } : x)))}
                  onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (r.name.trim() && i === rows.length - 1) addRow() } }}
                  slotProps={{
                    input: { startAdornment: <InputAdornment position="start"><span className="w-4 text-right text-xs font-semibold tabular-nums text-gray-500 dark:text-gray-400">{i + 1}</span></InputAdornment> },
                    htmlInput: { 'aria-label': `Demandeur ${i + 1}` },
                  }} />
                {rows.length > 1 && (
                  <IconButton aria-label={`Retirer le demandeur ${i + 1}`} onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))}
                    sx={{ width: 40, height: 40, flexShrink: 0, color: 'text.secondary', '&:hover': { color: 'error.main' } }}>
                    <X size={18} />
                  </IconButton>
                )}
              </div>
            ))}
          </div>
          <Button startIcon={<Plus size={18} />} onClick={() => addRow()} sx={{ mt: 1, ml: -1 }}>Ajouter un demandeur</Button>
          {show('demandeurs') && <p role="alert" className="mx-0.5 mt-1 text-[0.8rem] text-red-700 dark:text-red-400">{show('demandeurs')}</p>}
        </div>

        <div className="grid grid-cols-1 items-end gap-4 sm:grid-cols-3">
          <ChampMontant label="Frais consulaires par personne" value={fraisConsulaires || null} onChange={(n) => setFraisConsulaires(n ?? 0)} zeroVide />
          <ChampMontant label="Frais de service par personne" value={fraisService || null} onChange={(n) => setFraisService(n ?? 0)} zeroVide />
          <div className="rounded-[10px] bg-[#F3F6FB] px-4 py-2 dark:bg-[#151f35]">
            <div className="text-xs text-gray-600 dark:text-gray-400">Total pour {nb} {nb > 1 ? 'personnes' : 'personne'}</div>
            <div className="text-lg font-bold tabular-nums text-[var(--ut-navy)] dark:text-[var(--ut-bleu)]">{money(total)}</div>
            {tva > 0 && <div className="text-xs text-gray-600 dark:text-gray-400">Dont TVA {tauxTexte(taux!)} des frais de service : {money(tva)}</div>}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <ChampFournisseur f={fournisseur} erreur={show('fournisseur')} className="" />
        </div>

        {isEdit && <Champ label="Notes internes" Icone={StickyNote} lignes={2} value={notes} onChange={setNotes} />}

        <p className="text-xs text-gray-500 dark:text-gray-400">
          {isEdit ? 'Passeport et identité se modifient sur la carte de chaque demandeur.' : 'Passeport, photo et pièces se complètent ensuite sur la fiche.'}
        </p>
      </div>
      <PiedFormulaire onAnnuler={onCancel} enCours={submitting} orange={!isEdit} IconeAction={Save} libelle={isEdit ? 'Enregistrer' : 'Créer la demande'} />
    </form>
  )
}

export default DemandeVisaForm
