// src/features/rappels/RappelsPage.tsx
// Ce qu'il faut faire avant les départs : reste à payer, échéances, prestations, passeports, devis, visas, et les
// clients partis l'an dernier à la même période. Tout est recalculé à l'ouverture ; chaque
// matin, l'équipe est prévenue s'il y a du nouveau.
import React, { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import Button from '@mui/material/Button'
import {
  AlarmClock, ArrowRight, BadgeAlert, Banknote, Calculator, CalendarCheck, CalendarDays, CheckCircle2, ClipboardList, Mail, MessageCircle, Repeat, Stamp, type IconComponent,
} from '../../ui/icons'
import { cx, money } from '../../lib/helpers'
import { useAgency } from '../../hooks/useAgency'
import { dateCourte, Echeance, EnteteListe, Etat, ligne, lienLigne, panneau, texteReste, VideListe } from '../../ui/Liste'
import { LoadError } from '../../ui/LoadError'
import { Skeleton } from '../../ui/Skeleton'
import WhatsAppSendModal, { type PieceJointe, type Template } from '../../ui/WhatsAppSendModal'
import { normalizePhone } from '../../lib/whatsapp'
import { URGENTS, useRappels, type CategorieRappel, type Rappel } from './useRappels'

type Envoi = { r: Rappel; modele: Template }

/** « Dakar » flèche « Djeddah », ou l'hôtel, le voyage, le visa. */
function Objet({ r }: { r: Rappel }) {
  if (r.trajet && (r.trajet.de || r.trajet.vers)) {
    return (
      <span className="flex min-w-0 items-center gap-1">
        {r.trajet.de && <span className="truncate">{r.trajet.de}</span>}
        {r.trajet.de && r.trajet.vers && <ArrowRight size={11} className="shrink-0" aria-label="vers" />}
        {r.trajet.vers && <span className="truncate">{r.trajet.vers}</span>}
      </span>
    )
  }
  return <span className="block truncate">{r.detail || r.reference}</span>
}

/** Ce que le client lit dans le message : « vol pour Djeddah », « Hôtel Teranga ». */
function objetTexte(r: Rappel): string | null {
  if (r.trajet?.vers) return `vol pour ${r.trajet.vers}`
  return r.detail || null
}

function dateLongue(iso?: string | null) {
  return iso ? new Date(iso.slice(0, 10) + 'T00:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }) : ''
}

function Section({ id, Icone, titre, sous, items, rendu, vide = 'Rien à signaler.' }: {
  id: CategorieRappel
  Icone: IconComponent
  titre: string
  sous: string
  items: Rappel[]
  rendu: (r: Rappel) => React.ReactNode
  vide?: string
}) {
  return (
    <section id={id} className={cx(panneau, 'scroll-mt-20 overflow-hidden')} aria-labelledby={`titre-${id}`}>
      <div className="flex items-center gap-3 border-b border-black/[0.06] px-4 py-3 dark:border-white/[0.08] sm:px-5">
        <span aria-hidden className={cx('flex h-9 w-9 shrink-0 items-center justify-center rounded-xl',
          items.length > 0 ? 'bg-[#F07A1C]/10 text-[var(--ut-orange-texte)]' : 'bg-[#052468]/[0.06] text-[var(--ut-navy)] dark:bg-white/[0.08] dark:text-[var(--ut-bleu)]')}>
          <Icone size={18} />
        </span>
        <div className="min-w-0 flex-1">
          <h2 id={`titre-${id}`} className="text-[15px] font-bold text-gray-900 dark:text-gray-100">
            {titre}
            {items.length > 0 && <span className="ml-1.5 font-semibold tabular-nums text-[#265EF2] dark:text-[var(--ut-bleu)]">({items.length})</span>}
          </h2>
          <p className="text-xs text-gray-500 dark:text-gray-400">{sous}</p>
        </div>
      </div>
      {items.length === 0 ? (
        <p className="flex items-center gap-2 px-4 py-3.5 text-sm text-gray-500 dark:text-gray-400 sm:px-5">
          <CheckCircle2 size={16} className="text-emerald-600 dark:text-emerald-400" />{vide}
        </p>
      ) : (
        <ul className="divide-y divide-black/[0.05] dark:divide-white/[0.06]">
          {items.map((r) => <li key={r.cle} className={cx(ligne, 'flex flex-wrap items-center gap-x-4 gap-y-2 sm:px-5')}>{rendu(r)}</li>)}
        </ul>
      )}
    </section>
  )
}

/** Date du départ et « dans 3 jours ». */
function Quand({ iso, passe }: { iso: string; passe?: boolean }) {
  return (
    <div className="w-32 shrink-0">
      <div className="text-sm font-semibold text-gray-800 dark:text-gray-100">{dateCourte(iso)}</div>
      {passe ? <span className="text-xs text-gray-500 dark:text-gray-400">l'an dernier</span> : <Echeance iso={iso} />}
    </div>
  )
}

/** Nom (toute la ligne mène au dossier) et ce qu'il concerne. */
function Qui({ to, titre, children }: { to: string; titre: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="min-w-0 flex-1 basis-48">
      <Link to={to} className={lienLigne}>{titre}</Link>
      {children && <div className="text-xs text-gray-500 dark:text-gray-400">{children}</div>}
    </div>
  )
}

function BoutonWhatsApp({ r, onEnvoyer }: { r: Rappel; onEnvoyer: () => void }) {
  const tel = !!r.telephone && !!normalizePhone(r.telephone)
  // Sans numéro, le message peut partir par e-mail depuis la fiche du client
  if (!tel && !r.client_id) {
    return <span className="relative z-10 text-xs text-gray-500 dark:text-gray-400">Pas de contact</span>
  }
  return (
    <Button variant="outlined" size="small" onClick={onEnvoyer} startIcon={tel ? <MessageCircle size={16} /> : <Mail size={16} />}
      aria-label={`Écrire à ${r.client ?? 'ce client'}`} sx={{ position: 'relative', zIndex: 1, minHeight: 36, px: 1.5 }}>
      Écrire
    </Button>
  )
}

/** Ce que l'e-mail peut joindre en PDF selon le rappel. */
function piecesDe(r: Rappel, modele: Template): PieceJointe[] {
  if (r.source === 'facture' && r.facture_id) return [{ type: 'facture', id: r.facture_id, label: `Facture ${r.reference ?? ''}`.trim() }]
  if (r.source === 'cotation') return [{ type: 'cotation', id: r.id, label: `Proposition ${r.reference ?? ''}`.trim() }]
  if (r.source === 'reservation' && modele === 'devis') return [{ type: 'devis', id: r.id, label: `Devis ${r.reference ?? ''}`.trim() }]
  return []
}

export default function RappelsPage() {
  const q = useRappels()
  const { agency } = useAgency()
  const location = useLocation()
  const [envoi, setEnvoi] = useState<Envoi | null>(null)
  const d = q.data
  const r = d?.rappels
  const g = d?.regles

  // Lien « /rappels#relancer » d'une notification : aller à la bonne section une fois chargée
  useEffect(() => {
    if (!d || !location.hash) return
    document.getElementById(location.hash.slice(1))?.scrollIntoView({ block: 'start' })
  }, [d, location.hash])

  const rien = !!r && URGENTS.every((k) => (r[k] ?? []).length === 0) && r.relancer.length === 0
  const ecrire = (x: Rappel, modele: Template) => () => setEnvoi({ r: x, modele })

  return (
    <div className="space-y-5">
      <EnteteListe Icone={AlarmClock} titre="Rappels"
        resume="Ce qu'il faut faire avant les départs. Chaque matin, l'équipe est prévenue s'il y a du nouveau." />

      {q.isError && <LoadError what="les rappels" erreur={q.error} onRetry={() => q.refetch()} />}

      {q.isLoading && (
        <div className="space-y-4">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-28 w-full rounded-2xl" />)}</div>
      )}

      {rien && (
        <section className={panneau}>
          <VideListe Icone={CheckCircle2} titre="Rien à faire pour le moment"
            texte="Aucun départ proche avec un reste à payer ou des prestations à réserver, aucun passeport trop court, aucun devis, visa ni proposition en attente." />
        </section>
      )}

      {r && g && !rien && <>
        <Section id="reste" Icone={Banknote} titre="Reste à payer avant le départ" items={r.reste}
          sous={`Départ dans ${g.jours_reste} jours ou moins, facture pas encore soldée`}
          rendu={(x) => <>
            <Quand iso={x.date} />
            <Qui to={x.url} titre={x.client ?? x.reference}><Objet r={x} /></Qui>
            <div className="shrink-0 text-right">
              <div className={cx('text-sm tabular-nums', texteReste)}>{money(Math.round(x.montant ?? 0))}</div>
              <div className="text-xs text-gray-500 dark:text-gray-400">reste à payer</div>
            </div>
            <BoutonWhatsApp r={x} onEnvoyer={ecrire(x, 'departProche')} />
          </>} />

        <Section id="echeances" Icone={CalendarDays} titre="Échéances à relancer" items={r.echeances ?? []}
          sous={`Paiements en plusieurs fois : versements prévus dans les ${g.jours_echeance} prochains jours ou déjà en retard`}
          vide="Aucun versement prévu dans les prochains jours."
          rendu={(x) => <>
            <Quand iso={x.date} />
            <Qui to={x.url} titre={x.client ?? x.reference}>
              <span className="block truncate">{[x.libelle || 'Échéance', x.detail, (x.nombre ?? 1) > 1 ? `${x.nombre} versements` : null].filter(Boolean).join(', ')}</span>
            </Qui>
            <div className="shrink-0 text-right">
              <div className={cx('text-sm tabular-nums', texteReste)}>{money(Math.round(x.montant ?? 0))}</div>
              {x.en_retard
                ? <Etat ton="rouge">{`${x.retard} jour${(x.retard ?? 0) > 1 ? 's' : ''} de retard`}</Etat>
                : <div className="text-xs text-gray-500 dark:text-gray-400">à régler</div>}
            </div>
            <BoutonWhatsApp r={x} onEnvoyer={ecrire(x, 'echeance')} />
          </>} />

        <Section id="prestations" Icone={CalendarCheck} titre="Prestations à réserver" items={r.prestations ?? []}
          sous={`Départ dans ${g.jours_prestations ?? 30} jours ou moins, ou option qui se termine dans ${g.jours_option ?? 3} jours`}
          vide="Tout est réservé pour les prochains départs."
          rendu={(x) => <>
            <Quand iso={x.date} />
            <Qui to={x.url} titre={x.detail}>
              {x.nombre === x.total ? `${x.total} prestation${(x.total ?? 0) > 1 ? 's' : ''} à réserver` : `${x.nombre} à réserver sur ${x.total} prestations`}
            </Qui>
            {x.option && <div className="shrink-0">{x.option_passee ? <Etat ton="rouge">Option terminée</Etat> : <Etat ton="orange">Option jusqu'au {dateCourte(x.option, false)}</Etat>}</div>}
          </>} />

        <Section id="passeports" Icone={BadgeAlert} titre="Passeports à vérifier" items={r.passeports}
          sous={`Départ dans ${g.jours_passeport} jours ou moins, passeport valable moins de ${g.mois_validite} mois après le voyage`}
          vide="Aucun passeport trop court parmi ceux saisis."
          rendu={(x) => <>
            <Quand iso={x.date} />
            <Qui to={x.url} titre={x.personne}>
              <span className="flex min-w-0 items-center gap-1">
                {x.client && x.client !== x.personne && <span className="shrink-0">Client {x.client},</span>}
                <Objet r={x} />
              </span>
            </Qui>
            <div className="shrink-0">
              {x.expire_avant_depart
                ? <Etat ton="rouge">Expiré au départ</Etat>
                : <Etat ton="orange">Fin le {dateLongue(x.expiration)}</Etat>}
            </div>
            <BoutonWhatsApp r={x} onEnvoyer={ecrire(x, 'passeport')} />
          </>} />

        <Section id="devis" Icone={ClipboardList} titre="Réservations pas encore confirmées" items={r.devis}
          sous={`Enregistrées comme devis, départ dans ${g.jours_devis} jours ou moins`}
          rendu={(x) => <>
            <Quand iso={x.date} />
            <Qui to={x.url} titre={x.client ?? x.reference}><Objet r={x} /></Qui>
            <div className="shrink-0"><Etat ton="ambre">En attente</Etat></div>
            <BoutonWhatsApp r={x} onEnvoyer={ecrire(x, 'devis')} />
          </>} />

        <Section id="visas" Icone={Stamp} titre="Visas pas encore obtenus" items={r.visas}
          sous={`Départ dans ${g.jours_visa} jours ou moins, décision pas encore rendue`}
          rendu={(x) => <>
            <Quand iso={x.date} />
            <Qui to={x.url} titre={x.client ?? x.reference}><Objet r={x} /></Qui>
            <div className="shrink-0"><Etat ton="ambre">{x.etape}</Etat></div>
          </>} />

        <Section id="cotations" Icone={Calculator} titre="Devis à relancer" items={r.cotations ?? []}
          sous={`Devis envoyés depuis ${g.jours_cotation ?? 3} jours ou plus, sans réponse du client`}
          vide="Aucune proposition en attente de réponse."
          rendu={(x) => <>
            <div className="w-40 shrink-0">
              <div className="text-sm font-semibold text-gray-800 dark:text-gray-100">{dateCourte(x.date)}</div>
              <span className="text-xs text-gray-500 dark:text-gray-400">envoyée il y a {x.jours} jours</span>
            </div>
            <Qui to={x.url} titre={x.client ?? x.reference}><span className="block truncate">{x.detail}</span></Qui>
            <div className="shrink-0 text-right">
              <div className="text-sm font-semibold tabular-nums text-gray-800 dark:text-gray-100">{money(Math.round(x.montant ?? 0))}</div>
              <div className="text-xs text-gray-500 dark:text-gray-400">{x.expiration ? `valable jusqu'au ${dateCourte(x.expiration)}` : 'proposé'}</div>
            </div>
            <BoutonWhatsApp r={x} onEnvoyer={ecrire(x, 'relanceCotation')} />
          </>} />

        <Section id="relancer" Icone={Repeat} titre="Clients de l'an dernier à relancer" items={r.relancer}
          sous={`Partis à cette période l'an dernier (${g.fenetre_relance} prochains jours), sans nouvelle vente depuis ${g.jours_sans_vente} jours`}
          vide="Personne à relancer pour cette période."
          rendu={(x) => <>
            <Quand iso={x.date} passe />
            <Qui to={x.client_url ?? x.url} titre={x.client ?? x.reference}><Objet r={x} /></Qui>
            {x.telephone && <div className="shrink-0 text-sm tabular-nums text-gray-600 dark:text-gray-300">{x.telephone}</div>}
            <BoutonWhatsApp r={x} onEnvoyer={ecrire(x, 'relanceAnnee')} />
          </>} />
      </>}

      {envoi && (
        <WhatsAppSendModal open onClose={() => setEnvoi(null)} defaultTemplate={envoi.modele} allowedTemplates={[envoi.modele, 'custom']}
          context={{
            client: {
              id: envoi.r.client_id ?? null,
              prenom: envoi.r.prenom ?? null,
              nom: (envoi.r.client ?? '').replace(envoi.r.prenom ?? '', '').trim() || null,
              telephone: envoi.r.telephone ?? null,
            },
            reservation: { reference: envoi.r.reference ?? null },
            facture: envoi.r.source === 'facture' ? { numero: envoi.r.reference ?? null } : undefined,
            rappel: {
              date: envoi.r.date, detail: objetTexte(envoi.r), montant: envoi.r.montant ?? null,
              expiration: envoi.r.expiration ?? null, expireAvantDepart: envoi.r.expire_avant_depart,
              libelle: envoi.r.libelle ?? null, enRetard: envoi.r.en_retard,
            },
            proposition: envoi.r.lien ? { titre: envoi.r.detail, lien: envoi.r.lien } : undefined,
            agencyName: agency?.name, agencyPhone: agency?.phone ?? undefined,
          }}
          dossier={envoi.r.source === 'depart' ? null : { type: envoi.r.source, id: envoi.r.id }}
          pieces={piecesDe(envoi.r, envoi.modele)} />
      )}
    </div>
  )
}
