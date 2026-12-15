// src/features/cotations/CotationReglagesSection.tsx
// Paramètres de l'agence : sa façon de calculer une cotation.
import React, { useEffect, useRef } from 'react'
import InputAdornment from '@mui/material/InputAdornment'
import TextField from '@mui/material/TextField'
import { CalendarDays, Calculator, TrendingUp } from '../../ui/icons'
import { CaseACocher, Champ, ChampListe, ChampMontant, GrilleChamps, GroupeChamps } from '../../ui/Champs'
import { SectionFiche } from '../../ui/Fiche'
import { useMontant } from '../../ui/Montant'
import { GAIN_MODES, type CotationReglages, type GainMode, type OptionCotation } from './types'

const OPTIONS: { key: OptionCotation; label: string; aide: string }[] = [
  { key: 'frais_dossier', label: 'Frais de dossier', aide: 'Un montant ajouté à chaque voyage' },
  { key: 'imprevus', label: 'Imprévus', aide: 'Une réserve ajoutée au coût' },
  { key: 'commission', label: "Commission d'apporteur", aide: 'Reversée à la personne qui amène le client' },
  { key: 'enfants', label: 'Enfants', aide: 'Un prix enfant, selon leur coût à chaque prestation' },
  { key: 'individuelles', label: 'Chambres seules', aide: 'Un supplément pour les adultes qui ne partagent pas leur chambre' },
  { key: 'gratuites', label: 'Gratuités', aide: 'Des voyageurs qui ne paient pas, comme un accompagnateur' },
  { key: 'arrondi', label: 'Arrondir le prix', aide: 'Au multiple supérieur' },
  { key: 'euros', label: 'Prix en euros', aide: 'Le total est aussi indiqué en euros au client' },
]

/** Montant compact, posé à droite d'une option cochée. */
function MontantCourt({ label, unite, value, onChange, decimales = 0 }: { label: string; unite: string; value: number | null; onChange: (n: number | null) => void; decimales?: number }) {
  const m = useMontant(value, onChange, true, decimales)
  return (
    <TextField size="small" value={m.value} onChange={(e) => m.onChange(e.target.value)} onFocus={m.onFocus} onBlur={m.onBlur} placeholder="0" sx={{ width: 190 }}
      slotProps={{
        htmlInput: { inputMode: m.inputMode, 'aria-label': label, className: 'text-right font-semibold tabular-nums' },
        input: { endAdornment: <InputAdornment position="end"><span className="text-[0.8rem] font-semibold">{unite}</span></InputAdornment> },
      }} />
  )
}

export function CotationReglagesSection({ value: r, onChange }: { value: CotationReglages; onChange: (r: CotationReglages) => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const maj = (p: Partial<CotationReglages>) => onChange({ ...r, ...p })

  // Lien direct depuis une cotation : /agency/settings#cotations
  useEffect(() => {
    if (window.location.hash === '#cotations') ref.current?.scrollIntoView({ block: 'start' })
  }, [])

  const champ: Partial<Record<OptionCotation, React.ReactNode>> = {
    frais_dossier: <MontantCourt label="Frais de dossier" unite="XOF" value={r.frais_dossier} onChange={(n) => maj({ frais_dossier: n ?? 0 })} />,
    imprevus: <MontantCourt label="Imprévus" unite="XOF" value={r.imprevus} onChange={(n) => maj({ imprevus: n ?? 0 })} />,
    commission: <MontantCourt label="Commission" unite="%" decimales={2} value={r.commission_pct} onChange={(n) => maj({ commission_pct: Math.min(100, n ?? 0) })} />,
    arrondi: <MontantCourt label="Arrondi" unite="XOF" value={r.arrondi} onChange={(n) => maj({ arrondi: Math.min(1000000, n ?? 0) })} />,
    euros: <MontantCourt label="Taux de 1 euro" unite="XOF / EUR" decimales={3} value={r.taux_eur} onChange={(n) => maj({ taux_eur: n ?? 0 })} />,
  }

  return (
    <div ref={ref} id="cotations" className="scroll-mt-4">
      <SectionFiche titre="Cotations" Icone={Calculator}>
        <p className="mb-4 text-sm text-gray-600 dark:text-gray-400">Votre façon de calculer, reprise sur chaque nouvelle cotation. Les cotations déjà enregistrées ne changent pas.</p>

        <GrilleChamps>
          <ChampListe label="Je gagne" Icone={TrendingUp} value={r.gain_mode} onChange={(v) => maj({ gain_mode: v as GainMode, gain_valeur: 0 })} options={GAIN_MODES} />
          <ChampMontant label={GAIN_MODES.find((m) => m.value === r.gain_mode)?.champ ?? 'Valeur'} devise={r.gain_mode === 'pct' ? '%' : 'XOF'}
            decimales={r.gain_mode === 'pct' ? 2 : 0} value={r.gain_valeur} onChange={(n) => maj({ gain_valeur: n ?? 0 })} />
        </GrilleChamps>

        <div className="mt-6">
          <GroupeChamps titre="Ce que vous utilisez" aide="Ce qui n'est pas coché n'apparaît pas dans vos cotations.">
            <ul className="divide-y divide-[#052468]/[0.07] rounded-xl border border-[#052468]/[0.1] dark:divide-white/[0.07] dark:border-white/[0.1]">
              {OPTIONS.map((o) => (
                <li key={o.key} className="flex min-h-[60px] flex-wrap items-center justify-between gap-x-4 gap-y-2 px-3 py-2">
                  <CaseACocher label={o.label} aide={o.aide} checked={r.options[o.key]} onChange={(c) => maj({ options: { ...r.options, [o.key]: c } })} />
                  {r.options[o.key] && champ[o.key]}
                </li>
              ))}
            </ul>
          </GroupeChamps>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-[200px_minmax(0,1fr)]">
          <Champ label="Prix valable" Icone={CalendarDays} inputMode="numeric" maxLength={3} placeholder="Sans limite" fin={<span className="text-sm text-gray-500 dark:text-gray-400">jours</span>}
            value={r.validite_jours ? String(r.validite_jours) : ''}
            onChange={(v) => { const n = parseInt(v.replace(/\D/g, ''), 10); maj({ validite_jours: Number.isFinite(n) && n > 0 ? Math.min(365, n) : null }) }} />
          <Champ label="Conditions de vente" aide="Visibles par le client." lignes={3} maxLength={5000} placeholder="Acompte de 30 % à la réservation…"
            value={r.conditions ?? ''} onChange={(v) => maj({ conditions: v || null })} />
        </div>
      </SectionFiche>
    </div>
  )
}
