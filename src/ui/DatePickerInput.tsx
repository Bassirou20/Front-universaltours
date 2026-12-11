// src/ui/DatePickerInput.tsx
// Saisie de date aux couleurs d'Hironda, à la place du calendrier du navigateur.
// On tape « 12/03/2027 », ou on choisit dans le calendrier ; un clic sur le mois
// ouvre les années puis les mois, pour aller vite loin dans le passé (date de naissance).
//
//   [ 12/03/2027          (cal) ]
//   +---------------------------+
//   | Mars 2027 v        <   >  |
//   |  L  M  M  J  V  S  D      |
//   |  ...  12 ...              |
//   | Aujourd'hui       Effacer |
//   +---------------------------+
import React, { useEffect, useRef, useState } from 'react'
import { DayPicker } from 'react-day-picker'
import { fr } from 'react-day-picker/locale'
import Button from '@mui/material/Button'
import ButtonBase from '@mui/material/ButtonBase'
import ClickAwayListener from '@mui/material/ClickAwayListener'
import IconButton from '@mui/material/IconButton'
import InputAdornment from '@mui/material/InputAdornment'
import Paper from '@mui/material/Paper'
import Popper from '@mui/material/Popper'
import TextField from '@mui/material/TextField'
import useMediaQuery from '@mui/material/useMediaQuery'
import type { SxProps, Theme } from '@mui/material/styles'
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight } from './icons'
import { cx } from '../lib/helpers'

/* ─── Dates en heure locale (jamais toISOString, qui décale d'un jour) ─── */

const deux = (n: number) => String(n).padStart(2, '0')
const versIso = (d: Date) => `${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())}`
function depuisIso(v?: string | null): Date | undefined {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(v ?? '')
  if (!m || Number(m[1]) < 1000) return undefined
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
  return d.getMonth() === Number(m[2]) - 1 ? d : undefined
}
const versTexte = (v?: string | null) => {
  const d = depuisIso(v)
  return d ? `${deux(d.getDate())}/${deux(d.getMonth() + 1)}/${d.getFullYear()}` : ''
}
/** Chiffres seulement, barres ajoutées toutes seules : « 120320 » devient « 12/03/20 ». */
const masque = (s: string) => {
  const c = s.replace(/\D/g, '').slice(0, 8)
  return [c.slice(0, 2), c.slice(2, 4), c.slice(4)].filter(Boolean).join('/')
}
const debutMois = (d: Date) => new Date(d.getFullYear(), d.getMonth(), 1)
const finMois = (d: Date) => new Date(d.getFullYear(), d.getMonth() + 1, 0)
const majuscule = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
const MOIS = Array.from({ length: 12 }, (_, i) => majuscule(new Intl.DateTimeFormat('fr-FR', { month: 'long' }).format(new Date(2000, i, 1))))
const MOIS_COURTS = Array.from({ length: 12 }, (_, i) => majuscule(new Intl.DateTimeFormat('fr-FR', { month: 'short' }).format(new Date(2000, i, 1))))
const INITIALES = ['L', 'M', 'M', 'J', 'V', 'S', 'D']

/* ─── Styles du calendrier ──────────────────────────────────────────── */

const pastille = 'h-9 rounded-full text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#265EF2]'
const pastilleChoisie = 'bg-[#052468] font-semibold text-white dark:bg-[#7D9CF7] dark:text-[#052468]'
const pastilleLibre = 'text-gray-800 hover:bg-[#052468]/[0.07] dark:text-gray-100 dark:hover:bg-white/[0.08]'

