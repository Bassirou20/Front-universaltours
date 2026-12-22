// src/ui/ImpersonateBanner.tsx
import { useNavigate } from 'react-router-dom'
import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ShieldAlert, LogOut } from './icons'
import { getImpersonatedAgency, setImpersonatedAgency } from '../lib/axios'
import { useAuth } from '../store/auth'
import { useAgency } from '../hooks/useAgency'
import { SX_BANDEAU } from './bandeau'
import { lireAcces } from '../features/superadmin/AccesSupportModals'
import { momentFr } from '../features/agency/accesSupport'

/**
 * Banner affiché en haut de l'app QUAND un super_admin est entré dans une agence
 * (mode "impersonate"). Permet de quitter le mode en 1 clic.
 *
 * Caché si :
 *  - User n'est pas super_admin
 *  - Aucune agence impersonifiée
 */
export function ImpersonateBanner() {
  const { user } = useAuth()
  const { agency } = useAgency()
  const navigate = useNavigate()
  const qc = useQueryClient()

  const impersonatedId = getImpersonatedAgency()
  const estSuper = user?.role === 'super_admin'
  // Jusqu'à quand le propriétaire a ouvert son agence
  const acces = useQuery({
    queryKey: ['super-admin', 'acces', impersonatedId ?? 0],
    enabled: estSuper && !!impersonatedId,
    staleTime: 60_000,
    queryFn: () => lireAcces(impersonatedId!),
  })
  const jusqua = acces.data?.etat === 'accordee' ? acces.data.expire_le : null

  // Pas de banner si pas super_admin ou pas d'impersonation
  if (!user || user.role !== 'super_admin' || !impersonatedId) {
    return null
  }

  const exitImpersonation = () => {
    setImpersonatedAgency(null)
    qc.clear() // vider tout le cache pour repartir frais
    navigate('/super-admin/agencies')
  }

  return (
    <Alert severity="error" variant="filled" icon={<ShieldAlert size={20} />} role="status" sx={SX_BANDEAU}
      action={
        <Button size="small" color="inherit" variant="outlined" onClick={exitImpersonation} startIcon={<LogOut size={16} />} sx={{ minHeight: 32 }}>
          Quitter
        </Button>
      }>
      <span className="block truncate text-sm">
        Vous consultez <strong>{agency?.name || `l'agence n° ${impersonatedId}`}</strong> en tant que super-admin{jusqua ? `, avec l'accord du propriétaire jusqu'à ${momentFr(jusqua)}` : ''}.
      </span>
    </Alert>
  )
}
