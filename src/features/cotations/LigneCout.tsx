// src/features/cotations/LigneCout.tsx
// Une ligne de « Ce que ça vous coûte » : la prestation et son coût sur la première ligne,
// puis comment elle se compte (par personne, par chambre, par véhicule, pour le groupe),
// combien de fois (nuits, jours, repas…) et, si besoin, le coût enfant, la chambre single
// et la formule. Un hôtel se compte en chambre single, double, triple ou quadruple. Le montant pour tout le voyage s'affiche à droite.
import React from 'react'
import IconButton from '@mui/material/IconButton'
import InputAdornment from '@mui/material/InputAdornment'
import MenuItem from '@mui/material/MenuItem'
import Select from '@mui/material/Select'
import TextField from '@mui/material/TextField'
import { MoreHorizontal, StickyNote, Tag, Truck, X } from '../../ui/icons'
import { Champ, ChampListe } from '../../ui/Champs'
import { useMontant } from '../../ui/Montant'
import { money, nombreFr } from '../../lib/helpers'
import { ChampPrestation, type Suggestion } from './ChampPrestation'
import { CATEGORIES, POUR, UNITES, pourDe, type CotationLigne, type Devise, type Formule, type Unite } from './types'

// Listes dont le choix vide a un nom (« fois », « Toutes ») : on l'affiche
const vide0 = { inputLabel: { shrink: true }, select: { displayEmpty: true } } as const

/** Champ montant compact, avec son libellé dans le cadre. */
function PetitMontant({ label, value, onChange, decimales = 0, zeroVide = true, placeholder, width, fin, ...rest }: {
  label: string
  value: number | null
  onChange: (n: number | null) => void
  decimales?: number
  zeroVide?: boolean
  placeholder?: string
  width: number
  fin?: string
  'data-l'?: number
  'data-c'?: string
}) {
  const m = useMontant(value, onChange, zeroVide, decimales)
  return (
    <TextField size="small" label={label} value={m.value} onChange={(e) => m.onChange(e.target.value)} onFocus={m.onFocus} onBlur={m.onBlur}
      placeholder={placeholder} sx={{ width }}
      slotProps={{
        inputLabel: { shrink: true },
        htmlInput: { inputMode: m.inputMode, className: 'text-right tabular-nums', ...rest },
        input: fin ? { endAdornment: <InputAdornment position="end"><span className="text-xs font-semibold">{fin}</span></InputAdornment> } : undefined,
      }} />
  )
}

/** Coût unitaire et sa devise. Les attributs data-l / data-c servent à passer d'un champ à l'autre avec Entrée. */
function CoutLigne({ i, value, devise, onChange, onDevise, onKeyDown }: {
  i: number; value: number; devise: Devise
  onChange: (n: number | null) => void; onDevise: (d: Devise) => void; onKeyDown: (e: React.KeyboardEvent) => void
}) {
  const m = useMontant(value, onChange, true, devise === 'EUR' ? 2 : 0)
  return (
    <TextField fullWidth value={m.value} onChange={(e) => m.onChange(e.target.value)} onFocus={m.onFocus} onBlur={m.onBlur} onKeyDown={onKeyDown} placeholder="0" autoComplete="off"
      slotProps={{
        htmlInput: { inputMode: m.inputMode, 'data-l': i, 'data-c': 'cout', 'aria-label': `Coût ${i + 1}`, className: 'text-right font-semibold tabular-nums' },
        input: {
          endAdornment: (
            <InputAdornment position="end">
              <Select variant="standard" disableUnderline value={devise} onChange={(e) => onDevise(e.target.value as Devise)}
                inputProps={{ 'aria-label': `Devise du coût ${i + 1}` }} sx={{ fontSize: 13, fontWeight: 600, '& .MuiSelect-select': { py: 0, pr: '20px !important' } }}>
                <MenuItem value="XOF">XOF</MenuItem>
                <MenuItem value="EUR">EUR</MenuItem>
              </Select>
            </InputAdornment>
          ),
        },
      }} />
  )
}

