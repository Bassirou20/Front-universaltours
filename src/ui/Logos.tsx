// src/ui/Logos.tsx — logos officiels : Excel pour les imports et exports, et les moyens de paiement.
// Les fichiers viennent des sites des marques (wave.com, yas.sn) et de Wikimedia Commons.
import { forwardRef } from 'react'
import excel from '../assets/logos/excel.svg'
import wave from '../assets/logos/wave.png'
import orangeMoney from '../assets/logos/orange-money.svg'
import mixx from '../assets/logos/mixx.svg'
import visa from '../assets/logos/visa.svg'
import mastercard from '../assets/logos/mastercard.svg'
import { Banknote, CircleDollarSign, Landmark, ReceiptText, Wallet, type IconComponent, type IconProps } from './icons'
import { cx } from '../lib/helpers'

/**
 * Logo Excel, utilisable partout où l'on attend une icône (`Icone={LogoExcel}`, `startIcon`).
 * Une image dans un <svg> : le logo garde ses couleurs et la taille suit `size` comme les autres icônes.
 */
export const LogoExcel: IconComponent = forwardRef<SVGSVGElement, IconProps>(function LogoExcel(
  { size = 24, className, style, 'aria-label': ariaLabel },
  ref,
) {
  return (
    <svg ref={ref} viewBox="0 0 486 500" width={size} height={size} className={className} style={{ flexShrink: 0, ...style }}
      role={ariaLabel ? 'img' : undefined} aria-hidden={ariaLabel ? undefined : true}>
      {ariaLabel && <title>{ariaLabel}</title>}
      <image href={excel} width="486" height="500" />
    </svg>
  )
})

/* ─── Moyens de paiement ───────────────────────────────────────────── */

/** Modes sans marque : une icône dans la même tuile, pour que tout s'aligne. */
const ICONES: Record<string, IconComponent> = {
  especes: Banknote, cash: Banknote, virement: Landmark, cheque: ReceiptText, avoir: Wallet,
}

/**
 * Petite tuile au logo du moyen de paiement (Wave, Orange Money, Mixx by Yas, Visa et Mastercard).
 * Même taille pour tous les modes : les libellés qui suivent restent alignés.
 */
export function LogoMode({ mode, taille = 22, className }: { mode?: string | null; taille?: number; className?: string }) {
  const h = taille
  const w = Math.round(taille * 1.5)
  const tuile = 'inline-flex shrink-0 items-center justify-center overflow-hidden rounded-[5px]'
  const style = { width: w, height: h }
  const img = (src: string, hauteur: number, alt = '') => <img src={src} alt={alt} draggable={false} style={{ height: hauteur, width: 'auto' }} />

  switch (mode) {
    case 'wave':
      return <span aria-hidden className={cx(tuile, 'bg-white ring-1 ring-inset ring-black/10', className)} style={style}>{img(wave, h - 4)}</span>
    case 'orange_money':
      return <span aria-hidden className={cx(tuile, 'bg-white ring-1 ring-inset ring-black/10', className)} style={style}>{img(orangeMoney, Math.round(h * 0.5))}</span>
    case 'free_money':
      return <span aria-hidden className={cx(tuile, 'bg-[#003881]', className)} style={style}>{img(mixx, Math.round(h * 0.62))}</span>
    case 'carte':
      return (
        <span aria-hidden className={cx(tuile, 'gap-[2px] bg-white px-[2px] ring-1 ring-inset ring-black/10', className)} style={style}>
          {img(visa, Math.max(5, Math.round(h * 0.26)))}
          {img(mastercard, Math.round(h * 0.42))}
        </span>
      )
    default: {
      const Icone = (mode && ICONES[mode]) || CircleDollarSign
      return (
        <span aria-hidden className={cx(tuile, 'bg-white text-[var(--ut-navy)] ring-1 ring-inset ring-black/10', className)} style={style}>
          <Icone size={Math.round(h * 0.68)} />
        </span>
      )
    }
  }
}

/** Le logo suivi du nom du mode (« Wave », « Mixx by Yas »…). */
export function ModePaiement({ mode, label, taille = 20, className }: { mode?: string | null; label: React.ReactNode; taille?: number; className?: string }) {
  return (
    <span className={cx('inline-flex min-w-0 items-center gap-2 align-middle', className)}>
      <LogoMode mode={mode} taille={taille} />
      <span className="min-w-0 truncate">{label}</span>
    </span>
  )
}
