import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { etatDuStock, resumePeriode, ventesSeptJours } from '../db/statistiques'
import { fcfa } from '../outils/format'
import { bilansJournee, debutJournee } from '../db/cloture'
import { bornesJournee, journeeDe } from '../db/journee'
import SignatureBfk from '../marque/SignatureBfk'
import { useAcces } from '../acces/acces'
import { beneficePeriode, evolution } from '../db/benefice'

type Periode = 'jour' | 'semaine' | 'mois' | 'annee'
const NOMS: Record<Periode, string> = { jour: "Aujourd'hui", semaine: '7 derniers jours', mois: 'Ce mois-ci', annee: 'Cette année' }

// Bornes de la période choisie, en journées commerciales (de l'heure de début à la même heure
// le lendemain), comme la clôture de caisse : les deux écrans donnent donc les mêmes chiffres.
function bornes(p: Periode, heure: number) {
  const journee = journeeDe(new Date(), heure)
  const { au } = bornesJournee(journee, heure)
  const [a, m, j] = journee.split('-').map(Number)
  const premier = p === 'jour' ? new Date(a, m - 1, j) : p === 'semaine' ? new Date(a, m - 1, j - 6) : p === 'mois' ? new Date(a, m - 1, 1) : new Date(a, 0, 1)
  const cle = `${premier.getFullYear()}-${String(premier.getMonth() + 1).padStart(2, '0')}-${String(premier.getDate()).padStart(2, '0')}`
  return [bornesJournee(cle, heure).du, au] as const
}

// Périodes de comparaison : la même durée, décalée, jusqu'au même moment (une journée en cours
// se compare à hier à la même heure, pas à toute la journée d'hier).
function comparaisons(p: Periode, du: string): { libelle: string; du: string; au: string }[] {
  const decale = (iso: string, f: (d: Date) => void) => { const d = new Date(iso); f(d); return d.toISOString() }
  const maintenant = new Date().toISOString()
  const jours = (n: number, libelle: string) => ({ libelle, du: decale(du, (d) => d.setDate(d.getDate() - n)), au: decale(maintenant, (d) => d.setDate(d.getDate() - n)) })
  if (p === 'jour') return [jours(1, "par rapport à hier, à la même heure"), jours(7, 'par rapport au même jour la semaine passée')]
  if (p === 'semaine') return [jours(7, "par rapport aux 7 jours d'avant")]
  if (p === 'mois') return [{ libelle: 'par rapport au mois passé, à la même date', du: decale(du, (d) => d.setMonth(d.getMonth() - 1)), au: decale(maintenant, (d) => d.setMonth(d.getMonth() - 1)) }]
  return [{ libelle: "par rapport à l'année passée, à la même date", du: decale(du, (d) => d.setFullYear(d.getFullYear() - 1)), au: decale(maintenant, (d) => d.setFullYear(d.getFullYear() - 1)) }]
}

// « ▲ En hausse de 18 % par rapport à hier » (vert) ou « ▼ En baisse de 5 % … » (rouge).
function Evolution({ actuel, avant, libelle }: { actuel: number; avant: number; libelle: string }) {
  const e = evolution(actuel, avant)
  if (e === null) return <small className="evolution">pas de chiffre pour comparer</small>
  if (e === 0) return <small className="evolution">= Stable {libelle}</small>
  return <small className={`evolution ${e > 0 ? 'hausse' : 'baisse'}`}>{e > 0 ? '▲ En hausse' : '▼ En baisse'} de {Math.abs(e)} % {libelle}</small>
}

