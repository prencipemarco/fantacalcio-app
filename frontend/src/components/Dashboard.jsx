import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabaseClient'

export default function Dashboard() {
    const [standings, setStandings] = useState([])
    const [loading, setLoading] = useState(true)

    useEffect(() => {
        fetchStandings()
    }, [])

    const fetchStandings = async () => {
        try {
            setLoading(true)
            // Fetch all finished matches
            // We assume a match is finished if gol_casa/gol_trasferta are set (not null)? 
            // Or we can just fetch all and filter client side.
            const { data: matches, error } = await supabase
                .from('matches')
                .select(`
          gol_casa, 
          gol_trasferta,
          home:fantasy_teams!id_home_team(id, nome_team),
          away:fantasy_teams!id_away_team(id, nome_team)
        `)

            if (error) throw error

            // Calculate standings
            const stats = {} // { teamId: { name, p, w, d, l, gf, ga } }

            matches.forEach(m => {
                if (m.gol_casa === null || m.gol_trasferta === null) return

                const homeId = m.home.id
                const awayId = m.away.id
                const homeName = m.home.nome_team
                const awayName = m.away.nome_team

                if (!stats[homeId]) stats[homeId] = { id: homeId, name: homeName, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0 }
                if (!stats[awayId]) stats[awayId] = { id: awayId, name: awayName, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0 }

                stats[homeId].gf += m.gol_casa
                stats[homeId].ga += m.gol_trasferta
                stats[awayId].gf += m.gol_trasferta
                stats[awayId].ga += m.gol_casa

                if (m.gol_casa > m.gol_trasferta) {
                    stats[homeId].p += 3
                    stats[homeId].w += 1
                    stats[awayId].l += 1
                } else if (m.gol_casa < m.gol_trasferta) {
                    stats[awayId].p += 3
                    stats[awayId].w += 1
                    stats[homeId].l += 1
                } else {
                    stats[homeId].p += 1
                    stats[homeId].d += 1
                    stats[awayId].p += 1
                    stats[awayId].d += 1
                }
            })

            const sorted = Object.values(stats).sort((a, b) => {
                if (b.p !== a.p) return b.p - a.p
                return (b.gf - b.ga) - (a.gf - a.ga) // Goal diff
            })

            setStandings(sorted)
        } catch (error) {
            console.error('Error fetching standings:', error)
        } finally {
            setLoading(false)
        }
    }

    if (loading) return <div className="p-4 text-center">Loading Standings...</div>

    return (
        <div className="p-4 max-w-4xl mx-auto">
            <h2 className="text-2xl font-bold mb-4 text-gray-800">League Standings</h2>
            <div className="bg-white shadow-md rounded-lg overflow-hidden">
                <table className="min-w-full leading-normal">
                    <thead>
                        <tr>
                            <th className="px-5 py-3 border-b-2 border-gray-200 bg-gray-100 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">Rank</th>
                            <th className="px-5 py-3 border-b-2 border-gray-200 bg-gray-100 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">Team</th>
                            <th className="px-5 py-3 border-b-2 border-gray-200 bg-gray-100 text-center text-xs font-semibold text-gray-600 uppercase tracking-wider">Pts</th>
                            <th className="px-5 py-3 border-b-2 border-gray-200 bg-gray-100 text-center text-xs font-semibold text-gray-600 uppercase tracking-wider">W</th>
                            <th className="px-5 py-3 border-b-2 border-gray-200 bg-gray-100 text-center text-xs font-semibold text-gray-600 uppercase tracking-wider">D</th>
                            <th className="px-5 py-3 border-b-2 border-gray-200 bg-gray-100 text-center text-xs font-semibold text-gray-600 uppercase tracking-wider">L</th>
                            <th className="px-5 py-3 border-b-2 border-gray-200 bg-gray-100 text-center text-xs font-semibold text-gray-600 uppercase tracking-wider">GF</th>
                            <th className="px-5 py-3 border-b-2 border-gray-200 bg-gray-100 text-center text-xs font-semibold text-gray-600 uppercase tracking-wider">GA</th>
                        </tr>
                    </thead>
                    <tbody>
                        {standings.map((team, index) => (
                            <tr key={team.id}>
                                <td className="px-5 py-5 border-b border-gray-200 bg-white text-sm font-bold">{index + 1}</td>
                                <td className="px-5 py-5 border-b border-gray-200 bg-white text-sm font-medium">{team.name}</td>
                                <td className="px-5 py-5 border-b border-gray-200 bg-white text-sm text-center font-bold text-blue-600">{team.p}</td>
                                <td className="px-5 py-5 border-b border-gray-200 bg-white text-sm text-center">{team.w}</td>
                                <td className="px-5 py-5 border-b border-gray-200 bg-white text-sm text-center">{team.d}</td>
                                <td className="px-5 py-5 border-b border-gray-200 bg-white text-sm text-center">{team.l}</td>
                                <td className="px-5 py-5 border-b border-gray-200 bg-white text-sm text-center">{team.gf}</td>
                                <td className="px-5 py-5 border-b border-gray-200 bg-white text-sm text-center">{team.ga}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
                {standings.length === 0 && <div className="p-4 text-center text-gray-500">No matches played yet.</div>}
            </div>
        </div>
    )
}
