// src/ui/Champs.tsx
// Formulaires Material : libellé en gras au-dessus d'un champ à contour, icône à gauche,
// message d'erreur ou d'aide dessous, grille de deux ou trois colonnes, pied
// « Annuler / Enregistrer » collé en bas des fenêtres.
//
//   Prénom              Nom *
//   [icône  Awa     ]   [icône  Diop    ]
//   Téléphone           Email
//   [icône  77 000…  ]   [icône          ]
//   -------------------------------------
//                     Annuler  Enregistrer
import React, { useId } from 'react'
import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'
import Checkbox from '@mui/material/Checkbox'
import CircularProgress from '@mui/material/CircularProgress'
import Collapse from '@mui/material/Collapse'
import FormControlLabel from '@mui/material/FormControlLabel'
import InputAdornment from '@mui/material/InputAdornment'
import MenuItem from '@mui/material/MenuItem'
import Radio from '@mui/material/Radio'
import RadioGroup from '@mui/material/RadioGroup'
import TextField from '@mui/material/TextField'
import { Check, ChevronDown, Upload as FileUp, type IconComponent } from './icons'
import { cx } from '../lib/helpers'
import { useMontant } from './Montant'
import { SaisieDate } from './DatePickerInput'

/* ─── Libellé ───────────────────────────────────────────────────────── */

function Libelle({ htmlFor, id, requis, actions, children }: { htmlFor?: string; id?: string; requis?: boolean; actions?: React.ReactNode; children: React.ReactNode }) {
  const libelle = (
    <label htmlFor={htmlFor} id={id} className={cx('label', !!actions && '!mb-0')}>
      {children}
      {requis && <span aria-hidden className="text-red-700 dark:text-red-400"> *</span>}
    </label>
  )
  if (!actions) return libelle
  return <div className="mb-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">{libelle}<span className="flex items-center gap-3">{actions}</span></div>
}

/** Petit lien d'action posé à droite d'un libellé (« Tout », « La moitié »). */
export function ActionLibelle({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return <button type="button" onClick={onClick} className="text-[13px] font-semibold text-[var(--ut-navy)] hover:underline dark:text-[var(--ut-bleu)]">{children}</button>
}

const icone = (Icone: IconComponent | undefined, haut?: boolean) => Icone ? (
  <InputAdornment position="start" sx={haut ? { alignSelf: 'flex-start', mt: '10px' } : undefined}><Icone size={18} /></InputAdornment>
) : undefined

/* ─── Champ de saisie ───────────────────────────────────────────────── */

export type ChampProps = {
  label: React.ReactNode
  /** Liens à droite du libellé (« Revenir au texte proposé »). */
  actions?: React.ReactNode
  value: string
  onChange: (valeur: string) => void
  requis?: boolean
  Icone?: IconComponent
  /** Message d'erreur : le contour passe au rouge. Rien (ou false) quand tout va bien. */
  erreur?: string | false
  /** Petite phrase d'aide sous le champ. */
  aide?: React.ReactNode
  type?: React.HTMLInputTypeAttribute
  placeholder?: string
  /** Zone de texte sur plusieurs lignes. */
  lignes?: number
  maxLength?: number
  min?: string | number
  max?: string | number
  step?: string | number
  inputMode?: React.HTMLAttributes<HTMLInputElement>['inputMode']
  autoComplete?: string
  autoFocus?: boolean
  disabled?: boolean
  /** Contenu à droite du champ (unité, bouton). */
  fin?: React.ReactNode
  /** Propositions pendant la saisie (fournisseurs déjà utilisés…). */
  suggestions?: string[]
  readOnly?: boolean
  onBlur?: () => void
  onKeyDown?: (e: React.KeyboardEvent<HTMLDivElement>) => void
  inputRef?: React.Ref<HTMLInputElement | HTMLTextAreaElement>
  /** Texte aligné à droite, chiffres de même largeur (montants, quantités). */
  chiffres?: boolean
  name?: string
  id?: string
  className?: string
}

export function Champ({
  label, actions, value, onChange, requis, Icone, erreur, aide, type = 'text', placeholder, lignes, maxLength, min, max, step,
  inputMode, autoComplete, autoFocus, disabled, fin, suggestions, readOnly, onBlur, onKeyDown, inputRef, chiffres, name, id: idDonne, className,
}: ChampProps) {
  const auto = useId()
  const id = idDonne ?? auto
  // Les dates passent par le calendrier d'Hironda, pas par celui du navigateur.
  if (type === 'date') return (
    <div className={cx('min-w-0', className)}>
      <Libelle htmlFor={id} requis={requis} actions={actions}>{label}</Libelle>
      <SaisieDate id={id} value={value} onChange={onChange} requis={requis} disabled={disabled || readOnly} autoFocus={autoFocus} onBlur={onBlur}
        min={typeof min === 'string' ? min : undefined} max={typeof max === 'string' ? max : undefined}
        error={!!erreur} helperText={erreur || aide || undefined} />
    </div>
  )
  return (
    <div className={cx('min-w-0', className)}>
      <Libelle htmlFor={id} requis={requis} actions={actions}>{label}</Libelle>
      <TextField id={id} name={name} fullWidth type={type} value={value} onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder} required={requis} autoFocus={autoFocus} disabled={disabled}
        error={!!erreur} helperText={erreur || aide || undefined}
        multiline={!!lignes} minRows={lignes} onBlur={onBlur} onKeyDown={onKeyDown} inputRef={inputRef}
        slotProps={{
          input: {
            readOnly,
            startAdornment: icone(Icone, !!lignes),
            endAdornment: fin ? <InputAdornment position="end">{fin}</InputAdornment> : undefined,
          },
          htmlInput: {
            maxLength, min, max, step, inputMode, autoComplete,
            list: suggestions?.length ? `${id}-s` : undefined,
            className: chiffres ? 'text-right tabular-nums' : undefined,
          },
        }} />
      {!!suggestions?.length && <datalist id={`${id}-s`}>{suggestions.map((s) => <option key={s} value={s} />)}</datalist>}
    </div>
  )
}

