import React, { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import Avatar from '@mui/material/Avatar'
import Button from '@mui/material/Button'
import ButtonBase from '@mui/material/ButtonBase'
import Divider from '@mui/material/Divider'
import IconButton from '@mui/material/IconButton'
import ListItemIcon from '@mui/material/ListItemIcon'
import Menu from '@mui/material/Menu'
import MenuItem from '@mui/material/MenuItem'
import {
  Menu as MenuIcon, ChevronRight, ChevronDown, LogOut, User as UserIcon, Mail, ShieldCheck, Search, Smartphone,
} from './icons'
import { useInstallation } from '../lib/installation'
import { getRouteBase, useRouteMeta } from '../lib/routeMeta'
import { cheminDe, useNavigation } from '../lib/navigation'
import { openCommandPalette } from './CommandPalette'
import { ThemeToggle } from './ThemeToggle'
import { NotificationsBell } from './NotificationsBell'
import { RappelsBouton } from './RappelsBouton'
import { getImpersonatedAgency } from '../lib/axios'
import { useAuth } from '../store/auth'
import { useRole } from '../hooks/useRole'

const SHORTCUT = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/i.test(navigator.platform) ? 'Cmd K' : 'Ctrl K'

// ─── Menu du compte ──────────────────────────────────────────────────────────

function UserMenu() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [ancre, setAncre] = useState<HTMLElement | null>(null)
  const installation = useInstallation()
  const open = !!ancre
  const fermer = () => setAncre(null)

  const a = (user?.prenom ?? '').trim()[0] ?? ''
  const b = (user?.nom ?? '').trim()[0] ?? ''
  const ini = (a + b).toUpperCase() || (user?.email ?? 'IT').slice(0, 2).toUpperCase()

  const fullName = [user?.prenom, user?.nom].filter(Boolean).join(' ').trim() || user?.email || 'Compte'
  const { role: roleRaw, isAdmin } = useRole()
  const roleLabel = (() => {
    switch (roleRaw) {
      case 'super_admin': return 'Super-admin'
      case 'owner':       return 'Propriétaire'
      case 'admin':       return 'Administrateur'
      case 'agent':       return 'Agent'
      case 'comptable':   return 'Comptable'
      case 'employee':    return 'Employé' // ancien rôle
      default:            return user?.role || 'Rôle non précisé'
    }
  })()

  const handleLogout = async () => {
    fermer()
    await logout()
    navigate('/login')
  }

  return (
    <>
      <ButtonBase
        onClick={(e) => setAncre(e.currentTarget)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? 'menu-compte' : undefined}
        sx={{ borderRadius: '10px', px: 0.75, py: 0.5, gap: 1, '&:hover': { bgcolor: 'action.hover' } }}
      >
        <Avatar src={user?.photo_url ?? undefined} alt="" sx={{ width: 32, height: 32, fontSize: 12, fontWeight: 700, bgcolor: 'primary.main', color: 'primary.contrastText' }}>{ini}</Avatar>
        <span className="sr-only md:hidden">Mon compte</span>
        <span className="hidden md:flex items-center gap-1.5 min-w-0">
          <span className="min-w-0 text-left">
            <span className="block text-xs font-semibold text-gray-800 dark:text-gray-100 leading-tight truncate max-w-[140px]">{fullName}</span>
            <span className="block mt-0.5 text-[12px] text-gray-500 dark:text-gray-400 leading-none">{roleLabel}</span>
          </span>
          <ChevronDown size={16} className={`text-gray-500 transition-transform ${open ? 'rotate-180' : ''}`} />
        </span>
      </ButtonBase>

      <Menu
        id="menu-compte"
        anchorEl={ancre}
        open={open}
        onClose={fermer}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        slotProps={{ paper: { sx: { width: 272, mt: 0.75 } } }}
      >
        <div className="px-4 pb-3 pt-1.5">
          <div className="flex items-center gap-3">
            <Avatar src={user?.photo_url ?? undefined} alt="" sx={{ width: 40, height: 40, fontSize: 13, fontWeight: 700, bgcolor: 'primary.main', color: 'primary.contrastText' }}>{ini}</Avatar>
            <div className="min-w-0 flex-1">
              <div className="text-sm font-semibold text-gray-900 dark:text-gray-100 truncate leading-tight">{fullName}</div>
              {user?.email && (
                <div className="mt-0.5 flex items-center gap-1 text-[12px] text-gray-500 dark:text-gray-400">
                  <Mail size={13} className="shrink-0" />
                  <span className="truncate">{user.email}</span>
                </div>
              )}
            </div>
          </div>
          <div className="mt-2.5 inline-flex items-center gap-1.5 rounded-full border border-[#052468]/15 px-2.5 py-0.5 text-[12px] font-semibold dark:border-white/15">
            <ShieldCheck size={14} className={isAdmin ? 'text-violet-600 dark:text-violet-300' : 'text-emerald-700 dark:text-emerald-300'} />
            <span className={isAdmin ? 'text-violet-700 dark:text-violet-300' : 'text-emerald-700 dark:text-emerald-300'}>{roleLabel}</span>
          </div>
        </div>
        <Divider />
        <MenuItem onClick={() => { fermer(); navigate('/profile') }} sx={{ minHeight: 44, mt: 0.5 }}>
          <ListItemIcon><UserIcon size={18} /></ListItemIcon>
          Mon profil
        </MenuItem>
        {installation !== 'installee' && (
          <MenuItem onClick={() => { fermer(); navigate('/installer') }} sx={{ minHeight: 44 }}>
            <ListItemIcon><Smartphone size={18} /></ListItemIcon>
            Installer l'appli
          </MenuItem>
        )}
        <Divider />
        <MenuItem onClick={handleLogout} sx={{ minHeight: 44, color: 'error.main' }}>
          <ListItemIcon sx={{ color: 'inherit' }}><LogOut size={18} /></ListItemIcon>
          Se déconnecter
        </MenuItem>
      </Menu>
    </>
  )
}

