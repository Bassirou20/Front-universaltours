// src/lib/routeMeta.tsx
// Source unique des libellés de pages : fil d'Ariane (Topbar) + titre d'onglet.
// Toute nouvelle route de App.tsx doit avoir une entrée ici.
import React, { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { pagePublique } from './referencement'
import { LayoutGrid, Users, Hotel, CalendarCheck, Stamp, FileText, CreditCard, TrendingDown, Truck, Activity, Settings, User, Bell, BarChart3, Building, Megaphone, Calculator, Compass, CalendarDays, Ticket, Banknote, Wallet, UserCheck, Crown, FolderOpen, AlarmClock, ListChecks, Scale } from '../ui/icons'

export type RouteMeta = {
  /** Libellé affiché dans le fil d'Ariane et le titre d'onglet. */
  label: string
  icon?: React.ReactNode
  /** Groupe du menu latéral (premier niveau du fil d'Ariane). */
  parent?: string
}

export const APP_NAME = 'Hironda'

export const ROUTE_META: Record<string, RouteMeta> = {
  // ── Application (authentifié) ──
  '/dashboard':       { label: 'Tableau de bord',        icon: <LayoutGrid size={14} /> },
  '/rappels':         { label: 'Rappels',                icon: <AlarmClock size={14} /> },
  '/taches':          { label: 'Tâches',                 icon: <ListChecks size={14} /> },
  '/clients':         { label: 'Clients',                icon: <Users size={14} />,         parent: 'Opérations' },
  '/dossiers':        { label: 'Dossiers',               icon: <FolderOpen size={14} />,    parent: 'Opérations' },
  '/reservations':    { label: 'Réservations',           icon: <CalendarCheck size={14} />, parent: 'Opérations' },
  '/voyages':         { label: 'Voyages',                icon: <Compass size={14} />,       parent: 'Opérations' },
  '/departs':         { label: 'Départs',                icon: <CalendarDays size={14} />,  parent: 'Opérations' },
  '/inscriptions':    { label: 'Inscriptions',           icon: <Ticket size={14} />,        parent: 'Opérations' },
  '/visas':           { label: 'Demandes de visa',       icon: <Stamp size={14} />,         parent: 'Opérations' },
  '/devis':           { label: 'Devis',                  icon: <Calculator size={14} />,    parent: 'Opérations' },
  '/factures/tri':    { label: 'Ventes sans facture', icon: <FileText size={14} />,   parent: 'Finance' },
  '/factures':        { label: 'Factures',               icon: <FileText size={14} />,      parent: 'Finance' },
  '/paiements':       { label: 'Paiements',              icon: <Banknote size={14} />,    parent: 'Finance' },
  '/avoirs':          { label: 'Avoirs clients',         icon: <Wallet size={14} />,     parent: 'Finance' },
  '/depenses':        { label: 'Dépenses',               icon: <TrendingDown size={14} />,  parent: 'Finance' },
  '/fournisseurs':    { label: 'Fournisseurs',           icon: <Truck size={14} />,         parent: 'Finance' },
  '/resultat':        { label: 'Compte de résultat',     icon: <Scale size={14} />,         parent: 'Finance' },
  '/users':           { label: 'Utilisateurs',           icon: <UserCheck size={14} />,   parent: 'Administration' },
  '/activites':       { label: "Journal d'activité",     icon: <Activity size={14} />,      parent: 'Administration' },
  '/agency/abonnement': { label: 'Abonnement',           icon: <Crown size={14} />,    parent: 'Administration' },
  '/hotels-vehicules': { label: 'Hôtels et véhicules',   icon: <Hotel size={14} />,         parent: 'Administration' },
  '/agency/settings': { label: "Paramètres de l'agence", icon: <Settings size={14} />,      parent: 'Administration' },
  '/profile':         { label: 'Mon profil',             icon: <User size={14} />,          parent: 'Compte' },
  '/notifications':   { label: 'Notifications',          icon: <Bell size={14} />,          parent: 'Compte' },

  // ── Plateforme (super_admin) ──
  '/super-admin/dashboard':     { label: "Vue d'ensemble",       icon: <BarChart3 size={14} />,  parent: 'Plateforme' },
  '/super-admin/agencies':      { label: 'Toutes les agences',   icon: <Building size={14} />,   parent: 'Plateforme' },
  '/super-admin/revenue':       { label: 'Revenu et abonnements', icon: <CreditCard size={14} />, parent: 'Plateforme' },
  '/super-admin/announcements': { label: 'Annonces',             icon: <Megaphone size={14} />,  parent: 'Plateforme' },
  '/super-admin/activity':      { label: "Journal d'activité",   icon: <Activity size={14} />,   parent: 'Plateforme' },

  // ── Pages publiques (titre d'onglet uniquement) ──
  '/login':           { label: 'Connexion' },
  '/signup':          { label: 'Créer un compte' },
  '/verify-email':    { label: "Vérification de l'email" },
  '/forgot-password': { label: 'Mot de passe oublié' },
  '/reset-password':  { label: 'Nouveau mot de passe' },
  '/cgu':             { label: "Conditions d'utilisation" },
  '/confidentialite': { label: 'Politique de confidentialité' },
  '/demo':            { label: 'Démo vidéo' },
  '/suivi':           { label: 'Suivi de votre dossier' },
  '/proposition':     { label: 'Votre proposition' },
}

/** Route la plus précise correspondant au chemin (ex. /reservations/12 → /reservations). */
export function getRouteBase(pathname: string): string | null {
  if (ROUTE_META[pathname]) return pathname
  return Object.keys(ROUTE_META)
    .filter((k) => pathname.startsWith(k + '/'))
    .sort((a, b) => b.length - a.length)[0] ?? null
}

/** Métadonnées de la route la plus précise correspondant au chemin (ex. /reservations/12 → /reservations). */
export function getRouteMeta(pathname: string): RouteMeta | null {
  const base = getRouteBase(pathname)
  return base ? ROUTE_META[base] : null
}

export function useRouteMeta(): RouteMeta | null {
  const { pathname } = useLocation()
  return getRouteMeta(pathname)
}

/**
 * Met à jour le titre de l'onglet à chaque changement de page :
 * « Clients – Hironda ». Les pages publiques gardent le titre lu par Google (referencement.ts).
 * Monté une fois dans App.tsx.
 */
export function DocumentTitle() {
  const { pathname } = useLocation()
  useEffect(() => {
    const meta = getRouteMeta(pathname)
    const publique = pagePublique(pathname)
    document.title = publique ? publique.titre : meta ? `${meta.label} – ${APP_NAME}` : APP_NAME
  }, [pathname])
  return null
}
