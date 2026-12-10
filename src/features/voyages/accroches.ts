// src/features/voyages/accroches.ts
// Phrases d'accroche proposées pour une annonce. Elles ne disent que ce qui est vrai :
// l'urgence n'apparaît que si les places ou la date la justifient, et rien n'est promis.
import { delai, pluriel, type Depart, type Voyage } from './voyageShared'

const PAR_CATEGORIE: Record<string, string[]> = {
  excursion: ['Envie de changer d\'air ? {nom}, et le quotidien attendra !', 'Sortez du quotidien, en famille ou entre amis : {nom} !', 'On s\'occupe de tout, il ne reste qu\'à profiter : {nom}.'],
  circuit: ['Chaque étape, une découverte : {nom}.', 'Prenez la route avec nous : {nom} !', 'De belles rencontres en chemin : {nom}.'],
  sejour: ['Posez vos valises et savourez chaque instant : {nom}.', 'Une parenthèse rien que pour vous : {nom}.', 'Vous avez bien mérité une pause : {nom} !'],
  oumrah: ['Et si vous répondiez à l\'appel ? {nom}.', 'Un voyage du cœur, à préparer dès maintenant : {nom}.', 'Préparez votre Oumrah l\'esprit tranquille : {nom}.'],
  hajj: ['Le voyage d\'une vie se prépare dès maintenant : {nom}.', 'Votre Hajj mérite une préparation sereine : {nom}.', 'Répondez à l\'appel, nous préparons le voyage avec vous : {nom}.'],
  evenement: ['Soyez des nôtres : {nom} !', 'Un moment à vivre ensemble : {nom} !', 'Venez partager ce moment avec nous : {nom}.'],
}
const COMMUNES = ['Vos prochains beaux souvenirs commencent ici : {nom}.', 'Faites vos valises, on s\'occupe du reste : {nom} !', 'Une envie d\'évasion ? Rejoignez-nous : {nom}.']

const cle = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim()

/** Accroches possibles, la meilleure d'abord : celle de l'agence, puis les faits, puis la catégorie. */
export function accroches(v: Voyage, depart: Depart | null): { phrases: string[]; ponctuelles: string[] } {
  const c = cle(v.categorie)
  const religieux = c === 'oumrah' || c === 'omra' || c === 'hajj'
  const faits: string[] = []
  const d = depart
  if (d && d.statut === 'ouvert' && !d.passe) {
    if (d.restantes !== null && d.restantes > 0 && d.restantes <= 5) faits.push(`Plus que ${pluriel(d.restantes, 'place')} : {nom} !`)
    const jours = Math.round((new Date(d.date_depart + 'T00:00:00').getTime() - new Date().setHours(0, 0, 0, 0)) / 86_400_000)
    if (jours >= 0 && jours <= 14 && d.restantes !== 0) faits.push(`Départ ${delai(d.date_depart)}, il est encore temps : {nom} !`)
  }
  const lieu = v.destination?.trim() && !religieux ? [`Cap sur ${v.destination.trim()}, il ne manque que vous !`] : []
  const liste = [...(v.accroche?.trim() ? [v.accroche.trim()] : []), ...faits, ...(PAR_CATEGORIE[c === 'omra' ? 'oumrah' : c] ?? []), ...lieu, ...(religieux ? [] : COMMUNES)]
  const remplir = (x: string) => x.replace('{nom}', v.nom)
  // Les ponctuelles (places, date) ne valent que maintenant : on ne les garde pas pour le voyage
  return { phrases: [...new Set(liste.map(remplir))], ponctuelles: faits.map(remplir) }
}