// ─── Topbar ───────────────────────────────────────────────────────────────────

export const Topbar: React.FC<{ onOpenSidebar?: () => void }> = ({ onOpenSidebar }) => {
  const route = useRouteMeta()
  // Sur une fiche (/reservations/12), la rubrique mène à sa liste et le nom de la fiche suit
  const { pathname, search } = useLocation()
  const nav = useNavigation()
  const base = getRouteBase(pathname)
  const sousPage = !!base && base !== pathname
  const ici = nav.pile[nav.idx]
  const titreFiche = sousPage && ici?.chemin === cheminDe(pathname, search) ? ici.titre : null
  // Les rappels concernent une agence : pas dans la vue plateforme du super-admin
  const { isSuperAdmin } = useRole()
  const vueAgence = !isSuperAdmin || !!getImpersonatedAgency()

  return (
    <header className="sticky top-0 z-30 bg-white dark:bg-[#0d1321] border-b border-black/[0.06] dark:border-white/[0.07]">
      <div className="px-3 md:px-4 lg:px-6 h-14 flex items-center gap-3">

        {/* ── Hamburger mobile ── */}
        <IconButton onClick={onOpenSidebar} aria-label="Ouvrir le menu" edge="start" sx={{ display: { lg: 'none' }, color: 'text.secondary' }}>
          <MenuIcon size={22} />
        </IconButton>

        {/* ── Breadcrumb ── */}
        <div className="flex items-center gap-1.5 min-w-0 flex-1">
          {route ? (
            <>
              {/* Parent group */}
              {route.parent && (
                <>
                  <span className="hidden sm:block text-xs text-gray-500 dark:text-gray-400 font-medium shrink-0">
                    {route.parent}
                  </span>
                  <ChevronRight size={14} className="hidden sm:block text-gray-400 dark:text-gray-500 shrink-0" />
                </>
              )}

              {/* Rubrique : un lien vers la liste quand on est sur une fiche */}
              {sousPage ? (
                <Link to={base!} title={`Revenir à la liste : ${route.label}`}
                  className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-black/[0.04] dark:bg-white/[0.06] min-w-0 sm:shrink-0 sm:max-w-[45%] hover:bg-[#265EF2]/10 hover:text-[#265EF2] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#265EF2]">
                  {route.icon && <span className="text-gray-500 dark:text-gray-400 shrink-0">{route.icon}</span>}
                  <span className="text-sm font-semibold text-gray-800 dark:text-gray-100 truncate underline-offset-2 hover:underline">
                    {route.label}
                  </span>
                </Link>
              ) : (
                <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-black/[0.04] dark:bg-white/[0.06] min-w-0">
                  {route.icon && <span className="text-gray-500 dark:text-gray-400 shrink-0">{route.icon}</span>}
                  <span className="text-sm font-semibold text-gray-800 dark:text-gray-100 truncate">
                    {route.label}
                  </span>
                </div>
              )}
              {titreFiche && (
                <>
                  {/* Sur téléphone, la place manque : la rubrique suffit, le nom est dans la page */}
                  <ChevronRight size={14} className="hidden sm:block text-gray-400 dark:text-gray-500 shrink-0" />
                  <span className="hidden sm:block min-w-0 truncate text-sm font-medium text-gray-700 dark:text-gray-200" aria-current="page">{titreFiche}</span>
                </>
              )}
            </>
          ) : (
            <span className="text-sm font-semibold text-gray-800 dark:text-gray-100">Hironda</span>
          )}
        </div>

        {/* ── Actions droite ── */}
        <div className="flex items-center gap-1.5 shrink-0">

          {/* Date du jour, masquée sur mobile */}
          <div className="hidden lg:flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-black/[0.03] dark:bg-white/[0.04] border border-black/[0.05] dark:border-white/[0.06]">
            <span className="text-[12px] font-medium text-gray-500 dark:text-gray-400 tabular-nums">
              {new Date().toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' })}
            </span>
          </div>

          {/* Recherche globale */}
          <Button
            variant="outlined"
            onClick={openCommandPalette}
            aria-label={`Rechercher (${SHORTCUT})`}
            title={`Rechercher (${SHORTCUT})`}
            startIcon={<Search size={18} />}
            sx={{
              minWidth: 0, height: 36, px: { xs: 1, md: 1.5 }, gap: 0.5, color: 'text.secondary', borderColor: 'divider', fontWeight: 500,
              '& .MuiButton-startIcon': { mr: { xs: 0, md: 0.5 }, ml: 0 },
            }}
          >
            <span className="hidden md:inline text-xs">Rechercher…</span>
            <kbd className="hidden md:inline ml-2 rounded border border-black/10 dark:border-white/15 px-1.5 text-[12px] font-sans text-gray-500 dark:text-gray-400">{SHORTCUT}</kbd>
          </Button>

          <ThemeToggle />

          {/* Rappels avant les départs */}
          {vueAgence && <RappelsBouton />}

          {/* Cloche notifications */}
          <NotificationsBell />

          {/* Séparateur */}
          <div className="w-px h-5 bg-black/[0.07] dark:bg-white/[0.08] mx-0.5" />

          {/* User menu */}
          <UserMenu />
        </div>

      </div>
    </header>
  )
}