export default function TableauDeBord({ onVoirCatalogue }: { onVoirCatalogue: () => void }) {
  const [periode, setPeriode] = useState<Periode>('jour')
  const { voitCouts } = useAcces()
  const resume = useLiveQuery(async () => resumePeriode(...bornes(periode, await debutJournee())), [periode])
  // Bénéfice et comparaisons (le gérant ne voit que les comparaisons du chiffre d'affaires).
  const compare = useLiveQuery(async () => {
    const [du, au] = bornes(periode, await debutJournee())
    const actuel = await beneficePeriode(du, au)
    const avant = await Promise.all(comparaisons(periode, du).map(async (c) => ({ libelle: c.libelle, b: await beneficePeriode(c.du, c.au) })))
    return { actuel, avant }
  }, [periode])
  const jours = useLiveQuery(async () => ventesSeptJours(await debutJournee()), [])
  const stock = useLiveQuery(() => etatDuStock(), [])
  // Ventes de la journée commerciale en cours, serveur par serveur.
  const serveurs = useLiveQuery(async () => bilansJournee(journeeDe(new Date(), await debutJournee())), [])
  if (!resume || !jours || !stock || !serveurs || !compare) return <p>Chargement…</p>

  const max = Math.max(...jours.map((j) => j.montant), 1)
  const tauxMarge = resume.chiffreAffaires ? Math.round((resume.marge / resume.chiffreAffaires) * 100) : 0

  return (
    <section className="tableau">
      <div className="entete-ecran"><h2>Tableau de bord</h2></div>

      <div className="onglets">
        {(Object.keys(NOMS) as Periode[]).map((p) => (
          <button key={p} className={periode === p ? 'choisi' : ''} onClick={() => setPeriode(p)}>{NOMS[p]}</button>
        ))}
      </div>

      <div className="tuiles">
        <div className="tuile"><small>Chiffre d'affaires</small><strong>{fcfa(resume.chiffreAffaires)}</strong></div>
        {voitCouts && <div className={`tuile ${compare.actuel.net < 0 ? 'tuile-alerte' : ''}`}><small>Bénéfice net</small><strong>{fcfa(compare.actuel.net)}</strong><small>après dépenses et pertes</small></div>}
        {voitCouts && <div className="tuile"><small>Marge</small><strong>{fcfa(resume.marge)}</strong><small>{tauxMarge} % des ventes</small></div>}
        <div className="tuile"><small>Tickets</small><strong>{resume.tickets}</strong></div>
        <div className="tuile"><small>Panier moyen</small><strong>{fcfa(resume.panierMoyen)}</strong></div>
      </div>

      <div className="carte">
        <strong>Comparaison</strong>
        {compare.avant.map((c) => (
          <p key={c.libelle} className="ligne-evolution">
            <span>Ventes : <Evolution actuel={compare.actuel.chiffreAffaires} avant={c.b.chiffreAffaires} libelle={c.libelle} /></span>
            {voitCouts && <span>Bénéfice : <Evolution actuel={compare.actuel.net} avant={c.b.net} libelle={c.libelle} /></span>}
          </p>
        ))}
      </div>

      {voitCouts && (
        <div className="carte">
          <strong>Bénéfice net ({NOMS[periode].toLowerCase()})</strong>
          <table className="tableau-simple calcul-benefice">
            <tbody>
              <tr><td>Ventes</td><td>{fcfa(compare.actuel.chiffreAffaires)}</td></tr>
              <tr><td>− Coût des boissons vendues</td><td>{fcfa(compare.actuel.coutVentes)}</td></tr>
              <tr><td>− Pertes (casse, manquants…)</td><td>{fcfa(compare.actuel.pertes)}</td></tr>
              <tr><td>− Dépenses</td><td>{fcfa(compare.actuel.depenses)}</td></tr>
              <tr className="total"><td>= Bénéfice net</td><td className={compare.actuel.net < 0 ? 'alerte' : 'positif'}>{fcfa(compare.actuel.net)}</td></tr>
            </tbody>
          </table>
          <p className="info">Le détail par catégorie de dépense est dans Rapports → Bénéfice.</p>
        </div>
      )}

      <div className="carte">
        <strong>Encaissements par mode de paiement</strong>
        <table className="tableau-simple">
          <tbody>
            {resume.parMode.map((m) => (
              <tr key={m.nom}><td>{m.nom}{m.remboursements > 0 && <small> (dont {fcfa(m.remboursements)} de crédits remboursés)</small>}{m.consignes !== 0 && <small> ({m.consignes > 0 ? 'dont' : 'moins'} {fcfa(Math.abs(m.consignes))} de consignes)</small>}</td><td>{fcfa(m.montant)}</td></tr>
            ))}
          </tbody>
        </table>
        <p className="info">Ventes, crédits remboursés et consignes, comme à la clôture de caisse. « Crédit » = montant vendu à crédit, pas encore encaissé.{resume.remboursements > 0 && <> Crédits remboursés sur la période : <strong>{fcfa(resume.remboursements)}</strong>.</>}</p>
      </div>

      {serveurs.some((b) => b.tickets > 0) && (
        <div className="carte">
          <strong>Serveurs, journée en cours</strong>
          <table className="tableau-simple">
            <tbody>
              {serveurs.filter((b) => b.tickets > 0 || b.especes !== 0).map((b) => (
                <tr key={b.serveurId}><td>{b.nom} ({b.tickets} ticket{b.tickets > 1 ? 's' : ''})</td><td>{fcfa(b.chiffreAffaires)}</td></tr>
              ))}
            </tbody>
          </table>
          <p className="info">Espèces encore à remettre : <strong>{fcfa(serveurs.reduce((x, b) => x + b.attendu, 0))}</strong> (voir Clôture).</p>
        </div>
      )}

      <div className="carte">
        <strong>Ventes des 7 derniers jours</strong>
        <div className="histogramme" role="img" aria-label="Chiffre d'affaires par jour sur 7 jours">
          {jours.map((j) => {
            const nom = j.jour.toLocaleDateString('fr-FR', { weekday: 'short' })
            const titre = `${j.jour.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })} : ${fcfa(j.montant)}`
            return (
              <div className="colonne" key={j.jour.toISOString()} tabIndex={0}>
                <span className="info-bulle">{titre}</span>
                <div className="barre-zone">
                  <div className="barre-valeur" style={{ height: `${Math.max((j.montant / max) * 100, j.montant > 0 ? 2 : 0)}%` }} />
                </div>
                <small>{nom}</small>
              </div>
            )
          })}
        </div>
        <details>
          <summary>Voir les chiffres</summary>
          <table className="tableau-simple">
            <tbody>
              {jours.map((j) => (
                <tr key={j.jour.toISOString()}><td>{j.jour.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'short' })}</td><td>{fcfa(j.montant)}</td></tr>
              ))}
            </tbody>
          </table>
        </details>
      </div>

      <div className="carte">
        <strong>Meilleurs produits ({NOMS[periode].toLowerCase()})</strong>
        {resume.meilleurs.length === 0 ? <p className="info">Aucune vente sur cette période.</p> : (
          <table className="tableau-simple">
            <tbody>
              {resume.meilleurs.map((m) => (
                <tr key={m.designation}><td>{m.designation}</td><td>{m.quantite} vendu(s)</td><td>{fcfa(m.montant)}</td></tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div className="carte">
        <strong>Alertes de stock</strong>
        {stock.alertes.length === 0 ? (
          <p className="info">Aucun produit sous son seuil d'alerte.</p>
        ) : (
          <table className="tableau-simple">
            <tbody>
              {stock.alertes.map((a) => (
                <tr key={a.code}>
                  <td><span className="code">{a.code}</span> {a.designation}</td>
                  <td className="alerte">⚠ {a.stock < 0 ? `stock négatif (${a.stock})` : `reste ${a.stock}`}</td>
                  <td>{a.seuil !== null ? `seuil ${a.seuil}` : ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {stock.sansSeuil > 0 && (
          <p className="info">
            {stock.sansSeuil} produit(s) utilisent le seuil par défaut (un casier, ou 10).{' '}
            <button className="lien-bouton" onClick={onVoirCatalogue}>Régler les seuils dans Produits</button>
          </p>
        )}
        {voitCouts && <p className="info">Valeur du stock (au prix d'achat) : <strong>{fcfa(stock.valeurAchat)}</strong></p>}
      </div>
      <SignatureBfk />
    </section>
  )
}