/** Libellé, contrôle sur mesure (recherche de client, compteur…), puis erreur ou aide. */
export function ChampLibre({ label, htmlFor, requis, erreur, aide, children, className }: {
  label: React.ReactNode
  /** id du contrôle, pour qu'un clic sur le libellé y place le curseur. */
  htmlFor?: string
  requis?: boolean
  erreur?: string | false
  aide?: React.ReactNode
  children: React.ReactNode
  className?: string
}) {
  return (
    <div className={cx('min-w-0', className)}>
      <Libelle htmlFor={htmlFor} requis={requis}>{label}</Libelle>
      {children}
      {(erreur || aide) && (
        <p role={erreur ? 'alert' : undefined} className={cx('mx-0.5 mt-1 text-[13px]', erreur ? 'text-red-700 dark:text-red-400' : 'text-gray-500 dark:text-gray-400')}>{erreur || aide}</p>
      )}
    </div>
  )
}

/* ─── Montant ───────────────────────────────────────────────────────── */

/** Montant : « 45 000 » au repos, chiffres bruts pendant la saisie, devise à droite. */
export function ChampMontant({ label, value, onChange, devise = 'XOF', zeroVide = false, decimales = 0, requis, Icone, erreur, aide, placeholder = '0', autoFocus, disabled, actions, grand, className }: {
  label: React.ReactNode
  /** Liens à droite du libellé (« Tout », « La moitié »). */
  actions?: React.ReactNode
  /** Chiffres plus grands, pour le montant principal d'un encaissement. */
  grand?: boolean
  value: number | null
  onChange: (n: number | null) => void
  devise?: string
  zeroVide?: boolean
  decimales?: number
  requis?: boolean
  Icone?: IconComponent
  erreur?: string | false
  aide?: React.ReactNode
  placeholder?: string
  autoFocus?: boolean
  disabled?: boolean
  className?: string
}) {
  const id = useId()
  const m = useMontant(value, onChange, zeroVide, decimales)
  return (
    <div className={cx('min-w-0', className)}>
      <Libelle htmlFor={id} requis={requis} actions={actions}>{label}</Libelle>
      <TextField id={id} fullWidth value={m.value} onChange={(e) => m.onChange(e.target.value)} onFocus={m.onFocus} onBlur={m.onBlur}
        placeholder={placeholder} required={requis} autoFocus={autoFocus} disabled={disabled} autoComplete="off"
        error={!!erreur} helperText={erreur || aide || undefined}
        slotProps={{
          input: {
            startAdornment: icone(Icone),
            endAdornment: devise ? <InputAdornment position="end"><span className="text-[13px] font-semibold">{devise}</span></InputAdornment> : undefined,
          },
          htmlInput: { inputMode: m.inputMode, className: cx('text-right font-semibold tabular-nums', grand && '!text-lg') },
        }} />
    </div>
  )
}