export type ContexteLigne = {
  enfants: boolean
  individuelles: boolean
  formules: Formule[]
  /** Nuits et jours du voyage, pour remplir la quantité quand on choisit l'unité */
  nuits: number
  jours: number
  tried: boolean
}

export function LigneCout({ i, l, montant, ctx, ouvert, onBasculer, onChange, onRetirer, onEntree, focusCout }: {
  i: number
  l: CotationLigne
  /** Montant pour tout le voyage, en XOF */
  montant: number | null
  ctx: ContexteLigne
  ouvert: boolean
  onBasculer: () => void
  onChange: (patch: Partial<CotationLigne>) => void
  onRetirer: () => void
  onEntree: (e: React.KeyboardEvent) => void
  focusCout: () => void
}) {
  const vide = !l.prestation.trim() && !Number(l.cout_unitaire)
  const resume = [l.fournisseur, l.categorie, l.note].filter(Boolean).join(', ')
  const parPersonne = l.type === 'variable' || l.type === 'chambre'
  // Une ligne déjà en chambre single n'a pas de prix « single » à part : c'est son coût
  const single = l.type === 'chambre' && Number(l.capacite) === 1
  const part = l.type === 'chambre' ? (Number(l.cout_unitaire) || 0) / Math.max(1, Number(l.capacite) || 2) : Number(l.cout_unitaire) || 0
  const dev = l.devise === 'EUR' ? 'EUR' : 'XOF'
  const quantite = Number(l.quantite) || 0

  // Quantité proposée à partir des dates quand on choisit les nuits ou les jours
  const quantitePour = (u: Unite | null, q: number) =>
    q === 1 && u === 'nuit' && ctx.nuits > 0 ? ctx.nuits : q === 1 && u === 'jour' && ctx.jours > 0 ? ctx.jours : q

  const choisir = (s: Suggestion) => {
    const unite = (s.unite ?? null) as Unite | null
    onChange({
      prestation: s.prestation, fournisseur: s.fournisseur ?? '', categorie: s.categorie ?? '',
      cout_unitaire: Number(s.cout_unitaire) || 0, devise: s.devise === 'EUR' ? 'EUR' : 'XOF', type: s.type, capacite: s.capacite ?? null,
      unite, quantite: quantitePour(unite, Number(l.quantite) || 1),
      cout_enfant: s.cout_enfant ?? null, cout_individuelle: s.cout_individuelle ?? null,
    })
    focusCout()
  }

  const changerPour = (v: string) => {
    const p = POUR.find((x) => x.value === v) ?? POUR[0]
    onChange({
      type: p.type,
      capacite: p.type === 'chambre' ? p.capacite ?? 2 : p.type === 'vehicule' ? (l.type === 'vehicule' ? l.capacite ?? null : null) : null,
      ...(p.type === 'fixe' || p.type === 'vehicule' ? { cout_enfant: null, cout_individuelle: null } : {}),
    })
  }

  return (
    <div className="rounded-xl border border-[#052468]/[0.1] p-3 dark:border-white/[0.1]">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 sm:grid-cols-[minmax(0,1fr)_180px_auto]">
        <div className="col-span-2 sm:col-span-1">
          <ChampPrestation i={i} value={l.prestation} erreur={ctx.tried && !vide && !l.prestation.trim()}
            onChange={(v) => onChange({ prestation: v })} onChoisir={choisir} onSuivant={focusCout} />
        </div>
        <CoutLigne i={i} value={l.cout_unitaire} devise={dev} onChange={(n) => onChange({ cout_unitaire: n ?? 0 })}
          onDevise={(d) => onChange({ devise: d })} onKeyDown={onEntree} />
        <div className="flex justify-end">
          <IconButton aria-expanded={ouvert} aria-label={`Fournisseur et note, coût ${i + 1}`} title="Fournisseur, catégorie, note"
            onClick={onBasculer} sx={{ color: ouvert || resume ? 'var(--ut-orange-texte)' : undefined }}><MoreHorizontal size={20} /></IconButton>
          <IconButton aria-label={`Supprimer le coût ${i + 1}`} onClick={onRetirer} sx={{ '&:hover': { color: 'error.main' } }}><X size={20} /></IconButton>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <TextField select size="small" label="Compté" value={pourDe(l)} onChange={(e) => changerPour(e.target.value)} sx={{ width: 196 }}>
          {POUR.map((p) => <MenuItem key={p.value} value={p.value}>{p.label}</MenuItem>)}
        </TextField>
        {l.type === 'vehicule' && (
          <PetitMontant label="Places" width={92} value={l.capacite ?? null} placeholder="Toutes"
            onChange={(n) => onChange({ capacite: n ? Math.min(500, Math.floor(n)) : null })} />
        )}
        <span aria-hidden className="text-sm text-gray-500 dark:text-gray-400">×</span>
        <PetitMontant label="Quantité" width={84} decimales={2} zeroVide={false} value={l.quantite}
          onChange={(n) => onChange({ quantite: n ?? 1 })} />
        <TextField select size="small" label="Unité" value={l.unite ?? ''} sx={{ width: 112 }} slotProps={vide0}
          onChange={(e) => { const u = (e.target.value || null) as Unite | null; onChange({ unite: u, quantite: quantitePour(u, Number(l.quantite) || 1) }) }}>
          {UNITES.map((u) => <MenuItem key={u.value} value={u.value}>{quantite > 1 ? u.plusieurs : u.un}</MenuItem>)}
        </TextField>
        {ctx.enfants && parPersonne && (
          <PetitMontant label="Coût enfant" width={138} value={l.cout_enfant ?? null} fin={dev}
            placeholder={nombreFr(Math.round(part))} onChange={(n) => onChange({ cout_enfant: n })} />
        )}
        {ctx.individuelles && parPersonne && !single && (
          <PetitMontant label={l.type === 'chambre' ? 'Chambre single' : 'En single'} width={150} value={l.cout_individuelle ?? null} fin={dev}
            placeholder={nombreFr(Number(l.cout_unitaire) || 0)} onChange={(n) => onChange({ cout_individuelle: n })} />
        )}
        {ctx.formules.length > 1 && (
          <TextField select size="small" label="Formule" value={l.formule ?? ''} onChange={(e) => onChange({ formule: e.target.value || null })} sx={{ width: 160 }} slotProps={vide0}>
            <MenuItem value="">Toutes</MenuItem>
            {ctx.formules.map((f, k) => <MenuItem key={f.cle} value={f.cle}>{f.nom || `Formule ${k + 1}`}</MenuItem>)}
          </TextField>
        )}
        {montant !== null && montant > 0 && (
          <span className="ml-auto text-right text-[13px] text-gray-600 dark:text-gray-400">
            Pour le voyage : <strong className="tabular-nums text-gray-800 dark:text-gray-100">{money(montant)}</strong>
          </span>
        )}
      </div>

      {ouvert ? (
        <div className="mt-3 grid grid-cols-1 gap-4 rounded-[10px] bg-[#F3F6FB] p-3 dark:bg-[#151f35] sm:grid-cols-3">
          <Champ label="Fournisseur" Icone={Truck} maxLength={150} value={l.fournisseur ?? ''} onChange={(v) => onChange({ fournisseur: v })} />
          <ChampListe label="Catégorie" Icone={Tag} vide="Aucune" value={l.categorie ?? ''} onChange={(v) => onChange({ categorie: v })}
            options={l.categorie && !CATEGORIES.includes(l.categorie) ? [...CATEGORIES, l.categorie] : CATEGORIES} />
          <Champ label="Note interne" Icone={StickyNote} maxLength={255} value={l.note ?? ''} onChange={(v) => onChange({ note: v })} />
        </div>
      ) : resume && (
        <p className="mt-2 px-0.5 text-[13px] text-gray-500 dark:text-gray-400">{resume}</p>
      )}
    </div>
  )
}
