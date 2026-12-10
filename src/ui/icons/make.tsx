// src/ui/icons/make.tsx — socle commun des icônes (Material Icons, style Rounded).
import React, { forwardRef } from 'react'
import type { SvgIconProps } from '@mui/material/SvgIcon'

/** Props communes (compatibles avec l'ancienne API : `size`, `className`, `aria-label`…). */
export type IconProps = Omit<SvgIconProps, 'fontSize' | 'color' | 'ref'> & {
  /** Taille en pixels (24 par défaut). */
  size?: number | string
  /** Couleur CSS ; par défaut la couleur du texte (currentColor). */
  color?: string
  /** Ignoré (hérité de lucide, sans effet sur des icônes pleines). */
  strokeWidth?: number | string
  absoluteStrokeWidth?: boolean
}
export type IconComponent = React.ForwardRefExoticComponent<IconProps & React.RefAttributes<SVGSVGElement>>
/** Alias conservé pour le code existant. */
export type LucideIcon = IconComponent

export function make(Mui: React.ComponentType<SvgIconProps>, name: string): IconComponent {
  const C = forwardRef<SVGSVGElement, IconProps>(function Icon(
    { size = 24, color, style, strokeWidth: _sw, absoluteStrokeWidth: _asw, 'aria-label': ariaLabel, ...rest },
    ref,
  ) {
    return (
      <Mui
        ref={ref}
        // Une étiquette rend l'icône lisible par les lecteurs d'écran ; sinon elle reste décorative
        titleAccess={ariaLabel as string | undefined}
        style={{ fontSize: size, ...(color ? { color } : null), ...style }}
        {...rest}
      />
    )
  })
  C.displayName = name
  return C
}

/** Indicateur de chargement (anneau partiel), à utiliser avec `animate-spin`. */
export const Loader2: IconComponent = forwardRef<SVGSVGElement, IconProps>(function Loader2(
  { size = 24, color, style, className, strokeWidth: _sw, absoluteStrokeWidth: _asw, 'aria-label': ariaLabel },
  ref,
) {
  return (
    <svg ref={ref} viewBox="0 0 24 24" width={size} height={size} fill="none" stroke={color ?? 'currentColor'}
      strokeWidth={2.5} strokeLinecap="round" className={className} style={style}
      role={ariaLabel ? 'img' : undefined} aria-label={ariaLabel} aria-hidden={ariaLabel ? undefined : true}>
      <circle cx="12" cy="12" r="9" opacity="0.25" />
      <path d="M21 12a9 9 0 0 0-9-9" />
    </svg>
  )
}) as unknown as IconComponent
