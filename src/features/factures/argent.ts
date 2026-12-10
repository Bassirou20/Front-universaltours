// src/features/factures/argent.ts — quelle facture montrer pour une réservation, et ce qui est payé
export type FactureBrute = {
  id: number; numero?: string | null; statut?: string | null; nature?: string | null; montant_total?: number | string | null
  date_facture?: string | null; created_at?: string | null; paiements?: PaiementBrut[] | null
}
export type PaiementBrut = { id?: number; montant?: number | string | null; statut?: string | null; mode_paiement?: string | null; date_paiement?: string | null; created_at?: string | null; reference?: string | null }

const liste = (r: any): FactureBrute[] => {
  const fs = r?.factures
  const arr = Array.isArray(fs) ? fs : Array.isArray(fs?.data) ? fs.data : []
  return arr.length ? arr : r?.facture && typeof r.facture === 'object' ? [r.facture] : []
}
export const payeDe = (f?: FactureBrute | null) =>
  (Array.isArray(f?.paiements) ? f!.paiements! : []).reduce((s, p) => (!p.statut || p.statut === 'recu' ? s + (Number(p.montant) || 0) : s), 0)

/** Facture active du dossier (celle qui a reçu de l'argent s'il en reste deux), sinon sa pénalité. */
export function factureActive(r: any): FactureBrute | null {
  const actives = liste(r).filter((f) => f.statut !== 'annule')
  const tri = (a: FactureBrute, b: FactureBrute) => payeDe(b) - payeDe(a) || b.id - a.id
  return actives.filter((f) => f.nature !== 'penalite').sort(tri)[0] ?? actives.sort(tri)[0] ?? null
}
/** Tous les mouvements du dossier, remboursements compris, du plus récent au plus ancien. */
export const mouvements = (r: any): PaiementBrut[] =>
  liste(r).flatMap((f) => (Array.isArray(f.paiements) ? f.paiements : []))
    .sort((a, b) => String(b.date_paiement ?? b.created_at ?? '').localeCompare(String(a.date_paiement ?? a.created_at ?? '')) || (b.id ?? 0) - (a.id ?? 0))

export function resumePaiement(r: any) {
  // Une facture en brouillon (devis pas encore accepté) ne compte pas : rien n'est dû
  const active = factureActive(r)
  const facture = active && active.statut !== 'brouillon' ? active : null
  const annulee = String(r?.statut ?? '').startsWith('annul')
  const total = facture ? Number(facture.montant_total) || 0 : annulee ? 0 : Number(r?.montant_total) || 0
  const paid = payeDe(facture)
  const remaining = Math.max(0, total - paid)
  const percent = total > 0 ? Math.max(0, Math.min(100, Math.floor((paid / total) * 100))) : 0
  const solde = !!facture && remaining <= 0.5
  const tone: 'gray' | 'amber' | 'green' = solde ? 'green' : paid > 0.5 ? 'amber' : 'gray'
  const label = !facture ? (annulee ? 'Annulée' : r?.statut === 'en_attente' ? 'Devis' : 'Sans facture') :solde ? 'Payé' : paid > 0.5 ? 'Partiel' : 'Non payé'
  return { total, paid, remaining, percent, label, tone, facture: facture as any, paiements: mouvements(r) as any[] }
}

/** La facture sur laquelle encaisser le prochain paiement (pénalité en dernier), avec ce qu'il y reste. */
export function factureARegler(r: any): { facture: FactureBrute; reste: number } | null {
  const ouvertes = liste(r).filter((f) => f.statut !== 'annule' && f.statut !== 'brouillon')
    .sort((a, b) => (a.nature === 'penalite' ? 1 : 0) - (b.nature === 'penalite' ? 1 : 0) || a.id - b.id)
  for (const f of ouvertes) {
    const reste = (Number(f.montant_total) || 0) - payeDe(f)
    if (reste > 0.5) return { facture: f, reste: Math.round(reste * 100) / 100 }
  }
  return null
}