const CLASSES = {
  root: 'px-3 pb-2',
  month_caption: 'sr-only',
  month_grid: 'w-full border-collapse',
  weekday: 'h-8 p-0 text-center text-[0.75rem] font-semibold text-gray-500 dark:text-gray-400',
  day: 'p-0 text-center',
  day_button: cx('mx-auto my-px flex w-9 items-center justify-center tabular-nums', pastille, pastilleLibre),
  selected: '[&>button]:!bg-[#052468] [&>button]:font-semibold [&>button]:!text-white dark:[&>button]:!bg-[#7D9CF7] dark:[&>button]:!text-[#052468]',
  today: '[&>button]:font-bold [&>button]:shadow-[inset_0_0_0_1.5px_#F07A1C]',
  outside: '[&>button]:!text-gray-500 dark:[&>button]:!text-gray-400',
  disabled: '[&>button]:cursor-not-allowed [&>button]:opacity-35 [&>button]:hover:bg-transparent',
  hidden: 'invisible',
}

type Vue = 'jours' | 'annees' | 'mois'

export type SaisieDateProps = {
  /** « AAAA-MM-JJ », ou vide. */
  value: string
  onChange: (valeur: string) => void
  min?: string
  max?: string
  id?: string
  /** Libellé dans le contour (filtres) ; les formulaires mettent le leur au-dessus. */
  label?: string
  size?: 'small' | 'medium'
  requis?: boolean
  disabled?: boolean
  autoFocus?: boolean
  error?: boolean
  helperText?: React.ReactNode
  ariaLabel?: string
  onBlur?: () => void
  fullWidth?: boolean
  className?: string
  sx?: SxProps<Theme>
}