/* ─── Choix ─────────────────────────────────────────────────────────── */

export type Option<V extends string = string> = { value: V; label: React.ReactNode; Icone?: IconComponent; aide?: React.ReactNode; disabled?: boolean; logo?: React.ReactNode }

/**
 * Choix en pastilles (puces de choix Material) : un seul choix possible.
 * De vrais boutons radio cachés : flèches du clavier et lecteurs d'écran fonctionnent.
 */
export function Pastilles<V extends string>({ label, options, value, onChange, requis, erreur, aide, className }: {
  label: React.ReactNode
  options: Option<V>[]
  value: V
  onChange: (v: V) => void
  requis?: boolean
  erreur?: string | false
  aide?: React.ReactNode
  className?: string
}) {
  const nom = useId()
  return (
    <fieldset className={cx('min-w-0', className)}>
      <legend className="label">{label}{requis && <span aria-hidden className="text-red-700 dark:text-red-400"> *</span>}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => {
          const on = value === o.value
          return (
            <label key={o.value} className={cx(
              'inline-flex min-h-[36px] cursor-pointer select-none items-center gap-1.5 rounded-full border px-3.5 text-sm font-semibold transition-colors',
              'has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[var(--ut-bleu)]',
              on ? 'border-transparent bg-[#265EF2] text-white dark:bg-[var(--ut-bleu)] dark:text-[#052468]'
                : 'border-[#052468]/20 text-gray-700 hover:bg-[#052468]/[0.05] dark:border-white/[0.16] dark:text-gray-200 dark:hover:bg-white/[0.06]',
              o.disabled && 'pointer-events-none opacity-50')}>
              <input type="radio" name={nom} className="sr-only" checked={on} disabled={o.disabled} onChange={() => onChange(o.value)} />
              {o.logo ?? (on ? <Check size={16} /> : o.Icone ? <o.Icone size={16} /> : null)}
              {o.label}
            </label>
          )
        })}
      </div>
      {(erreur || aide) && <p className={cx('mx-0.5 mt-1 text-[13px]', erreur ? 'text-red-700 dark:text-red-400' : 'text-gray-500 dark:text-gray-400')}>{erreur || aide}</p>}
    </fieldset>
  )
}

