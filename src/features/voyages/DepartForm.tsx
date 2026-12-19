// src/features/voyages/DepartForm.tsx — date, places, prix et plan de paiement propres à un départ
import React, { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import Button from '@mui/material/Button'
import IconButton from '@mui/material/IconButton'
import { MapPin, Phone, Plus, Repeat, StickyNote, Trash2, Users } from '../../ui/icons'
import { CaseACocher, Champ, ChampListe, ChampMontant, Depliant, ErreurFormulaire, GrilleChamps, PiedFormulaire } from '../../ui/Champs'
import { api } from '../../lib/axios'
import { cx, money } from '../../lib/helpers'
import { useRole } from '../../hooks/useRole'
import { useToast } from '../../ui/Toasts'
import { errorMessage } from '../visas/visaShared'
import { auj, dateFr, useRafraichir, type Depart, type DepartDetail, type PartPlan, type Tarif } from './voyageShared'

type Props = { voyageId: number; tarifs: Tarif[]; depart?: Depart; onDone: (d: DepartDetail) => void; onCancel: () => void }

export function DepartForm({ voyageId, tarifs, depart, onDone, onCancel }: Props) {
  const toast = useToast()
  const rafraichir = useRafraichir()
  const { isAdmin } = useRole()
  const [f, setF] = useState({
    date_depart: depart?.date_depart ?? '', date_retour: depart?.date_retour ?? '', date_limite: depart?.date_limite ?? '',
    rendez_vous: depart?.rendez_vous ?? '', contact_sur_place: depart?.contact_sur_place ?? '', notes: depart?.notes ?? '',
  })
  const [places, setPlaces] = useState<number | null>(depart ? depart.places : null)
  const [prix, setPrix] = useState<Record<string, number | null>>({ ...(depart?.prix ?? {}) })
  const [ouvertPrix, setOuvertPrix] = useState(Object.keys(depart?.prix ?? {}).length > 0)
  const [plan, setPlan] = useState<PartPlan[]>(depart?.plan_paiement ?? [])
  const [ouvertPlan, setOuvertPlan] = useState((depart?.plan_paiement ?? []).length > 0)
  const [repeter, setRepeter] = useState(false)
  const [frequence, setFrequence] = useState<'semaine' | 'quinzaine' | 'mois'>('semaine')
  const [fois, setFois] = useState(4)
  const [erreur, setErreur] = useState('')
  const maj = (p: Partial<typeof f>) => setF({ ...f, ...p })
  const actifs = tarifs.filter((t) => t.actif)

  const m = useMutation({
    mutationFn: async () => {
      const vide = (s: string) => s || null
      const body: Record<string, unknown> = {
        date_depart: f.date_depart, date_retour: vide(f.date_retour), date_limite: vide(f.date_limite),
        rendez_vous: vide(f.rendez_vous.trim()), contact_sur_place: vide(f.contact_sur_place.trim()), notes: vide(f.notes.trim()),
        prix: Object.fromEntries(Object.entries(prix).filter(([, v]) => v !== null && v !== undefined)),
        plan_paiement: plan.length ? plan.map((p) => ({ pourcentage: p.pourcentage, quand: p.quand, jours: p.quand === 'avant_depart' ? (p.jours ?? 0) : null })) : null,
      }
      if (!depart || places !== depart.places) body.places = places
      if (!depart && repeter) body.repetition = { frequence, fois: Math.max(2, fois) }
      return (depart ? await api.put(`/departs/${depart.id}`, body) : await api.post(`/voyages/${voyageId}/departs`, body)).data as DepartDetail
    },
    onSuccess: (d) => { rafraichir(); toast.push({ title: depart ? 'Départ enregistré' : ((d as any).crees ?? 1) > 1 ? `${(d as any).crees} départs ajoutés` : 'Départ ajouté', tone: 'success' }); onDone(d) },
    onError: (e) => setErreur(errorMessage(e, "Le départ n'a pas pu être enregistré.")),
  })

  // Dernière date de la série, pour que l'agent voie jusqu'où il va
  const derniere = (() => {
    if (!repeter || !f.date_depart) return ''
    const d = new Date(f.date_depart + 'T00:00:00')
    if (frequence === 'mois') { const j = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + fois - 1); d.setDate(Math.min(j, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())) }
    else d.setDate(d.getDate() + (fois - 1) * (frequence === 'semaine' ? 7 : 14))
    return dateFr(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`)
  })()

  return (
    <form noValidate onSubmit={(e) => { e.preventDefault(); if (!f.date_depart) return setErreur('Indiquez la date de départ.'); if (repeter && fois < 2) setFois(2); setErreur(''); m.mutate() }}>
      <div className="space-y-5">
        <GrilleChamps>
          <Champ label="Départ" requis type="date" min={depart ? undefined : auj()} value={f.date_depart} onChange={(v) => maj({ date_depart: v })} />
          <Champ label="Retour" type="date" min={f.date_depart || undefined} value={f.date_retour} onChange={(v) => maj({ date_retour: v })} />
          <Champ label="Places" Icone={Users} inputMode="numeric" maxLength={4} placeholder="Sans limite" value={places == null ? '' : String(places)}
            onChange={(v) => { const n = parseInt(v.replace(/\D/g, ''), 10); setPlaces(Number.isFinite(n) ? n : null) }}
            aide={depart && depart.places !== null && !isAdmin ? 'Seul un responsable peut en ajouter.' : undefined} />
          <Champ label="Inscriptions jusqu'au" type="date" max={f.date_depart || undefined} value={f.date_limite} onChange={(v) => maj({ date_limite: v })} />
          <Champ className="sm:col-span-2" label="Rendez-vous" Icone={MapPin} maxLength={190} placeholder="Agence, 6 h 30" value={f.rendez_vous} onChange={(v) => maj({ rendez_vous: v })} />
          <Champ className="sm:col-span-2" label="Contact pendant le voyage" Icone={Phone} maxLength={190} placeholder="Lamine, guide, 77 000 00 00" value={f.contact_sur_place} onChange={(v) => maj({ contact_sur_place: v })}
            aide="Imprimé dans le carnet de voyage des clients." />
        </GrilleChamps>
        {!depart && (
          <div className="space-y-3 rounded-xl bg-[#F3F6FB] p-4 dark:bg-[#151f35]">
            <CaseACocher label="Répéter ce départ" checked={repeter} onChange={setRepeter} />
            {repeter && (
              <>
                <div className="grid grid-cols-[minmax(0,1fr)_120px] gap-3">
                  <ChampListe label="Fréquence" Icone={Repeat} value={frequence} onChange={(v) => setFrequence(v as typeof frequence)}
                    options={[{ value: 'semaine', label: 'Chaque semaine' }, { value: 'quinzaine', label: 'Toutes les 2 semaines' }, { value: 'mois', label: 'Chaque mois' }]} />
                  <Champ label="Départs" inputMode="numeric" chiffres value={fois ? String(fois) : ''}
                    onChange={(v) => setFois(Math.min(52, Number(v.replace(/\D/g, '') || 0)))} onBlur={() => setFois(Math.max(2, fois))} />
                </div>
                {derniere && <p className="text-xs text-gray-600 dark:text-gray-400">Le dernier : {derniere}. Une date déjà prévue n'est pas doublée.</p>}
              </>
            )}
          </div>
        )}
        <Depliant label="Changer les prix pour ce départ" ouvert={ouvertPrix} onBasculer={() => setOuvertPrix(!ouvertPrix)}>
          <p className="mb-3 text-sm text-gray-600 dark:text-gray-400">Laissez vide pour garder le prix habituel.</p>
          <GrilleChamps>
            {actifs.map((t) => (
              <ChampMontant key={t.id} label={t.libelle} aide={`Prix habituel : ${money(t.prix_base ?? t.prix)}`} placeholder="Prix habituel"
                value={prix[String(t.id)] ?? null} onChange={(n) => setPrix({ ...prix, [String(t.id)]: n })} />
            ))}
          </GrilleChamps>
        </Depliant>
        <Depliant label={plan.length ? `Paiement en ${plan.length} fois` : 'Paiement en plusieurs fois'} ouvert={ouvertPlan} onBasculer={() => setOuvertPlan(!ouvertPlan)}>
          <PlanPaiement plan={plan} onChange={setPlan} />
        </Depliant>
        <Champ label="Notes internes" Icone={StickyNote} lignes={2} maxLength={5000} value={f.notes} onChange={(v) => maj({ notes: v })} />
        <ErreurFormulaire>{erreur}</ErreurFormulaire>
      </div>
      <PiedFormulaire onAnnuler={onCancel} enCours={m.isPending} orange={!depart}
        libelle={depart ? 'Enregistrer' : repeter ? `Ajouter ${Math.max(2, fois)} départs` : 'Ajouter le départ'} />
    </form>
  )
}

const MODELES: { label: string; plan: PartPlan[] }[] = [
  { label: 'Acompte et solde', plan: [{ pourcentage: 30, quand: 'inscription', jours: null }, { pourcentage: 70, quand: 'avant_depart', jours: 30 }] },
  { label: 'En trois fois', plan: [{ pourcentage: 30, quand: 'inscription', jours: null }, { pourcentage: 30, quand: 'avant_depart', jours: 90 }, { pourcentage: 40, quand: 'avant_depart', jours: 30 }] },
]

/**
 * Plan proposé à chaque inscription : une part à l'inscription, les autres un nombre de
 * jours avant le départ. Les parts font 100 % ; l'agent ajuste ensuite client par client.
 */
function PlanPaiement({ plan, onChange }: { plan: PartPlan[]; onChange: (p: PartPlan[]) => void }) {
  const somme = Math.round(plan.reduce((s, p) => s + (Number(p.pourcentage) || 0), 0) * 100) / 100
  const maj = (k: number, champ: Partial<PartPlan>) => onChange(plan.map((p, i) => (i === k ? { ...p, ...champ } : p)))
  const ajouter = () => {
    const pris = plan.filter((p) => p.quand === 'avant_depart').map((p) => p.jours ?? 0)
    const jours = [60, 30, 15, 90, 45, 7].find((j) => !pris.includes(j)) ?? 14
    onChange([...plan, { pourcentage: Math.max(1, Math.round(100 - somme)) || 10, quand: plan.some((p) => p.quand === 'inscription') ? 'avant_depart' : 'inscription', jours }])
  }
  return (
    <div className="space-y-3">
      <p className="text-sm text-gray-600 dark:text-gray-400">
        Chaque nouvelle inscription reçoit ces échéances sur sa facture. Vous pourrez les ajuster client par client. Une date déjà passée devient aujourd'hui.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        {MODELES.map((m) => <Button key={m.label} size="small" variant="outlined" onClick={() => onChange(m.plan.map((p) => ({ ...p })))}>{m.label}</Button>)}
        {plan.length > 0 && <Button size="small" color="error" onClick={() => onChange([])}>En une fois</Button>}
      </div>
      {plan.length > 0 && (
        <ul className="space-y-2">
          {plan.map((p, k) => (
            <li key={k} className="grid grid-cols-[90px_minmax(0,1fr)_auto] items-end gap-2 sm:grid-cols-[100px_minmax(0,1fr)_130px_auto]">
              <Champ label={k === 0 ? 'Part' : <span className="sr-only">Part {k + 1}</span>} inputMode="numeric" chiffres fin="%" maxLength={3}
                value={p.pourcentage ? String(p.pourcentage) : ''} onChange={(v) => maj(k, { pourcentage: Math.min(100, Number(v.replace(/\D/g, '') || 0)) })} />
              <ChampListe label={k === 0 ? 'Quand' : <span className="sr-only">Quand, part {k + 1}</span>} value={p.quand}
                onChange={(v) => maj(k, { quand: v as PartPlan['quand'], jours: v === 'avant_depart' ? (p.jours ?? 30) : null })}
                options={[{ value: 'inscription', label: "À l'inscription" }, { value: 'avant_depart', label: 'Avant le départ' }]} />
              <div className={cx('col-span-2 sm:col-span-1', p.quand !== 'avant_depart' && 'invisible')}>
                <Champ label={k === 0 ? 'Jours avant' : <span className="sr-only">Jours avant le départ, part {k + 1}</span>} inputMode="numeric" chiffres fin="jours" maxLength={3}
                  value={p.jours != null ? String(p.jours) : ''} onChange={(v) => maj(k, { jours: Math.min(400, Number(v.replace(/\D/g, '') || 0)) })} />
              </div>
              <IconButton aria-label={`Retirer la part ${k + 1}`} onClick={() => onChange(plan.filter((_, i) => i !== k))} sx={{ mb: 0.25, gridColumn: { xs: 3, sm: 'auto' }, gridRow: { xs: 1, sm: 'auto' } }}>
                <Trash2 size={18} />
              </IconButton>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        {plan.length < 6 && <Button size="small" startIcon={<Plus size={16} />} onClick={ajouter}>Ajouter une part</Button>}
        {plan.length > 0 && (
          <span role="status" className={cx('text-sm tabular-nums', Math.abs(somme - 100) < 0.01 ? 'text-emerald-700 dark:text-emerald-300' : 'font-semibold text-[var(--ut-orange-texte)] dark:text-[#fdba74]')}>
            {Math.abs(somme - 100) < 0.01 ? 'Total : 100 %' : `Total : ${somme} %, il faut 100 %`}
          </span>
        )}
      </div>
    </div>
  )
}