export function SaisieDate({
  value, onChange, min, max, id, label, size, requis, disabled, autoFocus, error, helperText, ariaLabel, onBlur, fullWidth = true, className, sx,
}: SaisieDateProps) {
  // Sur téléphone, le calendrier suffit : pas de clavier qui recouvre l'écran.
  const tactile = useMediaQuery('(pointer: coarse)')
  const choisie = depuisIso(value)
  const dMin = depuisIso(min)
  const dMax = depuisIso(max)
  const borne = (d: Date) => (dMin && d < dMin ? dMin : dMax && d > dMax ? dMax : d)

  const [texte, setTexte] = useState(versTexte(value))
  const [invalide, setInvalide] = useState(false)
  const [ouvert, setOuvert] = useState(false)
  const [clavier, setClavier] = useState(false)
  const [vue, setVue] = useState<Vue>('jours')
  const [mois, setMois] = useState(() => debutMois(choisie ?? borne(new Date())))
  const [ancre, setAncre] = useState<HTMLElement | null>(null)
  const champ = useRef<HTMLDivElement>(null)
  const saisie = useRef<HTMLInputElement>(null)
  const listeAnnees = useRef<HTMLDivElement>(null)
  const enSaisie = useRef(false)

  // La valeur change ailleurs (fiche rechargée, filtres effacés) : le texte suit.
  useEffect(() => {
    if (enSaisie.current) return
    setTexte(versTexte(value))
    setInvalide(false)
  }, [value])

  // Les années s'ouvrent centrées sur l'année affichée.
  useEffect(() => {
    if (vue !== 'annees' || !listeAnnees.current) return
    const el = listeAnnees.current.querySelector<HTMLElement>(`[data-annee="${mois.getFullYear()}"]`)
    if (el) listeAnnees.current.scrollTop = el.offsetTop - listeAnnees.current.clientHeight / 2 + el.clientHeight / 2
  }, [vue, mois])

  const ouvrir = (parClavier = false) => {
    if (disabled || ouvert) return
    setAncre(champ.current?.querySelector<HTMLElement>('.MuiInputBase-root') ?? champ.current)
    setMois(debutMois(choisie ?? borne(new Date())))
    setVue('jours')
    setClavier(parClavier)
    setOuvert(true)
  }
  const fermer = (rendreFocus = false) => {
    setOuvert(false)
    if (rendreFocus) saisie.current?.focus()
  }
  const choisir = (d: Date | '') => {
    enSaisie.current = false
    const iso = d ? versIso(d) : ''
    setTexte(versTexte(iso))
    setInvalide(false)
    onChange(iso)
    fermer(true)
  }
  const taper = (s: string) => {
    enSaisie.current = true
    const t = masque(s)
    setTexte(t)
    const c = t.replace(/\D/g, '')
    if (!c) { setInvalide(false); onChange(''); return }
    if (c.length < 8) { setInvalide(false); return }
    const d = depuisIso(`${c.slice(4)}-${c.slice(2, 4)}-${c.slice(0, 2)}`)
    if (!d) { setInvalide(true); return }
    setInvalide(false)
    onChange(versIso(d))
    setMois(debutMois(d))
  }
  const quitter = (e: React.FocusEvent<HTMLDivElement>) => {
    if (e.currentTarget.contains(e.relatedTarget as Node | null)) return
    enSaisie.current = false
    setTexte(versTexte(value))
    setInvalide(false)
    setOuvert(false)
    onBlur?.()
  }

  const aujourdhui = new Date()
  aujourdhui.setHours(0, 0, 0, 0)
  const aujDispo = (!dMin || aujourdhui >= dMin) && (!dMax || aujourdhui <= dMax)
  const anMin = Math.min(dMin?.getFullYear() ?? 1920, choisie?.getFullYear() ?? 9999)
  const anMax = Math.max(dMax?.getFullYear() ?? aujourdhui.getFullYear() + 15, choisie?.getFullYear() ?? 0)
  const annees = Array.from({ length: anMax - anMin + 1 }, (_, i) => anMin + i)
  const peutReculer = !dMin || debutMois(mois) > debutMois(dMin)
  const peutAvancer = !dMax || debutMois(mois) < debutMois(dMax)
  const moisHorsBornes = (i: number) => (!!dMin && finMois(new Date(mois.getFullYear(), i, 1)) < dMin) || (!!dMax && new Date(mois.getFullYear(), i, 1) > dMax)

  return (
    <ClickAwayListener mouseEvent={ouvert ? 'onClick' : false} touchEvent={ouvert ? 'onTouchEnd' : false} onClickAway={() => setOuvert(false)}>
      <div className={cx('min-w-0', className)} onBlur={quitter}
        onKeyDown={(e) => { if (e.key === 'Escape' && ouvert) { e.stopPropagation(); e.preventDefault(); fermer(true) } }}>
        <TextField ref={champ} inputRef={saisie} id={id} fullWidth={fullWidth} size={size} label={label} value={texte} placeholder="jj/mm/aaaa"
          required={requis} disabled={disabled} autoFocus={autoFocus} error={!!error || invalide}
          helperText={invalide ? "Cette date n'existe pas." : helperText}
          onChange={(e) => taper(e.target.value)} onClick={() => ouvrir()}
          onKeyDown={(e) => { if (e.key === 'ArrowDown' && !ouvert) { e.preventDefault(); ouvrir(true) } }}
          sx={sx}
          slotProps={{
            inputLabel: label ? { shrink: true } : undefined,
            htmlInput: { inputMode: 'numeric', autoComplete: 'off', readOnly: tactile, 'aria-label': ariaLabel, 'aria-haspopup': 'dialog', 'aria-expanded': ouvert },
            input: {
              endAdornment: (
                <InputAdornment position="end">
                  <IconButton edge="end" size="small" disabled={disabled} aria-label={ouvert ? 'Fermer le calendrier' : 'Ouvrir le calendrier'}
                    onClick={(e) => { e.stopPropagation(); if (ouvert) fermer(true); else ouvrir(true) }}>
                    <CalendarDays size={18} />
                  </IconButton>
                </InputAdornment>
              ),
            },
          }} />

        {/* Dans le formulaire (pas de portail) : la fenêtre garde le focus ; position fixe : rien ne le coupe. */}
        <Popper open={ouvert} anchorEl={ancre} placement="bottom-start" disablePortal sx={{ zIndex: 1400 }}
          popperOptions={{ strategy: 'fixed' }}
          modifiers={[{ name: 'offset', options: { offset: [0, 6] } }, { name: 'preventOverflow', options: { padding: 8 } }]}>
          <Paper role="dialog" aria-label="Choisir une date" elevation={8} onMouseDown={(e) => e.preventDefault()}
            className="w-[312px] overflow-hidden rounded-[14px] border border-[#052468]/[0.12] bg-white dark:border-white/[0.12] dark:bg-[#151f35]">
            <div className="flex items-center gap-1 px-3 pb-1 pt-3">
              <ButtonBase onClick={() => setVue(vue === 'jours' ? 'annees' : 'jours')} aria-label={vue === 'jours' ? 'Choisir une autre année' : 'Revenir aux jours'}
                className="gap-0.5 rounded-lg px-2 py-1 text-[0.95rem] font-bold text-[var(--ut-navy)] hover:bg-[#052468]/[0.06] dark:text-white dark:hover:bg-white/[0.08]">
                {MOIS[mois.getMonth()]} {mois.getFullYear()}
                <ChevronDown size={20} className={cx('transition-transform', vue !== 'jours' && 'rotate-180')} />
              </ButtonBase>
              <span className="flex-1" />
              {vue === 'jours' && (
                <>
                  <IconButton size="small" aria-label="Mois précédent" disabled={!peutReculer} onClick={() => setMois(new Date(mois.getFullYear(), mois.getMonth() - 1, 1))}
                    sx={{ color: 'var(--ut-navy)', '.dark &': { color: 'var(--ut-bleu)' } }}><ChevronLeft size={20} /></IconButton>
                  <IconButton size="small" aria-label="Mois suivant" disabled={!peutAvancer} onClick={() => setMois(new Date(mois.getFullYear(), mois.getMonth() + 1, 1))}
                    sx={{ color: 'var(--ut-navy)', '.dark &': { color: 'var(--ut-bleu)' } }}><ChevronRight size={20} /></IconButton>
                </>
              )}
            </div>

            {vue === 'jours' && (
              <DayPicker mode="single" required selected={choisie} onSelect={(d) => choisir(d)} month={mois} onMonthChange={setMois}
                locale={fr} weekStartsOn={1} hideNavigation showOutsideDays fixedWeeks autoFocus={clavier}
                startMonth={dMin && debutMois(dMin)} endMonth={dMax && debutMois(dMax)}
                disabled={[...(dMin ? [{ before: dMin }] : []), ...(dMax ? [{ after: dMax }] : [])]}
                formatters={{ formatWeekdayName: (d) => INITIALES[(d.getDay() + 6) % 7] }}
                classNames={CLASSES} />
            )}
            {vue === 'annees' && (
              <div ref={listeAnnees} className="grid max-h-[264px] grid-cols-4 gap-1 overflow-y-auto px-3 pb-3 pt-1">
                {annees.map((a) => (
                  <ButtonBase key={a} data-annee={a} className={cx(pastille, a === mois.getFullYear() ? pastilleChoisie : pastilleLibre)}
                    onClick={() => { setMois(debutMois(borne(new Date(a, mois.getMonth(), 1)))); setVue('mois') }}>
                    {a}
                  </ButtonBase>
                ))}
              </div>
            )}
            {vue === 'mois' && (
              <div className="grid grid-cols-3 gap-1.5 px-3 pb-3 pt-1">
                {MOIS_COURTS.map((m, i) => (
                  <ButtonBase key={m} disabled={moisHorsBornes(i)} aria-label={`${MOIS[i]} ${mois.getFullYear()}`}
                    className={cx(pastille, 'disabled:opacity-35', i === mois.getMonth() ? pastilleChoisie : pastilleLibre)}
                    onClick={() => { setMois(new Date(mois.getFullYear(), i, 1)); setVue('jours') }}>
                    {m}
                  </ButtonBase>
                ))}
              </div>
            )}

            <div className="flex items-center justify-between border-t border-[#052468]/[0.08] px-2 py-1.5 dark:border-white/[0.08]">
              <Button size="small" disabled={!aujDispo} onClick={() => choisir(aujourdhui)}>Aujourd'hui</Button>
              {value && !requis && <Button size="small" onClick={() => choisir('')} sx={{ color: 'text.secondary' }}>Effacer</Button>}
            </div>
          </Paper>
        </Popper>
      </div>
    </ClickAwayListener>
  )
}
