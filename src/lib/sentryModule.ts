// Seulement ce dont le site a besoin : le reste de Sentry (rejeu de session, avis, etc.) n'est jamais chargé
export { captureException, init } from '@sentry/react'
