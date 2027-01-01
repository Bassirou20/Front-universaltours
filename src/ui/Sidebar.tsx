import React, { useMemo } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import Button from '@mui/material/Button'
import IconButton from '@mui/material/IconButton'
import ListItemButton from '@mui/material/ListItemButton'
import Tooltip from '@mui/material/Tooltip'
import { LayoutGrid, Users, CalendarCheck, FileText, CreditCard, Activity, ChevronsLeft, ChevronsRight, TrendingDown, HelpCircle, Settings, Building, ShieldAlert, BarChart3, Megaphone, Stamp, Truck, Scale, Calculator, Compass, Banknote, Wallet, UserCheck, Crown, User, FolderOpen, ListChecks } from './icons'
import { useRole } from '../hooks/useRole'
import { useAgency } from '../hooks/useAgency'
import { getImpersonatedAgency } from '../lib/axios'
import { agencyWhatsAppUrl } from '../lib/agencyConfig'
import { prechargerPage } from '../lib/pages'
import logoDefault from '../assets/brand/hironda-mark.png'

type Item = {
  to: string
  label: string
  icon: React.ReactNode
  hasActivity?: boolean
  /** Ce que la pastille signale, pour les lecteurs d'écran. */
  activityLabel?: string
}
type Group = { title: string; items: Item[] }

// ─── NavItem ─────────────────────────────────────────────────────────────────
// Élément de liste Material : fond teinté et texte marine (bleu clair du logo en sombre) quand actif.

const NavItem: React.FC<{
  item: Item
  active: boolean
  onClick?: () => void
  collapsed?: boolean
}> = ({ item, active, onClick, collapsed }) => {
  const bouton = (
    <ListItemButton
      component={NavLink}
      to={item.to}
      onClick={onClick}
      // La page se télécharge dès que le pointeur (ou le doigt, ou le clavier) arrive sur le lien
      onMouseEnter={() => prechargerPage(item.to)}
      onFocus={() => prechargerPage(item.to)}
      onTouchStart={() => prechargerPage(item.to)}
      selected={active}
      aria-label={collapsed ? item.label : undefined}
      sx={(t) => {
        const sombre = t.palette.mode === 'dark'
        const actif = sombre ? '#7D9CF7' : '#265EF2'
        return {
          minHeight: { xs: 44, lg: 36 },
          mx: 1,
          my: 0,
          px: collapsed ? 0 : 1.5,
          gap: 1.5,
          justifyContent: collapsed ? 'center' : 'flex-start',
          borderRadius: '10px',
          color: sombre ? '#d1d5db' : '#374151',
          '& .ut-nav-icone': { color: sombre ? '#9ca3af' : '#6b7280' },
          '&:hover': { bgcolor: sombre ? 'rgba(255,255,255,0.05)' : '#0524680D' },
          '&.Mui-selected, &.Mui-selected:hover': { bgcolor: sombre ? '#7D9CF71F' : '#265EF21A', color: actif, fontWeight: 700 },
          '&.Mui-selected .ut-nav-icone': { color: actif },
        }
      }}
    >
      <span className="ut-nav-icone flex shrink-0 items-center justify-center">{item.icon}</span>
      {!collapsed && <span className="flex-1 truncate text-sm leading-tight">{item.label}</span>}
      {!collapsed && item.hasActivity && (
        <span className="shrink-0 w-2 h-2 rounded-full bg-[var(--ut-orange)]" role="img" aria-label={item.activityLabel ?? 'Activité récente'} />
      )}
    </ListItemButton>
  )
  return collapsed ? <Tooltip title={item.label} placement="right">{bouton}</Tooltip> : bouton
}

// ─── Sidebar ──────────────────────────────────────────────────────────────────