/** Choix en cartes : un titre et une phrase par option, la carte choisie bordée de marine avec une coche. */
export function CartesChoix<V extends string>({ label, options, value, onChange, cols = 2, className }: {
  label: React.ReactNode
  options: Option<V>[]
  value: V
  onChange: (v: V) => void
  cols?: 1 | 2 | 3
  className?: string
}) {
  const nom = useId()
  return (
    <fieldset className={cx('min-w-0', className)}>
      <legend className="label">{label}</legend>
      <div className={cx('grid grid-cols-1 gap-2', cols === 2 && 'sm:grid-cols-2', cols === 3 && 'sm:grid-cols-3')}>
        {options.map((o) => {
          const on = value === o.value
          return (
            <label key={o.value} className={cx(
              // Trois cartes côte à côte : l'icône au-dessus, la phrase a toute la largeur
              'relative flex cursor-pointer gap-3 rounded-xl border p-3 pr-9 transition-colors', cols === 3 && 'sm:flex-col sm:gap-2 sm:pr-3',
              'has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[var(--ut-bleu)]',
              on ? 'border-[var(--ut-navy)] bg-[#052468]/[0.04] shadow-[inset_0_0_0_1px_var(--ut-navy)] dark:border-[var(--ut-bleu)] dark:bg-white/[0.05] dark:shadow-[inset_0_0_0_1px_var(--ut-bleu)]'
                : 'border-[#052468]/20 hover:border-[#052468]/40 dark:border-white/[0.16] dark:hover:border-white/30',
              o.disabled && 'pointer-events-none opacity-50')}>
              <input type="radio" name={nom} className="sr-only" checked={on} disabled={o.disabled} onChange={() => onChange(o.value)} />
              {o.Icone && (
                <span aria-hidden className={cx('inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px]', on ? 'bg-[#265EF2] text-white dark:bg-[var(--ut-bleu)] dark:text-[#052468]' : 'bg-[#052468]/[0.06] text-[var(--ut-navy)] dark:bg-white/[0.07] dark:text-[var(--ut-bleu)]')}>
                  <o.Icone size={18} />
                </span>
              )}
              <span className="min-w-0">
                <span className="block text-[14px] font-semibold text-gray-900 dark:text-gray-100">{o.label}</span>
                {o.aide && <span className="block text-[13px] text-gray-500 dark:text-gray-400">{o.aide}</span>}
              </span>
              {on && <Check size={18} className="absolute right-3 top-3 text-[var(--ut-navy)] dark:text-[var(--ut-bleu)]" />}
            </label>
          )
        })}
      </div>
    </fieldset>
  )
}

/** Boutons radio Material, chacun avec une phrase d'explication possible. */
export function ChoixRadio<V extends string>({ label, options, value, onChange, className }: {
  label?: React.ReactNode
  options: Option<V>[]
  value: V
  onChange: (v: V) => void
  className?: string
}) {
  const id = useId()
  return (
    <div className={cx('min-w-0', className)}>
      {label && <p id={id} className="label">{label}</p>}
      <RadioGroup value={value} onChange={(_, v) => onChange(v as V)} aria-labelledby={label ? id : undefined} sx={{ gap: 0.5 }}>
        {options.map((o) => (
          <FormControlLabel key={o.value} value={o.value} disabled={o.disabled} control={<Radio size="small" sx={{ mt: o.aide ? -0.75 : 0 }} />}
            sx={{ alignItems: o.aide ? 'flex-start' : 'center', mr: 0, ml: -0.75 }}
            label={(
              <span className="block py-0.5">
                <span className="block text-[14px] font-medium text-gray-900 dark:text-gray-100">{o.label}</span>
                {o.aide && <span className="block text-[13px] text-gray-500 dark:text-gray-400">{o.aide}</span>}
              </span>
            )} />
        ))}
      </RadioGroup>
    </div>
  )
}

/** Case à cocher Material, avec une phrase d'explication possible. */
export function CaseACocher({ label, aide, checked, onChange, disabled, className }: {
  label: React.ReactNode
  aide?: React.ReactNode
  checked: boolean
  onChange: (oui: boolean) => void
  disabled?: boolean
  className?: string
}) {
  return (
    <FormControlLabel disabled={disabled} className={className}
      control={<Checkbox size="small" checked={checked} onChange={(e) => onChange(e.target.checked)} sx={{ mt: aide ? -0.75 : 0 }} />}
      sx={{ alignItems: aide ? 'flex-start' : 'center', mr: 0, ml: -0.75 }}
      label={(
        <span className="block py-0.5">
          <span className="block text-[14px] font-medium text-gray-900 dark:text-gray-100">{label}</span>
          {aide && <span className="block text-[13px] text-gray-500 dark:text-gray-400">{aide}</span>}
        </span>
      )} />
  )
}

/* ─── Liste de choix ────────────────────────────────────────────────── */

export type Choix = string | { value: string; label: React.ReactNode; disabled?: boolean; logo?: React.ReactNode }

