// src/features/installer/InstallerPage.tsx
// Page publique /installer : installer Hironda comme une application (téléphone ou ordinateur).
// Ouverte depuis le menu du compte, ou par le lien envoyé à l'équipe sur WhatsApp.
// Page toujours claire, comme les autres pages publiques (pas de mode sombre).
import { useState, type KeyboardEvent } from 'react'
import { Link } from 'react-router-dom'
import Button from '@mui/material/Button'
import { ThemeProvider } from '@mui/material/styles'
import { creerTheme } from '../../ui/mui/ThemeMui'
import { ArrowRight, CheckCircle2, Copy, Download, MessageCircle, Monitor, Smartphone, Tablet, type IconComponent } from '../../ui/icons'
import { useToast } from '../../ui/Toasts'
import { appareil, installer, useInstallation, type Appareil } from '../../lib/installation'
import logo from '../../assets/brand/hironda-mark.png'

// Toujours en clair, même si l'appli est en thème sombre
const themeClair = creerTheme(false)

const APPAREILS: { id: Appareil; nom: string; Icone: IconComponent; etapes: string[]; note?: string }[] = [
  {
    id: 'iphone', nom: 'iPhone', Icone: Smartphone,
    etapes: [
      'Ouvrez cette page dans Safari.',
      'Touchez le bouton Partager, le carré avec une flèche vers le haut, en bas de l\'écran.',
      'Faites défiler, puis touchez « Sur l\'écran d\'accueil ».',
      'Touchez « Ajouter » : l\'icône Hironda apparaît avec vos autres applications.',
    ],
  },
  {
    id: 'android', nom: 'Android', Icone: Tablet,
    etapes: [
      'Ouvrez cette page dans Chrome.',
      'Touchez le menu, les trois points en haut à droite.',
      'Touchez « Installer l\'application » ou « Ajouter à l\'écran d\'accueil ».',
      'Confirmez : l\'icône Hironda apparaît avec vos autres applications.',
    ],
  },
  {
    id: 'ordinateur', nom: 'Ordinateur', Icone: Monitor,
    etapes: [
      'Ouvrez Hironda dans Chrome ou Edge.',
      'Cliquez sur l\'icône d\'installation, à droite de la barre d\'adresse (un écran avec une flèche).',
      'Cliquez sur « Installer » : Hironda s\'ouvre dans sa propre fenêtre et se range avec vos logiciels.',
    ],
    note: 'Sur Mac avec Safari : menu Fichier, puis « Ajouter au Dock ».',
  },
]

const QUESTIONS: [string, string][] = [
  ['Faut-il un compte Google ou Apple ?', 'Non. Vous vous connectez à Hironda comme d\'habitude, avec votre adresse e-mail et votre mot de passe.'],
  ['Mes dossiers sont-ils gardés dans le téléphone ?', 'Non, ils restent sur le serveur d\'Hironda : un téléphone perdu ne fait rien perdre. Pour couper l\'accès d\'un appareil, allez dans Mon profil, rubrique Appareils connectés.'],
  ['Et sans internet ?', 'Hironda a besoin d\'internet. Sans connexion, une page vous le dit et se recharge toute seule quand le réseau revient.'],
  ['Comment la retirer ?', 'Comme une autre application : appui long sur l\'icône, puis Supprimer ou Désinstaller.'],
]