export const Sidebar: React.FC<{
  onNavigate?: () => void
  collapsed?: boolean
  onToggleCollapse?: () => void
}> = ({ onNavigate, collapsed = false, onToggleCollapse }) => {
  const { agency, hasModule } = useAgency()
  const location = useLocation()

  // Module premium « Fournisseurs & dépenses » (toutes les formules). On masque
  // les liens correspondants quand la formule ne l'inclut pas — le backend
  // bloque de toute façon ces routes (middleware plan:suppliers_expenses).
  const canSuppliersExpenses = hasModule('suppliers_expenses')
  // Dossiers client : formule Pro et plus (middleware plan:dossiers côté API).
  const canDossiers = hasModule('dossiers')

  // Logo : utilise celui de l'agence si défini, sinon le logo par défaut Hironda
  // En mode "Plateforme" (super_admin sans agence), on affiche un branding spécial.
  const logoSrc = agency?.logo_url || logoDefault
  const agencyName = agency?.name || 'Hironda'
  const agencyTagline = agency ? (agency.email_contact || 'Agence de voyage') : 'Agence de voyage'

  // Multi-tenancy : les rôles "admin" d'agence sont maintenant owner/admin/super_admin
  // (le rôle "agent" remplace l'ancien "employee")
  const { isAdmin, isSuperAdmin, isComptable, peutFinances } = useRole()

  // Quand le super_admin est "Entré" dans une agence (mode impersonate),
  // on lui affiche la sidebar normale (de cette agence).
  // Sinon, on lui affiche une sidebar PLATEFORME dédiée.
  const isPlatformView = isSuperAdmin && !getImpersonatedAgency()

  const groups: Group[] = useMemo(() => {
    // ─── Sidebar PLATEFORME (super_admin sans agence sélectionnée) ───
    if (isPlatformView) {
      return [
        {
          title: 'Plateforme',
          items: [
            { to: '/super-admin/dashboard',  label: 'Vue d\'ensemble',     icon: <BarChart3 size={18} /> },
            { to: '/super-admin/agencies',   label: 'Toutes les agences',  icon: <Building size={18} /> },
            { to: '/super-admin/revenue',    label: 'Revenu et abonnements', icon: <CreditCard size={18} /> },
            { to: '/super-admin/announcements', label: 'Annonces',         icon: <Megaphone size={18} /> },
          ],
        },
        {
          title: 'Surveillance',
          items: [
            { to: '/super-admin/activity',   label: "Journal d'activité",  icon: <Activity size={18} /> },
          ],
        },
        {
          title: 'Compte',
          items: [
            { to: '/profile',                label: 'Mon profil',          icon: <User size={18} /> },
          ],
        },
      ]
    }

    // ─── Sidebar AGENCE classique (tous rôles d'agence + super_admin en impersonate) ───
    const base: Group[] = [
      {
        title: "Vue d'ensemble",
        items: [
          { to: '/dashboard', label: 'Tableau de bord', icon: <LayoutGrid size={18} /> },
          { to: '/taches',    label: 'Tâches',          icon: <ListChecks size={18} /> },
        ],
      },
      {
        title: 'Opérations',
        items: [
          { to: '/clients',      label: 'Clients',      icon: <Users size={18} /> },
          ...(canDossiers ? [{ to: '/dossiers', label: 'Dossiers', icon: <FolderOpen size={18} /> }] : []),
          { to: '/reservations', label: 'Réservations', icon: <CalendarCheck size={18} /> },
          { to: '/voyages',       label: 'Voyages',         icon: <Compass size={18} /> },
          { to: '/visas',         label: 'Demandes de visa', icon: <Stamp size={18} /> },
          // Les devis restent à l'équipe commerciale (pas au comptable)
          ...(isComptable ? [] : [{ to: '/devis', label: 'Devis', icon: <Calculator size={18} /> }]),
        ],
      },
      {
        title: 'Finance',
        items: [
          { to: '/factures',  label: 'Factures',       icon: <FileText size={18} /> },
          { to: '/paiements', label: 'Paiements',      icon: <Banknote size={18} /> },
          { to: '/avoirs',    label: 'Avoirs clients', icon: <Wallet size={18} /> },
          // Dépenses & fournisseurs : module premium, inclus dans toutes les formules.
          ...(canSuppliersExpenses
            ? [
                { to: '/depenses',     label: 'Dépenses',     icon: <TrendingDown size={18} /> },
                { to: '/fournisseurs', label: 'Fournisseurs', icon: <Truck size={18} /> },
              ]
            : []),
          // Bénéfice, prix d'achat et clôture des mois : responsables et comptable
          ...(peutFinances ? [{ to: '/resultat', label: 'Compte de résultat', icon: <Scale size={18} /> }] : []),
        ],
      },
    ]

    if (isAdmin) {
      base.push({
        title: 'Administration',
        items: [
          { to: '/users',           label: 'Utilisateurs',          icon: <UserCheck size={18} /> },
          { to: '/activites',       label: "Journal d'activité",    icon: <Activity size={18} /> },
          { to: '/agency/abonnement', label: 'Abonnement',          icon: <Crown size={18} /> },
          { to: '/agency/settings', label: "Paramètres de l'agence", icon: <Settings size={18} /> },
        ],
      })
    }

    return base
  }, [isAdmin, isComptable, peutFinances, isPlatformView, canSuppliersExpenses, canDossiers])

  const isActive = (to: string) =>
    location.pathname === to || (to !== '/' && location.pathname.startsWith(to + '/'))
    || (to === '/voyages' && /^\/(departs|inscriptions)(\/|$)/.test(location.pathname))

  return (
    <aside className="ut-sidebar">

      {/* ── Header (brand de l'agence courante OU badge "Plateforme" pour super_admin) ── */}
      <div className="ut-side-header">
        {isPlatformView ? (
          /* Mode plateforme : badge dédié super-admin */
          collapsed ? (
            <div className="flex w-full justify-center">
              <div className="w-7 h-7 rounded-lg bg-red-600 text-white flex items-center justify-center">
                <ShieldAlert size={18} />
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <div className="w-8 h-8 shrink-0 rounded-lg bg-red-600 text-white flex items-center justify-center shadow-sm">
                <ShieldAlert size={16} />
              </div>
              <div className="min-w-0 leading-tight">
                <div className="text-[12.5px] font-bold text-gray-900 dark:text-gray-100 truncate tracking-tight">
                  Super-admin
                </div>
                <div className="text-[12px] text-gray-500 dark:text-gray-400 truncate">
                  Pilotage plateforme
                </div>
              </div>
            </div>
          )
        ) : collapsed ? (
          <div className="flex w-full justify-center">
            <div className="ut-side-logo">
              <img src={logoSrc} alt={agency?.ref_prefix || 'UT'} className="h-6 w-auto object-contain" draggable={false} />
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <div className="ut-side-logo">
              <img src={logoSrc} alt={agencyName} className="h-6 w-auto object-contain" draggable={false} />
            </div>
            <div className="min-w-0 leading-tight">
              <div className="text-[12.5px] font-bold text-gray-900 dark:text-gray-100 truncate tracking-tight">
                {agencyName}
              </div>
              <div className="text-[12px] text-gray-500 dark:text-gray-400 truncate">
                {agencyTagline}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ── Nav (bordures entre sections) ── */}
      <nav className="ut-side-nav">
        {groups.map((g, gi) => (
          <div
            key={g.title}
            className={[
              'py-2',
              gi > 0 ? 'border-t border-black/[0.05] dark:border-white/[0.06]' : '',
            ].join(' ')}
          >
            {/* Titre de groupe */}
            {!collapsed && (
              <div className="px-5 pt-1 pb-1.5">
                <span className="text-[12px] font-semibold text-gray-600 dark:text-gray-400">
                  {g.title}
                </span>
              </div>
            )}

            <div className="flex flex-col">
              {g.items.map((item) => (
                <NavItem
                  key={item.to}
                  item={item}
                  active={isActive(item.to)}
                  onClick={onNavigate}
                  collapsed={collapsed}
                />
              ))}
            </div>
          </div>
        ))}
      </nav>

      {/* ── Footer : aide + préférences + réduction du menu ── */}
      <div className="ut-side-footer">
        {collapsed ? (
          /* Mode réduit : juste le toggle */
          onToggleCollapse && (
            <div className="flex justify-center">
              <Tooltip title="Agrandir le menu" placement="right">
                <IconButton onClick={onToggleCollapse} aria-label="Agrandir le menu" sx={{ color: 'text.secondary' }}>
                  <ChevronsRight size={20} />
                </IconButton>
              </Tooltip>
            </div>
          )
        ) : (
          <div className="flex items-center justify-between gap-1">
            <div className="flex items-center gap-0.5">
              <Button
                component="a"
                href={agencyWhatsAppUrl("Bonjour, j'ai besoin d'aide sur Hironda.")}
                target="_blank"
                rel="noopener noreferrer"
                title="Contacter le support Hironda sur WhatsApp"
                size="small"
                startIcon={<HelpCircle size={18} />}
                sx={{ color: 'text.secondary', minHeight: 36 }}
              >
                Aide
              </Button>
              <Tooltip title="Préférences">
                <IconButton component={NavLink} to="/profile" onClick={onNavigate} aria-label="Préférences" size="small" sx={{ color: 'text.secondary', width: 36, height: 36 }}>
                  <Settings size={18} />
                </IconButton>
              </Tooltip>
            </div>

            {onToggleCollapse && (
              <Button onClick={onToggleCollapse} title="Réduire le menu" size="small" startIcon={<ChevronsLeft size={18} />} sx={{ color: 'text.secondary', minHeight: 36 }}>
                Réduire
              </Button>
            )}
          </div>
        )}
      </div>

    </aside>
  )
}

export default Sidebar
