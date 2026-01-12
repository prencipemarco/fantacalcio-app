import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabaseClient'

export default function MatchCenter() {
    const [gameweek, setGameweek] = useState(1) // Default to GW 1
    const [matches, setMatches] = useState([])
    const [loading, setLoading] = useState(false)

    useEffect(() => {
        fetchMatches()
    }, [gameweek])

    const fetchMatches = async () => {
        setLoading(true)
        try {
            // 1. Fetch matches for GW
            const { data: matchesData, error } = await supabase
                .from('matches')
                .select(`
          id,
          id_home_team,
          id_away_team,
          home:fantasy_teams!id_home_team(id, nome_team),
          away:fantasy_teams!id_away_team(id, nome_team)
        `)
                .eq('id_gameweek', gameweek)

            if (error) throw error

            // 2. For each match, fetch lineups and player stats to calculate score
            const matchesWithDetails = await Promise.all(matchesData.map(async (m) => {
                const homeDetails = await getTeamPerformance(m.id_home_team, gameweek)
                const awayDetails = await getTeamPerformance(m.id_away_team, gameweek)

                return {
                    ...m,
                    homeDetails,
                    awayDetails,
                    homeGoals: calculateGoals(homeDetails.total),
                    awayGoals: calculateGoals(awayDetails.total)
                }
            }))

            setMatches(matchesWithDetails)

        } catch (error) {
            console.error(error)
        } finally {
            setLoading(false)
        }
    }

    const getTeamPerformance = async (teamId, gw) => {
        // Fetch lineup for this team and gw
        const { data: lineup, error } = await supabase
            .from('lineups')
            .select(`
        id_player,
        stato,
        ordine_panchina,
        player:players(id, nome, ruolo)
      `)
            .eq('id_fantasy_team', teamId)
            .eq('id_gameweek', gw)
            .eq('stato', 'Titolare') // Only starters for now; substitutions logic is complex

        if (error || !lineup) return { total: 0, players: [] }

        // Fetch stats (votes) for these players
        // Note: This naive approach doesn't handle substitutions yet. 
        // To handle subs: need to fetch bench too, check if starter has no vote, then swap.
        // For MVP, we stick to starters.

        let total = 0
        const playerPerfs = []

        for (const item of lineup) {
            const { data: stats } = await supabase
                .from('player_stats')
                .select('voto, gf, gs, amm, esp, assist')
                .eq('id_player', item.id_player)
                .eq('id_gameweek', gw)
                .single()

            let fantasyPoints = 0
            if (stats && stats.voto) {
                fantasyPoints = stats.voto
                    + (stats.gf * 3)
                    - (stats.gs * 1)
                    + (stats.assist * 1)
                    - (stats.amm * 0.5)
                    - (stats.esp * 1)
                total += fantasyPoints
            }

            playerPerfs.push({
                name: item.player.nome,
                role: item.player.ruolo,
                vote: stats?.voto || '-',
                fpts: fantasyPoints || 0
            })
        }

        // Add +3 Home bonus? Not specified in rules but common. Assuming NO for now.
        return { total, players: playerPerfs }
    }

    const calculateGoals = (points) => {
        if (points < 66) return 0
        if (points >= 66 && points <= 71.5) return 1
        // 72 -> 2 goals. +6 pts -> +1 goal
        // Formula: 2 + floor((points - 72) / 6)
        return 2 + Math.floor((points - 72) / 6)
    }

    return (
        <div className="p-4 max-w-6xl mx-auto">
            <div className="flex justify-between items-center mb-6">
                <h2 className="text-2xl font-bold">Match Center</h2>
                <div className="flex items-center gap-2 block bg-white border p-2 rounded">
                    <span>GW:</span>
                    <select
                        value={gameweek}
                        onChange={(e) => setGameweek(Number(e.target.value))}
                        className="font-bold outline-none bg-transparent"
                    >
                        {[...Array(38).keys()].map(i => (
                            <option key={i + 1} value={i + 1}>{i + 1}</option>
                        ))}
                    </select>
                </div>
            </div>

            {loading ? (
                <div className="text-center">Loading matches...</div>
            ) : (
                <div className="grid gap-6">
                    {matches.map(match => (
                        <div key={match.id} className="bg-white shadow rounded-lg p-6 border border-gray-100">
                            {/* Header Score */}
                            <div className="flex justify-between items-center mb-6">
                                <div className="text-xl font-bold w-1/3 text-right">{match.home.nome_team}</div>
                                <div className="w-1/3 text-center flex flex-col items-center">
                                    <div className="text-3xl font-black bg-gray-900 text-white px-4 py-1 rounded-lg">
                                        {match.homeGoals} - {match.awayGoals}
                                    </div>
                                    <div className="text-xs text-gray-500 mt-1">
                                        {match.homeDetails.total.toFixed(1)} - {match.awayDetails.total.toFixed(1)} pts
                                    </div>
                                </div>
                                <div className="text-xl font-bold w-1/3 text-left">{match.away.nome_team}</div>
                            </div>

                            {/* Detailed Lineups */}
                            <div className="grid grid-cols-2 gap-8 text-sm">
                                {/* Home Team */}
                                <div>
                                    <table className="w-full">
                                        <thead>
                                            <tr className="text-xs text-gray-400 border-b">
                                                <th className="text-left font-normal pb-1">Player</th>
                                                <th className="text-right font-normal pb-1">Vote</th>
                                                <th className="text-right font-normal pb-1">Pts</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {match.homeDetails.players.map((p, i) => (
                                                <tr key={i} className="border-b border-gray-50 last:border-0">
                                                    <td className="py-2">
                                                        <span className={`inline-block w-5 text-[10px] font-bold ${p.role === 'P' ? 'text-yellow-600' : p.role === 'D' ? 'text-green-600' : p.role === 'C' ? 'text-blue-600' : 'text-red-600'}`}>
                                                            {p.role}
                                                        </span>
                                                        {p.name}
                                                    </td>
                                                    <td className="text-right py-2 text-gray-600">{p.vote}</td>
                                                    <td className="text-right py-2 font-bold">{p.fpts ? p.fpts.toFixed(1) : '-'}</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>

                                {/* Away Team */}
                                <div>
                                    <table className="w-full">
                                        <thead>
                                            <tr className="text-xs text-gray-400 border-b">
                                                <th className="text-left font-normal pb-1">Player</th>
                                                <th className="text-right font-normal pb-1">Vote</th>
                                                <th className="text-right font-normal pb-1">Pts</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {match.awayDetails.players.map((p, i) => (
                                                <tr key={i} className="border-b border-gray-50 last:border-0">
                                                    <td className="py-2">
                                                        <span className={`inline-block w-5 text-[10px] font-bold ${p.role === 'P' ? 'text-yellow-600' : p.role === 'D' ? 'text-green-600' : p.role === 'C' ? 'text-blue-600' : 'text-red-600'}`}>
                                                            {p.role}
                                                        </span>
                                                        {p.name}
                                                    </td>
                                                    <td className="text-right py-2 text-gray-600">{p.vote}</td>
                                                    <td className="text-right py-2 font-bold">{p.fpts ? p.fpts.toFixed(1) : '-'}</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    )
}