export function ChampListe({ label, value, onChange, options, vide, requis, Icone, erreur, aide, disabled, className }: {
  label: React.ReactNode
  value: string
  onChange: (valeur: string) => void
  options: Choix[]
  /** Libellé du choix vide (« Non précisé ») ; sans lui, un choix est obligatoire. */
  vide?: string
  requis?: boolean
  Icone?: IconComponent
  erreur?: string | false
  aide?: React.ReactNode
  disabled?: boolean
  className?: string
}) {
  const id = useId()
  return (
    <div className={cx('min-w-0', className)}>
      <Libelle id={`${id}-l`} requis={requis}>{label}</Libelle>
      <TextField select id={id} fullWidth value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled}
        error={!!erreur} helperText={erreur || aide || undefined}
        slotProps={{
          input: { startAdornment: icone(Icone) },
          select: {
            labelId: `${id}-l`,
            displayEmpty: vide != null,
            MenuProps: { slotProps: { paper: { sx: { maxHeight: 320 } } } },
          },
        }}>
        {vide != null && <MenuItem value=""><span className="text-gray-500 dark:text-gray-400">{vide}</span></MenuItem>}
        {options.map((o) => {
          const c: Exclude<Choix, string> = typeof o === 'string' ? { value: o, label: o } : o
          return <MenuItem key={c.value} value={c.value} disabled={c.disabled}>{c.logo ? <span className="inline-flex items-center gap-2.5">{c.logo}{c.label}</span> : c.label}</MenuItem>
        })}
      </TextField>
    </div>
  )
}

/** Plusieurs choix dans une liste (les personnes d'une tâche). Le choix vide (« Toute l'équipe ») retire les autres. */
export function ChampPlusieurs({ label, values, onChange, options, vide, Icone, aide, className }: {
  label: React.ReactNode
  values: string[]
  onChange: (valeurs: string[]) => void
  options: { value: string; label: string }[]
  vide: string
  Icone?: IconComponent
  aide?: React.ReactNode
  className?: string
}) {
  const id = useId()
  const choix = (l: string, coche: boolean) => <><Checkbox size="small" checked={coche} tabIndex={-1} disableRipple sx={{ p: 0, mr: 1.25 }} />{l}</>
  return (
    <div className={cx('min-w-0', className)}>
      <Libelle id={`${id}-l`}>{label}</Libelle>
      <TextField select id={id} fullWidth value={values} helperText={aide || undefined}
        onChange={(e) => { const v = e.target.value as unknown as string[]; onChange(v.includes('') ? [] : v) }}
        slotProps={{
          input: { startAdornment: icone(Icone) },
          select: {
            labelId: `${id}-l`, multiple: true, displayEmpty: true,
            renderValue: (v) => (v as string[]).length ? options.filter((o) => (v as string[]).includes(o.value)).map((o) => o.label).join(', ') : vide,
            MenuProps: { slotProps: { paper: { sx: { maxHeight: 320 } } } },
          },
        }}>
        <MenuItem value="">{choix(vide, values.length === 0)}</MenuItem>
        {options.map((o) => <MenuItem key={o.value} value={o.value}>{choix(o.label, values.includes(o.value))}</MenuItem>)}
      </TextField>
    </div>
  )
}

/* ─── Mise en page ──────────────────────────────────────────────────── */

/** Champs côte à côte : une colonne sur téléphone, deux ou trois ensuite. */
export function GrilleChamps({ cols = 2, children, className }: { cols?: 2 | 3; children: React.ReactNode; className?: string }) {
  return <div className={cx('grid grid-cols-1 gap-4', cols === 3 ? 'sm:grid-cols-3' : 'sm:grid-cols-2', className)}>{children}</div>
}

/** Un groupe de champs avec son titre (« Identité », « Voyage »). */
export function GroupeChamps({ titre, aide, children, className }: { titre: string; aide?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <fieldset className={cx('min-w-0', className)}>
      <legend className="text-[15px] font-bold text-[var(--ut-navy)] dark:text-white">{titre}</legend>
      {aide && <p className="mt-0.5 text-sm text-gray-500 dark:text-gray-400">{aide}</p>}
      <div className="mt-3 space-y-4">{children}</div>
    </fieldset>
  )
}

