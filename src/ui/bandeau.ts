// src/ui/bandeau.ts — allure commune des bandeaux du haut (email, essai, super-admin) : Alert Material pleine largeur
import type { SxProps, Theme } from '@mui/material/styles'

export const SX_BANDEAU: SxProps<Theme> = { borderRadius: 0, py: 0.25, px: 2, alignItems: 'center', '& .MuiAlert-message': { minWidth: 0, flex: 1, py: 0.75 }, '& .MuiAlert-action': { pt: 0, mr: 0, alignItems: 'center', gap: 0.5 } }
