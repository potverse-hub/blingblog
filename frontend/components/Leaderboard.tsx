'use client'

import { useState, useEffect } from 'react'
import axios from 'axios'
import Link from 'next/link'
import { Trophy, Star, ExternalLink, TrendingUp, Loader2 } from 'lucide-react'
import { getRatingColor } from './RatingStars'
const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001'

interface LeaderboardItem {
  theme_id: number
  averageRating: string
  totalRatings: number
}

interface ThemeDetails {
  id: number
  type: string
  sequence: number
  anime?: {
    name: string
    slug: string
    image?: string
  }
  song?: {
    title: string
    id?: number
    resources?: Array<{
      id: number
      link: string
      site: string
    }>
  }
}

interface LeaderboardProps {
  // No props needed
}

export default function Leaderboard() {
  const [leaderboard, setLeaderboard] = useState<LeaderboardItem[]>([])
  const [themeDetails, setThemeDetails] = useState<Record<number, ThemeDetails>>({})
  const [loading, setLoading] = useState(true)


  useEffect(() => {
    fetchLeaderboard()
  }, [])

  const fetchLeaderboard = async () => {
    try {
      setLoading(true)
      // Fetch from server-side cache (system-wide, updates every 3 hours)
      // Force refresh to get images
      const response = await axios.get(`${API_URL}/api/leaderboard/full`, {
        params: { limit: 10, refresh: 'true' },
      })

      const { leaderboard: items, cached, cacheAge, cacheTimestamp } = response.data || {}
      
      if (!Array.isArray(items)) {
        setLeaderboard([])
        setLoading(false)
        return
      }

      // Transform the response to match our component's expected format
      const leaderboardItems: LeaderboardItem[] = []
      const detailsMap: Record<number, ThemeDetails> = {}

      items.forEach((item: any) => {
        leaderboardItems.push({
          theme_id: item.theme_id,
          averageRating: item.averageRating,
          totalRatings: item.totalRatings
        })

        if (item.theme) {
          detailsMap[item.theme_id] = {
            id: item.theme.id,
            type: item.theme.type || 'OP',
            sequence: item.theme.sequence || 1,
            anime: item.theme.anime || { name: 'Unknown Anime', slug: '' },
            song: item.theme.song ? {
              id: item.theme.song.id,
              title: item.theme.song.title || '',
              artists: item.theme.song.artists || [],
              resources: item.theme.song.resources || []
            } : undefined
          }
        }
      })

      setLeaderboard(leaderboardItems)
      setThemeDetails(detailsMap)
      
      // Pass cache info to parent component
      if (cached) {
        console.log(`Loaded leaderboard from server cache (age: ${cacheAge} hours)`)
      } else {
        console.log('Loaded fresh leaderboard data from server')
      }

      setLoading(false)
    } catch (error: any) {
      console.error('Error fetching leaderboard:', error)
      setLeaderboard([])
      setLoading(false)
    }
  }

  if (loading) {
    return (
      <div className="text-center py-16">
        <Loader2 className="w-10 h-10 text-primary animate-spin mx-auto" />
        <p className="mt-6 text-text-secondary text-lg">Loading leaderboard...</p>
      </div>
    )
  }

  if (leaderboard.length === 0) {
    return (
      <div className="card p-16 text-center">
        <div className="inline-block p-4 rounded-full bg-primary/20 mb-6">
          <Trophy className="w-12 h-12 text-primary-dark" />
        </div>
        <p className="text-lg font-semibold text-text-primary mb-2">No ratings yet.</p>
        <p className="text-text-secondary">Be the first to rate!</p>
      </div>
    )
  }

  const getRankIcon = (index: number) => {
    if (index === 0) return '🥇'
    if (index === 1) return '🥈'
    if (index === 2) return '🥉'
    return null
  }

  const getRankColor = (index: number) => {
    if (index === 0) return 'bg-warning/20 text-warning border-warning/30'
    if (index === 1) return 'bg-text-muted/20 text-text-muted border-text-muted/30'
    if (index === 2) return 'bg-accent/20 text-accent border-accent/30'
    return 'bg-bg-tertiary text-text-secondary border-border'
  }

  return (
    <div className="space-y-4">
      {leaderboard.map((item, index) => {
        const theme = themeDetails[item.theme_id]
        const isOP = theme?.type === 'OP'
        const rankIcon = getRankIcon(index)
        
        const isTopRated = index === 0
        
        return (
          <Link
            key={item.theme_id}
            href={`/theme/${item.theme_id}`}
            className={`block card hover:border-primary transition-colors group relative overflow-hidden ${
              isTopRated ? 'animate-golden-shine' : ''
            }`}
          >
            {/* Background image with fade effect */}
            {theme?.anime?.image && (
              <>
                <div 
                  className="absolute inset-0 opacity-45 transition-opacity duration-300 group-hover:opacity-75"
                  style={{
                    backgroundImage: `url(${theme.anime.image})`,
                    backgroundSize: 'cover',
                    backgroundPosition: 'center center',
                    backgroundRepeat: 'no-repeat',
                    maskImage: 'linear-gradient(to right, rgba(0,0,0,0.4) 0%, rgba(0,0,0,0.2) 30%, rgba(0,0,0,0) 100%)',
                    WebkitMaskImage: 'linear-gradient(to right, rgba(0,0,0,0.4) 0%, rgba(0,0,0,0.2) 30%, rgba(0,0,0,0) 100%)',
                  }}
                />
                {/* Additional fade overlay */}
                <div className="absolute inset-0 bg-bg-primary/10 pointer-events-none" />
              </>
            )}
            
            <div className="flex items-center justify-between gap-4 relative z-10">
              <div className="flex items-center gap-4 flex-1 min-w-0">
                <div className={`flex-shrink-0 w-14 h-14 rounded-xl flex items-center justify-center font-bold text-xl border-2 shadow-md ${getRankColor(index)}`}>
                  {rankIcon || `#${index + 1}`}
                </div>
                
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1 flex-wrap">
                    <span className={`badge ${isOP ? 'badge-op' : 'badge-ed'}`}>
                      {theme?.type || 'OP'} {theme?.sequence || ''}
                    </span>
                    <h3 className="font-semibold text-text-primary truncate group-hover:text-primary transition-colors">
                      {theme?.anime?.name || 'Unknown Anime'}
                    </h3>
                  </div>
                  
                  {theme?.song?.title && (
                    <p className="text-sm text-text-muted truncate">
                      {theme.song.title}
                      {theme.song.artists && theme.song.artists.length > 0 && (
                        <span className="text-text-muted/80"> • {theme.song.artists.join(', ')}</span>
                      )}
                    </p>
                  )}
                  
                  {theme?.song?.resources && theme.song.resources.length > 0 && (
                    <div className="flex items-center gap-2 mt-2 flex-wrap">
                      {theme.song.resources.slice(0, 3).map((resource) => (
                        <a
                          key={resource.id}
                          href={resource.link}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="text-xs px-2 py-1 rounded bg-bg-tertiary text-text-muted hover:text-primary hover:bg-primary/10 transition-colors flex items-center gap-1"
                        >
                          {resource.site}
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              </div>
              
              <div className="flex-shrink-0 text-right">
                <div className="flex items-center gap-2 justify-end mb-1">
                  <Star className="w-6 h-6 fill-current" style={{ color: getRatingColor(parseFloat(item.averageRating)) }} />
                  <span 
                    className="text-3xl font-bold transition-colors duration-200"
                    style={{ color: getRatingColor(parseFloat(item.averageRating)) }}
                  >
                    {parseFloat(item.averageRating).toFixed(1)}
                  </span>
                </div>
                <div className="flex items-center gap-1 justify-end">
                  <TrendingUp className="w-3 h-3 text-success" />
                  <p className="text-xs text-text-muted">
                    {item.totalRatings} {item.totalRatings === 1 ? 'rating' : 'ratings'}
                  </p>
                </div>
              </div>
            </div>
          </Link>
        )
      })}
    </div>
  )
}
