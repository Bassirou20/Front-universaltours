// src/ui/mui/ThemeMui.tsx
// Thème Material UI aux couleurs d'Hironda. Il suit la classe « dark » posée sur <html>
// par le bouton de thème : aucun second réglage de mode à maintenir.
import React, { useEffect, useMemo, useState } from 'react'
import { alpha, createTheme, StyledEngineProvider, ThemeProvider } from '@mui/material/styles'
import { frFR } from '@mui/material/locale'

export const MARINE = '#052468'
// Bleu de l'oiseau du logo ; sa version claire sert de couleur principale en thème sombre
export const BLEU = '#265EF2'
export const BLEU_CLAIR = '#7D9CF7'
export const ORANGE_FONCE = '#B9540D'
// Titres en Raleway, texte en Open Sans (polices de l'ancienne appli Sonatel Academy)
const TITRES = 'Raleway, "Open Sans", ui-sans-serif, system-ui, sans-serif'

function useSombre() {
  const [sombre, setSombre] = useState(() => document.documentElement.classList.contains('dark'))
  useEffect(() => {
    const html = document.documentElement
    const lire = () => setSombre(html.classList.contains('dark'))
    lire() // le bouton de thème a pu poser la classe avant que l'observateur ne soit en place
    const obs = new MutationObserver(lire)
    obs.observe(html, { attributes: true, attributeFilter: ['class'] })
    return () => obs.disconnect()
  }, [])
  return sombre
}