/** Champs facultatifs repliés derrière un bouton (« Passeport, adresse et notes »). */
export function Depliant({ label, ouvert, onBasculer, children }: { label: string; ouvert: boolean; onBasculer: () => void; children: React.ReactNode }) {
  const id = useId()
  return (
    <div>
      <Button variant="text" onClick={onBasculer} aria-expanded={ouvert} aria-controls={id} sx={{ ml: -1, px: 1, minHeight: { xs: 44, sm: 36 } }}
        startIcon={<ChevronDown size={20} className={cx('transition-transform', ouvert && 'rotate-180')} />}>
        {label}
      </Button>
      <Collapse in={ouvert} id={id}>
        <div className="pt-3">{children}</div>
      </Collapse>
    </div>
  )
}

/** Erreur renvoyée par le serveur à l'enregistrement. */
export function ErreurFormulaire({ children }: { children?: React.ReactNode }) {
  if (!children) return null
  return <Alert severity="error" sx={{ borderRadius: '10px' }}>{children}</Alert>
}

/** Pied d'une fenêtre sans formulaire (import, aperçu) : mêmes place et trait que PiedFormulaire. */
export function PiedFenetre({ children }: { children: React.ReactNode }) {
  return <div className="ut-pied-form">{children}</div>
}

/** Grand cadre pointillé pour choisir un fichier (Excel, PDF, photo). */
export function ZoneFichier({ accept, onFichier, enCours, titre, aide, Icone = FileUp, label = 'Fichier à importer' }: {
  accept: string
  onFichier: (f: File) => void
  enCours?: boolean
  titre: string
  aide?: React.ReactNode
  Icone?: IconComponent
  label?: string
}) {
  const ref = React.useRef<HTMLInputElement>(null)
  return (
    <>
      <input ref={ref} type="file" accept={accept} className="hidden" aria-label={label}
        onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onFichier(f) }} />
      <button type="button" disabled={enCours} onClick={() => ref.current?.click()}
        className="flex w-full flex-col items-center gap-2 rounded-xl border-2 border-dashed border-[#052468]/20 bg-[#F8FAFD] px-4 py-8 text-gray-600 transition-colors hover:border-[var(--ut-navy)] hover:bg-[#052468]/[0.03] dark:border-white/[0.16] dark:bg-white/[0.02] dark:text-gray-300 dark:hover:border-[var(--ut-bleu)]">
        <span aria-hidden className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-[#052468]/[0.07] text-[var(--ut-navy)] dark:bg-white/[0.08] dark:text-[var(--ut-bleu)]">
          {enCours ? <CircularProgress size={22} color="inherit" /> : <Icone size={24} />}
        </span>
        <span className="text-[14px] font-semibold text-gray-900 dark:text-gray-100">{titre}</span>
        {aide && <span className="text-[13px] text-gray-500 dark:text-gray-400">{aide}</span>}
      </button>
    </>
  )
}

/**
 * Pied du formulaire : « Annuler » en contour, l'action en marine plein.
 * Dans une fenêtre, il reste collé en bas pendant qu'on fait défiler les champs.
 */
export function PiedFormulaire({ onAnnuler, enCours, libelle = 'Enregistrer', IconeAction, annuler = 'Annuler', gauche, desactive, danger, orange }: {
  /** Action destructrice (annuler un paiement) : bouton rouge. */
  danger?: boolean
  /** Action commerciale principale (encaisser, réserver) : bouton orange de la marque. */
  orange?: boolean
  onAnnuler?: () => void
  enCours?: boolean
  libelle?: string
  IconeAction?: IconComponent
  annuler?: string
  /** Contenu à gauche (supprimer, rappel). */
  gauche?: React.ReactNode
  desactive?: boolean
}) {
  const taille = { minHeight: { xs: 44, sm: 40 }, px: 2.5 }
  return (
    <div className="ut-pied-form">
      {gauche && <div className="mr-auto">{gauche}</div>}
      {onAnnuler && <Button variant="outlined" onClick={onAnnuler} disabled={enCours} sx={taille}>{annuler}</Button>}
      <Button type="submit" variant="contained" color={danger ? 'error' : orange ? 'secondary' : 'primary'} disabled={enCours || desactive} sx={taille}
        startIcon={enCours ? <CircularProgress size={16} color="inherit" /> : IconeAction ? <IconeAction size={18} /> : undefined}>
        {libelle}
      </Button>
    </div>
  )
}
