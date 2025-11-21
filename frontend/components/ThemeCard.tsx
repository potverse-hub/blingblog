'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { Star, Play, Music, ExternalLink } from 'lucide-react'
import axios from 'axios'
import { useAuth } from '@/contexts/AuthContext'

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001'

interface AnimeTheme {
  id: number
  type: string
  sequence: number
  slug: string
  anime?: {
    name: string
    slug: string
    year: number
    season: string
    synopsis?: string
    image?: string
  }
  song?: {
    title: string
    id?: number
    artists?: string[]
    resources?: Array<{
      id: number
      link: string
      site: string
    }>
  }
}

interface ThemeCardProps {
  themes: AnimeTheme[]
}

export default function ThemeCard({ themes }: ThemeCardProps) {
  const router = useRouter()
  const { isAuthenticated } = useAuth()
  const [selectedThemeIndex, setSelectedThemeIndex] = useState(0)
  const [averageRating, setAverageRating] = useState<number | null>(null)
  const [totalRatings, setTotalRatings] = useState(0)
  const [songResources, setSongResources] = useState<Array<{ id: number; link: string; site: string }>>([])
  const [songArtists, setSongArtists] = useState<string[]>([])
  
  // Prefer OP themes, otherwise use the first theme
  const opTheme = themes.find(t => t.type === 'OP')
  const initialIndex = opTheme ? themes.findIndex(t => t.id === opTheme.id) : 0
  const [currentIndex, setCurrentIndex] = useState(initialIndex)
  const theme = themes[currentIndex] || themes[0]
  const opThemes = themes.filter(t => t.type === 'OP')
  const edThemes = themes.filter(t => t.type === 'ED')

  useEffect(() => {
    if (theme) {
      fetchRatings()
      // Use resources from theme if available, otherwise fetch them
      if (theme.song?.resources && theme.song.resources.length > 0) {
        setSongResources(theme.song.resources)
      } else if (theme.song?.id) {
        fetchSongResources()
      } else {
        setSongResources([])
      }
      // Use artists from theme if available, otherwise fetch them
      if (theme.song?.artists && theme.song.artists.length > 0) {
        setSongArtists(theme.song.artists)
      } else if (theme.song?.id) {
        // Artists will be fetched in fetchSongResources
      } else {
        setSongArtists([])
      }
    }
  }, [theme?.id, theme?.song?.id, theme?.song?.artists, theme?.song?.resources])

  const fetchRatings = async () => {
    try {
      const avgResponse = await axios.get(`${API_URL}/api/ratings/theme/${theme.id}`)
      const avgRating = avgResponse.data.averageRating
      // Ensure averageRating is a number
      const numRating = typeof avgRating === 'number' ? avgRating : parseFloat(avgRating) || 0
      setAverageRating(isNaN(numRating) ? null : numRating)
      setTotalRatings(avgResponse.data.totalRatings || 0)
    } catch (error) {
      // Silently handle connection errors
      if (axios.isAxiosError(error) && (error.code === 'ERR_NETWORK' || error.code === 'ERR_CONNECTION_REFUSED')) {
        return
      }
      console.error('Error fetching ratings:', error)
      setAverageRating(null)
    }
  }

  const fetchSongResources = async () => {
    if (!theme.song?.id) return
    
    try {
      const API_BASE = 'https://api.animethemes.moe'
      const songResponse = await axios.get(`${API_BASE}/song/${theme.song.id}`, {
        params: { include: 'resources,artists' },
      })
      
      const songData = songResponse.data.song || songResponse.data.data
      const songIncluded = songResponse.data.included || []
      
      // Check if resources are directly on song object
      const songResourcesDirect = songData?.resources || songData?.songresources || songData?.song_resources || []
      
      // Check for both 'resource' and 'songresource' types
      const resources = songIncluded.filter((item: any) => 
        item.type === 'resource' || 
        item.type === 'songresource' ||
        item.type === 'song_resource'
      )
      
      // Also check if there's a resources array directly in the response
      const topLevelResources = songResponse.data.resources || []
      
      // Also check if resources are nested in relationships
      const songRelationships = songData?.relationships || songData
      const resourceRelationships = songRelationships?.resources?.data || songRelationships?.songresources?.data
      
      const resourceList: Array<{ id: number; link: string; site: string }> = []
      
      // Process resources from included array
      resources.forEach((resource: any) => {
        const resData = resource.attributes || resource
        if (resData.link && resData.site) {
          resourceList.push({
            id: resource.id,
            link: resData.link,
            site: resData.site,
          })
        }
      })
      
      // Also check direct resources on song object
      if (Array.isArray(songResourcesDirect) && songResourcesDirect.length > 0) {
        songResourcesDirect.forEach((resource: any) => {
          const resData = resource.attributes || resource
          if (resData.link && resData.site) {
            resourceList.push({
              id: resource.id || resData.id,
              link: resData.link,
              site: resData.site,
            })
          }
        })
      }
      
      // Check top-level resources array
      if (Array.isArray(topLevelResources) && topLevelResources.length > 0) {
        topLevelResources.forEach((resource: any) => {
          const resData = resource.attributes || resource
          if (resData.link && resData.site) {
            resourceList.push({
              id: resource.id || resData.id,
              link: resData.link,
              site: resData.site,
            })
          }
        })
      }
      
      // If we have resource relationships, try to find them in included
      if (resourceRelationships && Array.isArray(resourceRelationships)) {
        resourceRelationships.forEach((rel: any) => {
          const resourceId = rel.id || rel
          const resource = songIncluded.find((item: any) => 
            (item.type === 'resource' || item.type === 'songresource') && 
            (item.id === resourceId || String(item.id) === String(resourceId))
          )
          if (resource) {
            const resData = resource.attributes || resource
            if (resData.link && resData.site) {
              resourceList.push({
                id: resource.id,
                link: resData.link,
                site: resData.site,
              })
            }
          }
        })
      }
      
      setSongResources(resourceList)
      
      // Extract and set artists
      const artists = songIncluded.filter((item: any) => item.type === 'artist')
      if (artists.length > 0) {
        const artistNames = artists.map((artist: any) => {
          return artist.name || artist.attributes?.name || ''
        }).filter((name: string) => name)
        setSongArtists(artistNames)
      } else {
        setSongArtists([])
      }
    } catch (error: any) {
      // Silently handle rate limiting (429) and unprocessable content (422) errors
      // 422 errors occur when the API doesn't support the requested includes or the song doesn't exist
      if (error.response?.status !== 429 && error.response?.status !== 422) {
        console.error('Error fetching song resources:', error)
      }
      // Don't set resources on error, keep empty array
    }
  }
  
  const getPlatformIcon = (site: string) => {
    const siteLower = site.toLowerCase()
    if (siteLower.includes('spotify')) return '🎵'
    if (siteLower.includes('apple')) return '🍎'
    if (siteLower.includes('youtube')) return '▶️'
    if (siteLower.includes('amazon')) return '📦'
    return '🔗'
  }
  
  const getPlatformColor = (site: string) => {
    const siteLower = site.toLowerCase()
    if (siteLower.includes('spotify')) return 'bg-green-500/20 border-green-500/30 text-green-700'
    if (siteLower.includes('apple')) return 'bg-gray-500/20 border-gray-500/30 text-gray-700'
    if (siteLower.includes('youtube')) return 'bg-red-500/20 border-red-500/30 text-red-700'
    if (siteLower.includes('amazon')) return 'bg-orange-500/20 border-orange-500/30 text-orange-700'
    return 'bg-primary/20 border-primary/30'
  }

  if (!theme) return null
  
  const isOP = theme.type === 'OP'
  const displaySequence = theme.sequence > 0 ? theme.sequence : 1
  
  const handleThemeSwitch = (index: number, e: React.MouseEvent) => {
    e.stopPropagation()
    setCurrentIndex(index)
  }
  
  return (
    <div 
      className="card group cursor-pointer h-full flex flex-col min-h-[420px] max-h-[420px] transition-all duration-300 hover:shadow-lg overflow-hidden p-0 relative"
      onClick={() => router.push(`/theme/${theme.id}`)}
      style={{ 
        transform: 'translateY(0)',
        ...(theme.anime?.image ? {
          backgroundImage: `url(${theme.anime.image})`,
          backgroundSize: 'cover',
          backgroundPosition: 'center center',
          backgroundRepeat: 'no-repeat',
        } : {})
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.transform = 'translateY(-4px)'
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.transform = 'translateY(0)'
      }}
    >
      {/* Background image overlay with fade */}
      {theme.anime?.image && (
        <>
          <div 
            className="absolute inset-0 opacity-28 transition-opacity duration-300 group-hover:opacity-35"
            style={{
              backgroundImage: `url(${theme.anime.image})`,
              backgroundSize: 'cover',
              backgroundPosition: 'center center',
              backgroundRepeat: 'no-repeat',
              imageRendering: 'high-quality',
              WebkitImageRendering: 'high-quality',
            }}
          />
          {/* Fade gradient overlay */}
          <div 
            className="absolute inset-0 pointer-events-none"
            style={{
              background: `linear-gradient(to bottom, var(--bg-primary) 0%, var(--bg-primary) 100%)`,
              opacity: 0.8,
            }}
          />
        </>
      )}
      
      {/* Content wrapper with padding - positioned above background */}
      <div className="flex-1 flex flex-col p-5 relative z-10">
        
        {/* OP/ED Toggle Buttons */}
        {(opThemes.length > 0 || edThemes.length > 0) && (
          <div className="flex gap-2 mb-4" onClick={(e) => e.stopPropagation()}>
            {opThemes.map((opTheme) => (
              <button
                key={opTheme.id}
                onClick={(e) => {
                  const themeIndex = themes.findIndex(t => t.id === opTheme.id)
                  handleThemeSwitch(themeIndex, e)
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  theme.id === opTheme.id
                    ? 'bg-primary text-bg-primary shadow-md'
                    : 'bg-bg-tertiary text-text-muted hover:bg-primary/20'
                }`}
              >
                OP {opTheme.sequence || 1}
              </button>
            ))}
            {edThemes.map((edTheme) => (
              <button
                key={edTheme.id}
                onClick={(e) => {
                  const themeIndex = themes.findIndex(t => t.id === edTheme.id)
                  handleThemeSwitch(themeIndex, e)
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  theme.id === edTheme.id
                    ? 'bg-secondary text-bg-primary shadow-md'
                    : 'bg-bg-tertiary text-text-muted hover:bg-secondary/20'
                }`}
              >
                ED {edTheme.sequence || 1}
              </button>
            ))}
          </div>
        )}
        
        {/* Anime Title - Fixed height */}
        <h3 className="font-bold text-xl text-text-primary mb-2 line-clamp-2 min-h-[3.5rem] group-hover:text-primary transition-colors leading-tight">
          {theme.anime?.name || 'Unknown Anime'}
        </h3>
        
        {/* Rating Display */}
        {averageRating !== null && typeof averageRating === 'number' && !isNaN(averageRating) && (
          <div className="mb-3 flex items-center gap-2">
            <Star className="w-4 h-4 text-warning fill-warning flex-shrink-0" />
            <span className="text-base font-bold text-text-primary">{averageRating.toFixed(1)}</span>
            <span className="text-sm text-text-secondary">({totalRatings})</span>
          </div>
        )}
        
        {/* Song Title - Fixed height */}
        {theme.song?.title && (
          <p className="text-sm text-text-muted mb-4 line-clamp-1 min-h-[1.5rem] font-medium">
            {theme.song.title}
            {(theme.song.artists && theme.song.artists.length > 0 ? theme.song.artists : songArtists).length > 0 && (
              <span className="text-text-muted/80"> • {(theme.song.artists && theme.song.artists.length > 0 ? theme.song.artists : songArtists).join(', ')}</span>
            )}
          </p>
        )}
        
        {/* Synopsis - Fixed height with flex-1 */}
        {theme.anime?.synopsis && (
          <p className="text-sm text-text-secondary mb-4 line-clamp-3 flex-1 min-h-[4.5rem] leading-relaxed">
            {theme.anime.synopsis}
          </p>
        )}
        
        {/* Streaming Links */}
        {songResources.length > 0 && (
          <div className="mt-auto pt-2">
            <div className="flex flex-wrap gap-2">
              {songResources.map((resource) => (
                <a
                  key={resource.id}
                  href={resource.link}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  className={`px-3 py-1.5 rounded-lg border text-xs font-medium hover:scale-105 transition-transform flex items-center gap-1.5 ${getPlatformColor(resource.site)}`}
                >
                  <span>{getPlatformIcon(resource.site)}</span>
                  <span className="capitalize">{resource.site}</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
