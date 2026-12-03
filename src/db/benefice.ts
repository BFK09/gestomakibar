import { db } from './base'
import { depensesEntre } from './depenses'

// Bénéfice net d'une période = ventes − coût des boissons vendues − pertes − dépenses.
// Les pertes : casse, vol… et les bouteilles manquantes trouvées à l'inventaire ou au point du jour,
// comptées au coût moyen d'achat actuel. Les bouteilles « en trop » à l'inventaire ne sont pas comptées en gain.
export interface Benefice {
  chiffreAffaires: number
  coutVentes: number
  margeBrute: number
  pertes: number
  depenses: number
  net: number
  depensesParCategorie: { categorie: string; montant: number }[]
}

export async function beneficePeriode(du: string, au: string): Promise<Benefice> {
  const [ventes, mouvements, depenses, articles] = await Promise.all([
    db.ventes.where('date').between(du, au, true, false).toArray(),
    db.mouvementsStock.where('date').between(du, au, true, false).filter((m) => m.type === 'perte' || (m.type === 'inventaire' && m.quantite < 0)).toArray(),
    depensesEntre(du, au),
    db.articles.toArray(),
  ])
  const lignes = await db.lignesVente.where('venteId').anyOf(ventes.map((v) => v.id)).toArray()
  const cout = new Map(articles.map((a) => [a.id, a.coutMoyen ?? 0]))
  const chiffreAffaires = ventes.reduce((s, v) => s + v.total, 0)
  const coutVentes = lignes.reduce((s, l) => s + l.quantite * l.coutUnitaire, 0)
  const pertes = Math.round(mouvements.reduce((s, m) => s + -m.quantite * (cout.get(m.articleId) ?? 0), 0))
  const totalDepenses = depenses.reduce((s, d) => s + d.montant, 0)
  const parCat = new Map<string, number>()
  for (const d of depenses) parCat.set(d.categorie, (parCat.get(d.categorie) ?? 0) + d.montant)
  const margeBrute = chiffreAffaires - coutVentes
  return {
    chiffreAffaires, coutVentes, margeBrute, pertes, depenses: totalDepenses,
    net: margeBrute - pertes - totalDepenses,
    depensesParCategorie: [...parCat].map(([categorie, montant]) => ({ categorie, montant })).sort((a, b) => b.montant - a.montant),
  }
}

// Évolution en % entre deux montants (null si on ne peut pas comparer).
export function evolution(actuel: number, avant: number): number | null {
  if (avant === 0) return null
  return Math.round(((actuel - avant) / Math.abs(avant)) * 100)
}
