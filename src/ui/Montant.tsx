// src/ui/Montant.tsx
// Champ montant : « 45 000 » au repos, chiffres bruts pendant la saisie.
import React, { useState } from 'react'
import TextField from '@mui/material/TextField'
import { nombreFr } from '../lib/helpers'

const affiche = (n: number | null | undefined, decimales: number) =>
  n === null || n === undefined || !Number.isFinite(n) ? '' : nombreFr(n, decimales)

type Props = {
  value: number | null
  onChange: (n: number | null) => void
  /** 0 s'affiche comme un champ vide (défaut) */
  zeroVide?: boolean
  decimales?: number
  className?: string
} & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type'>

/** Logique d'un champ montant, partagée par <Montant> et le ChampMontant Material. */
export function useMontant(value: number | null, onChange: (n: number | null) => void, zeroVide = true, decimales = 0) {
  const [brut, setBrut] = useState<string | null>(null)
  const vide = value === null || (zeroVide && value === 0)
  return {
    inputMode: (decimales > 0 ? 'decimal' : 'numeric') as 'decimal' | 'numeric',
    value: brut ?? (vide ? '' : affiche(value, decimales)),
    onFocus: () => setBrut(vide ? '' : String(value).replace('.', ',')),
    onBlur: () => setBrut(null),
    onChange: (saisie: string) => {
      let t = saisie.replace(/[\s\u00a0\u202f]/g, '')
      t = decimales > 0 ? t.replace('.', ',').replace(/[^\d,]/g, '').replace(/(,.*),/g, '$1') : t.replace(/\D/g, '')
      t = t.slice(0, 14)
      setBrut(t)
      onChange(t === '' || t === ',' ? null : Number(t.replace(',', '.')))
    },
  }
}

/** Champ montant seul (sans libellé), au style Material : tableaux, lignes compactes. */
export function Montant({ value, onChange, zeroVide = true, decimales = 0, className, onFocus, onBlur, autoFocus, disabled, placeholder, ...rest }: Props) {
  const m = useMontant(value, onChange, zeroVide, decimales)
  const invalide = rest['aria-invalid'] === true || rest['aria-invalid'] === 'true'
  return (
    <TextField
      size="small"
      className={className}
      autoFocus={autoFocus}
      disabled={disabled}
      placeholder={placeholder}
      error={invalide}
      value={m.value}
      onFocus={(e) => { m.onFocus(); onFocus?.(e as React.FocusEvent<HTMLInputElement>) }}
      onBlur={(e) => { m.onBlur(); onBlur?.(e as React.FocusEvent<HTMLInputElement>) }}
      onChange={(e) => m.onChange(e.target.value)}
      slotProps={{ htmlInput: { ...rest, inputMode: m.inputMode, autoComplete: 'off', className: 'text-right tabular-nums' } }}
    />
  )
}
