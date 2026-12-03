import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { beneficePeriode, type Benefice } from '../db/benefice'
import { fcfa } from '../outils/format'
import { BoutonPdf } from './Rapports'
import { bornesPeriode, jourLocal, libellePeriode, NOMS_PERIODES, type Periode } from './periodes'

// Rapport du bénéfice net (patron seulement) : ventes − coût des boissons − pertes − dépenses,
// avec le détail des dépenses et, sur l'année, le bénéfice mois par mois.
export default function RapportBenefice({ nomBoutique }: { nomBoutique: string }) {
  const [periode, setPeriode] = useState<Periode>('mois')
  const [du, setDu] = useState(jourLocal())
  const [au, setAu] = useState(jourLocal())
  const [debut, fin] = bornesPeriode(periode, du, au)

  const d = useLiveQuery(async () => {
    const total = await beneficePeriode(debut, fin)
    const mois: { nom: string; b: Benefice }[] = []
    if (periode === 'annee') {
      const an = new Date(debut).getFullYear()
      for (let m = 0; m <= new Date().getMonth(); m++) {
        mois.push({
          nom: new Date(an, m, 1).toLocaleDateString('fr-FR', { month: 'long' }),
          b: await beneficePeriode(new Date(an, m, 1).toISOString(), new Date(an, m + 1, 1).toISOString()),
        })
      }
    }
    return { total, mois }
  }, [debut, fin, periode])
  if (!d) return <p>Chargement…</p>
  const t = d.total

  async function exporterExcel() {
    const { fichierExcel, telechargerFichier } = await import('../outils/excel')
    const entete = [[nomBoutique], [`Bénéfice net, ${libellePeriode(periode, du, au)}`], []]
    const feuilles = [{
      nom: 'Bénéfice',
      largeurs: [36, 18],
      lignes: [
        ...entete,
        ['Ventes', t.chiffreAffaires], ['Coût des boissons vendues', -t.coutVentes], ['Pertes (casse, manquants…)', -t.pertes],
        ['Dépenses', -t.depenses], ['Bénéfice net', t.net], [],
        ['Dépenses par catégorie', ''], ...t.depensesParCategorie.map((x) => [x.categorie, x.montant]),
      ],
    }]
    if (d!.mois.length) feuilles.push({
      nom: 'Mois par mois',
      largeurs: [16, 16, 16, 16, 16, 16],
      lignes: [...entete, ['Mois', 'Ventes', 'Coût', 'Pertes', 'Dépenses', 'Bénéfice net'], ...d!.mois.map((m) => [m.nom, m.b.chiffreAffaires, m.b.coutVentes, m.b.pertes, m.b.depenses, m.b.net])],
    })
    telechargerFichier(fichierExcel(feuilles, 3), `benefice-${debut.slice(0, 10)}.xlsx`)
  }

  return (
    <div className="rapport">
      <div className="filtres-rapport sans-impression">
        <div className="onglets">
          {(Object.keys(NOMS_PERIODES) as Periode[]).map((p) => (
            <button key={p} className={periode === p ? 'choisi' : ''} onClick={() => setPeriode(p)}>{NOMS_PERIODES[p]}</button>
          ))}
        </div>
        {periode === 'perso' && (
          <div className="deux">
            <label>Du<input type="date" value={du} max={au} onChange={(e) => setDu(e.target.value)} /></label>
            <label>Au<input type="date" value={au} min={du} onChange={(e) => setAu(e.target.value)} /></label>
          </div>
        )}
      </div>

      <div className="entete-document">
        <div>
          <strong>{nomBoutique}</strong>
          <h3>Bénéfice net</h3>
          <p>Période : {libellePeriode(periode, du, au)}</p>
        </div>
        <p className="edite-le">Édité le {new Date().toLocaleString('fr-FR')}</p>
      </div>

      <table className="table-rapport calcul-benefice">
        <tbody>
          <tr><td>Ventes</td><td className="nombre">{fcfa(t.chiffreAffaires)}</td></tr>
          <tr><td>− Coût des boissons vendues</td><td className="nombre">{fcfa(t.coutVentes)}</td></tr>
          <tr><td>= Marge sur les boissons</td><td className="nombre">{fcfa(t.margeBrute)}</td></tr>
          <tr><td>− Pertes (casse, manquants…)</td><td className="nombre">{fcfa(t.pertes)}</td></tr>
          <tr><td>− Dépenses</td><td className="nombre">{fcfa(t.depenses)}</td></tr>
          <tr className="total"><td>= Bénéfice net</td><td className={`nombre ${t.net < 0 ? 'alerte' : 'positif'}`}>{fcfa(t.net)}</td></tr>
        </tbody>
      </table>

      <h4>Dépenses par catégorie</h4>
      {t.depensesParCategorie.length === 0 ? <p className="info">Aucune dépense sur cette période.</p> : (
        <table className="table-rapport">
          <tbody>
            {t.depensesParCategorie.map((x) => <tr key={x.categorie}><td>{x.categorie}</td><td className="nombre">{fcfa(x.montant)}</td></tr>)}
          </tbody>
          <tfoot><tr><td>Total</td><td className="nombre">{fcfa(t.depenses)}</td></tr></tfoot>
        </table>
      )}

      {d.mois.length > 0 && (
        <>
          <h4>Mois par mois</h4>
          <div className="table-defilante">
            <table className="table-rapport">
              <thead><tr><th>Mois</th><th className="nombre">Ventes</th><th className="nombre">Dépenses</th><th className="nombre">Bénéfice net</th></tr></thead>
              <tbody>
                {d.mois.map((m) => (
                  <tr key={m.nom}><td>{m.nom}</td><td className="nombre">{fcfa(m.b.chiffreAffaires)}</td><td className="nombre">{fcfa(m.b.depenses)}</td><td className={`nombre ${m.b.net < 0 ? 'alerte' : ''}`}>{fcfa(m.b.net)}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      <p className="info">Les pertes sont comptées au coût d'achat moyen. Les achats de boissons ne sont pas des dépenses : leur coût est compté quand la boisson est vendue.</p>
      <div className="boutons gauche">
        <BoutonPdf />
        <button className="sans-impression" onClick={exporterExcel}>Télécharger en Excel</button>
      </div>
    </div>
  )
}