export function creerTheme(sombre: boolean) {
  const trait = sombre ? 'rgba(255,255,255,0.08)' : 'rgba(5,36,104,0.08)'
  const contour = sombre ? 'rgba(255,255,255,0.16)' : 'rgba(5,36,104,0.2)'
  return createTheme({
    // Mêmes paliers que Tailwind : un écran « md » est le même partout
    breakpoints: { values: { xs: 0, sm: 640, md: 768, lg: 1024, xl: 1280 } },
    palette: {
      mode: sombre ? 'dark' : 'light',
      // Couleur principale : le bleu de l'oiseau du logo (version claire en thème sombre)
      primary: { main: sombre ? BLEU_CLAIR : BLEU, dark: sombre ? '#5F84F3' : '#1E4FD8', contrastText: sombre ? MARINE : '#fff' },
      // Orange : seulement ce qui demande de l'attention (pastilles de compte des notifications et rappels)
      secondary: { main: ORANGE_FONCE, contrastText: '#fff' },
      success: { main: sombre ? '#34d399' : '#047857' },
      warning: { main: sombre ? '#fbbf24' : '#b45309' },
      error: { main: sombre ? '#f87171' : '#b91c1c' },
      info: { main: sombre ? BLEU_CLAIR : BLEU },
      background: { default: sombre ? '#0B1220' : '#F8FAFC', paper: sombre ? '#0f172a' : '#ffffff' },
      text: { primary: sombre ? '#E5E7EB' : '#0F172A', secondary: sombre ? '#9ca3af' : '#4b5563' },
      divider: trait,
    },
    shape: { borderRadius: 10 },
    typography: {
      // La racine vaut 14px sur ordinateur et 16px sur téléphone (index.css) : MUI suit.
      htmlFontSize: 14,
      fontFamily: '"Open Sans", ui-sans-serif, system-ui, -apple-system, sans-serif',
      ...Object.fromEntries(['h1', 'h2', 'h3', 'h4', 'h5', 'h6'].map((v) => [v, { fontFamily: TITRES }])),
      // Texte courant à 14px comme le reste de l'application (MUI en met 16 par défaut)
      body1: { fontSize: '1rem' },
      body2: { fontSize: '0.93rem' },
      button: { textTransform: 'none', fontWeight: 600 },
    },
    components: {
      MuiButton: {
        defaultProps: { disableElevation: true },
        styleOverrides: { root: { borderRadius: 10, whiteSpace: 'nowrap' } },
      },
      MuiTextField: { defaultProps: { size: 'small' } },
      MuiOutlinedInput: {
        styleOverrides: {
          root: {
            backgroundColor: sombre ? '#0f172a' : '#fff',
            '& .MuiOutlinedInput-notchedOutline': { borderColor: contour },
            '&:hover:not(.Mui-focused) .MuiOutlinedInput-notchedOutline': { borderColor: sombre ? 'rgba(255,255,255,0.32)' : 'rgba(5,36,104,0.45)' },
          },
          input: { colorScheme: sombre ? 'dark' : 'light' },
        },
      },
      MuiInputLabel: { styleOverrides: { root: { color: sombre ? '#9ca3af' : '#4b5563' } } },
      MuiTabs: {
        styleOverrides: {
          root: { minHeight: 46 },
          // Onglet actif au bleu du logo (version claire en thème sombre)
          indicator: { height: 3, borderRadius: '3px 3px 0 0', backgroundColor: sombre ? BLEU_CLAIR : BLEU },
        },
      },
      MuiTab: {
        styleOverrides: {
          root: {
            minHeight: 46, minWidth: 0, padding: '10px 14px', fontWeight: 600, textTransform: 'none',
            color: sombre ? '#9ca3af' : '#4b5563',
            '&.Mui-selected': { color: sombre ? '#fff' : BLEU },
          },
        },
      },
      MuiTableCell: {
        styleOverrides: {
          root: { borderBottom: `1px solid ${trait}`, padding: '13px 12px', fontSize: '0.93rem' },
          head: {
            position: 'relative', whiteSpace: 'nowrap', fontWeight: 600, fontSize: '0.93rem',
            color: sombre ? '#e2e8f0' : '#1f2a44',
            backgroundColor: sombre ? '#151f35' : '#F3F6FB',
            borderBottom: 'none',
            // Petit trait entre deux titres de colonnes
            '&:not(:last-of-type)::after': {
              content: '""', position: 'absolute', right: 0, top: '28%', height: '44%', width: 1,
              backgroundColor: sombre ? 'rgba(255,255,255,0.12)' : 'rgba(5,36,104,0.12)',
            },
            '&:first-of-type': { borderTopLeftRadius: 10, borderBottomLeftRadius: 10 },
            '&:last-of-type': { borderTopRightRadius: 10, borderBottomRightRadius: 10 },
          },
          body: { color: sombre ? '#cbd5e1' : '#334155' },
        },
      },
      MuiTableRow: {
        styleOverrides: {
          root: { '&.MuiTableRow-hover:hover': { backgroundColor: sombre ? 'rgba(255,255,255,0.03)' : alpha(MARINE, 0.025) } },
        },
      },
      MuiTableSortLabel: {
        styleOverrides: {
          root: { '&.Mui-active': { color: sombre ? BLEU_CLAIR : BLEU }, '&.Mui-active .MuiTableSortLabel-icon': { color: sombre ? BLEU_CLAIR : BLEU } },
        },
      },
      MuiTablePagination: {
        styleOverrides: {
          root: { borderBottom: 'none', color: sombre ? '#9ca3af' : '#4b5563' },
          toolbar: { minHeight: 52, paddingLeft: 0, flexWrap: 'wrap', rowGap: 4 },
          selectLabel: { fontSize: '0.93rem' },
          displayedRows: { fontSize: '0.93rem', fontVariantNumeric: 'tabular-nums' },
          select: { fontWeight: 600 },
        },
      },
      MuiChip: { styleOverrides: { root: { fontWeight: 600 } } },
      // Pas de voile clair sur les surfaces en thème sombre : le fond reste celui des panneaux
      MuiPaper: { styleOverrides: { root: { backgroundImage: 'none' } } },
      MuiDialog: {
        styleOverrides: {
          paper: { borderRadius: 16, boxShadow: '0 24px 60px -12px rgba(5,36,104,0.35)', border: sombre ? '1px solid rgba(255,255,255,0.08)' : 'none' },
        },
      },
      MuiBackdrop: { styleOverrides: { root: { '&:not(.MuiBackdrop-invisible)': { backgroundColor: 'rgba(5,16,40,0.55)' } } } },
      MuiDialogActions: { styleOverrides: { root: { padding: '12px 24px 20px', gap: 8 } } },
      MuiFormHelperText: { styleOverrides: { root: { marginLeft: 2, marginRight: 0, fontSize: '0.8rem' } } },
      MuiInputAdornment: { styleOverrides: { root: { color: sombre ? '#9ca3af' : '#6b7280' } } },
      MuiMenuItem: { styleOverrides: { root: { fontSize: '0.93rem', minHeight: 40 } } },
      MuiTooltip: { styleOverrides: { tooltip: { fontSize: '0.8rem', backgroundColor: sombre ? '#334155' : '#1f2a44' } } },
      MuiBreadcrumbs: { styleOverrides: { separator: { marginLeft: 6, marginRight: 6 } } },
      MuiSkeleton: { defaultProps: { animation: 'wave' } },
    },
  }, frFR)
}

/** Thème MUI de l'application ; les styles de Tailwind passent après ceux de MUI (injectFirst). */
export function ThemeMui({ children }: { children: React.ReactNode }) {
  const sombre = useSombre()
  const theme = useMemo(() => creerTheme(sombre), [sombre])
  return (
    <StyledEngineProvider injectFirst>
      <ThemeProvider theme={theme}>{children}</ThemeProvider>
    </StyledEngineProvider>
  )
}