export default function InstallerPage() {
  const toast = useToast()
  const etat = useInstallation()
  const [choisi, setChoisi] = useState<Appareil>(() => appareil())
  const actuel = APPAREILS.find((a) => a.id === choisi) ?? APPAREILS[0]

  const lien = `${window.location.origin}/installer`
  const message = `Installez Hironda sur votre téléphone : ouvrez ce lien et suivez les étapes.\n${lien}`

  const installerMaintenant = async () => {
    if (await installer()) toast.push({ tone: 'success', title: 'Hironda est installée', description: 'Ouvrez-la depuis son icône.' })
  }
  const copier = async () => {
    try {
      await navigator.clipboard.writeText(lien)
      toast.push({ tone: 'success', title: 'Lien copié' })
    } catch {
      toast.push({ tone: 'error', title: 'Le lien n\'a pas pu être copié', description: lien })
    }
  }
  // Flèches gauche et droite entre les onglets (motif des onglets accessibles)
  const clavier = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return
    e.preventDefault()
    const i = APPAREILS.findIndex((a) => a.id === choisi)
    const suivant = APPAREILS[(i + (e.key === 'ArrowRight' ? 1 : APPAREILS.length - 1)) % APPAREILS.length]
    setChoisi(suivant.id)
    document.getElementById(`onglet-${suivant.id}`)?.focus()
  }

  return (
    <ThemeProvider theme={themeClair}>
    <div className="min-h-screen bg-[#F3F6FB] text-[#0F172A]">
      <header className="flex items-center justify-between border-b border-[#052468]/10 bg-white px-5 py-3 sm:px-10">
        <Link to="/" className="flex items-center gap-2">
          <img src={logo} alt="" className="h-8 w-auto" />
          <span className="text-sm font-semibold text-[#052468]">Hironda</span>
        </Link>
        <Button component={Link} to="/dashboard" variant="outlined" endIcon={<ArrowRight size={16} />} sx={{ minHeight: 40 }}>Ouvrir Hironda</Button>
      </header>

      <main className="mx-auto max-w-2xl px-5 py-10 sm:px-6">
        <h1 className="text-2xl font-bold tracking-tight text-[#052468] sm:text-3xl">Installer Hironda</h1>
        <p className="mt-3 text-[15px] leading-relaxed text-gray-700">
          Hironda s'ouvre alors depuis une icône, comme une application, dans sa propre fenêtre.
          Pas besoin du Play Store ni de l'App Store, et elle se met à jour toute seule.
        </p>

        {etat === 'installee' && (
          <p className="mt-6 flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800" role="status">
            <CheckCircle2 size={18} className="mt-0.5 shrink-0" /> Hironda est déjà installée sur cet appareil.
          </p>
        )}
        {etat === 'proposable' && (
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#052468]/10 bg-white px-5 py-4">
            <p className="text-sm font-medium text-gray-800">Votre navigateur peut installer Hironda en un clic.</p>
            <Button variant="contained" color="secondary" onClick={installerMaintenant} startIcon={<Download size={18} />} sx={{ minHeight: 44 }}>Installer maintenant</Button>
          </div>
        )}

        <section className="mt-8 rounded-xl border border-[#052468]/10 bg-white" aria-labelledby="titre-etapes">
          <h2 id="titre-etapes" className="px-5 pt-5 text-lg font-bold text-[#052468]">Les étapes, selon votre appareil</h2>
          <div role="tablist" aria-label="Votre appareil" className="mx-5 mt-4 grid grid-cols-3 gap-1 rounded-xl bg-[#F3F6FB] p-1" onKeyDown={clavier}>
            {APPAREILS.map(({ id, nom, Icone }) => {
              const actif = id === choisi
              return (
                <button key={id} id={`onglet-${id}`} type="button" role="tab" aria-selected={actif} aria-controls="panneau-etapes" tabIndex={actif ? 0 : -1}
                  onClick={() => setChoisi(id)}
                  className={`flex min-h-[52px] flex-col items-center justify-center gap-0.5 rounded-lg px-1 text-[13px] font-semibold sm:min-h-[44px] sm:flex-row sm:gap-1.5 sm:text-sm transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#265EF2] ${actif ? 'bg-white text-[#052468] shadow-[0_1px_3px_rgba(5,36,104,0.15)]' : 'text-gray-600 hover:text-[#052468]'}`}>
                  <Icone size={18} /> {nom}
                </button>
              )
            })}
          </div>
          <div id="panneau-etapes" role="tabpanel" aria-labelledby={`onglet-${choisi}`} className="px-5 pb-5 pt-4">
            <ol className="space-y-3">
              {actuel.etapes.map((texte, i) => (
                <li key={i} className="flex gap-3 text-[15px] leading-relaxed text-gray-800">
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#052468] text-xs font-bold text-white" aria-hidden>{i + 1}</span>
                  <span>{texte}</span>
                </li>
              ))}
            </ol>
            {actuel.note && <p className="mt-4 text-sm text-gray-600">{actuel.note}</p>}
          </div>
        </section>

        <section className="mt-6 rounded-xl border border-[#052468]/10 bg-white p-5" aria-labelledby="titre-equipe">
          <h2 id="titre-equipe" className="text-lg font-bold text-[#052468]">Envoyer ces explications à votre équipe</h2>
          <p className="mt-2 text-sm leading-relaxed text-gray-700">
            Vos agents reçoivent le lien de cette page sur WhatsApp et installent Hironda sur leur téléphone.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button variant="contained" component="a" href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noopener noreferrer"
              startIcon={<MessageCircle size={18} />} sx={{ minHeight: 44 }}>Envoyer sur WhatsApp</Button>
            <Button variant="outlined" onClick={copier} startIcon={<Copy size={18} />} sx={{ minHeight: 44 }}>Copier le lien</Button>
          </div>
        </section>

        <section className="mt-10" aria-labelledby="titre-questions">
          <h2 id="titre-questions" className="text-lg font-bold text-[#052468]">Questions fréquentes</h2>
          <dl className="mt-4 space-y-5">
            {QUESTIONS.map(([q, r]) => (
              <div key={q}>
                <dt className="font-semibold text-gray-900">{q}</dt>
                <dd className="mt-1 text-[15px] leading-relaxed text-gray-700">{r}</dd>
              </div>
            ))}
          </dl>
        </section>
      </main>
    </div>
    </ThemeProvider>
  )
}
