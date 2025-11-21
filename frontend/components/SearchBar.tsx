'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Search, Loader2, ExternalLink, Shuffle } from 'lucide-react'
import axios from 'axios'

const API_BASE = 'https://api.animethemes.moe'

export default function SearchBar() {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<any[]>([])
  const [loading, setLoading] = useState(false)
  const [hasSearched, setHasSearched] = useState(false)
  const [randomLoading, setRandomLoading] = useState(false)
  const router = useRouter()

  const handleRandomSearch = async () => {
    setRandomLoading(true)
    
    // Helper function to retry with exponential backoff
    const retryWithBackoff = async (fn: () => Promise<any>, maxRetries = 3, delay = 1000) => {
      for (let i = 0; i < maxRetries; i++) {
        try {
          return await fn()
        } catch (error: any) {
          if (error.response?.status === 429 && i < maxRetries - 1) {
            // Rate limited - wait and retry
            const waitTime = delay * Math.pow(2, i)
            await new Promise(resolve => setTimeout(resolve, waitTime))
            continue
          }
          throw error
        }
      }
    }

    try {
      // Strategy 1: Fetch page 1 with a large page size for better randomness
      // This is more reliable and less likely to hit rate limits
      const response = await retryWithBackoff(async () => {
        return await axios.get(`${API_BASE}/animetheme`, {
          params: {
            'filter[type]': 'OP',
            'page[number]': 1,
            'page[size]': 100, // Get more items in one request
          },
        })
      })
      
      const themes = response.data.animethemes || response.data.data || []
      
      if (themes.length > 0) {
        // Pick a random theme from the results
        const randomTheme = themes[Math.floor(Math.random() * themes.length)]
        const themeId = randomTheme.id || randomTheme.attributes?.id
        if (themeId) {
          router.push(`/theme/${themeId}`)
          return
        }
      }
      
      // Fallback: Try a random page (but with smaller range and larger page size)
      const randomPage = Math.floor(Math.random() * 50) + 1 // Reduced from 500 to 50
      const fallbackResponse = await retryWithBackoff(async () => {
        return await axios.get(`${API_BASE}/animetheme`, {
          params: {
            'filter[type]': 'OP',
            'page[number]': randomPage,
            'page[size]': 50, // Larger page size
          },
        })
      })
      
      const fallbackThemes = fallbackResponse.data.animethemes || fallbackResponse.data.data || []
      if (fallbackThemes.length > 0) {
        const randomTheme = fallbackThemes[Math.floor(Math.random() * fallbackThemes.length)]
        const themeId = randomTheme.id || randomTheme.attributes?.id
        if (themeId) {
          router.push(`/theme/${themeId}`)
          return
        }
      }
      
      // Final fallback: Try without filter on page 1
      const finalResponse = await retryWithBackoff(async () => {
        return await axios.get(`${API_BASE}/animetheme`, {
          params: {
            'page[number]': 1,
            'page[size]': 100,
          },
        })
      })
      
      const allThemes = finalResponse.data.animethemes || finalResponse.data.data || []
      if (allThemes.length > 0) {
        const randomTheme = allThemes[Math.floor(Math.random() * allThemes.length)]
        const themeId = randomTheme.id || randomTheme.attributes?.id
        if (themeId) {
          router.push(`/theme/${themeId}`)
        }
      }
    } catch (error: any) {
      console.error('Error fetching random theme:', error)
      // Show user-friendly error message
      if (error.response?.status === 429) {
        alert('Too many requests. Please wait a moment and try again.')
      }
    } finally {
      setRandomLoading(false)
    }
  }

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!query.trim()) {
      setHasSearched(false)
      setResults([])
      return
    }

    setHasSearched(true)
    setLoading(true)
    try {
      const searchQuery = query.trim()
      const encodedQuery = encodeURIComponent(`%${searchQuery}%`)
      
      // Use anime endpoint with name filter instead of search endpoint (search endpoint seems broken)
      const searchUrl = `${API_BASE}/anime?filter[name-like]=${encodedQuery}&page[size]=20`
      
      console.log('Searching:', searchUrl)
      const response = await axios.get(searchUrl)
      console.log('Search response:', response.data)
      
      const animeResults = response.data.anime || []
      let themes: any[] = []
      
      console.log('Found anime:', animeResults.length)
      
      // Fetch themes for each anime
      if (animeResults.length > 0) {
        const animePromises = animeResults.slice(0, 15).map(async (anime: any) => {
          try {
            const animeId = anime.id
            console.log(`Fetching themes for anime ${animeId}: ${anime.name}`)
            
            // Fetch anime with animethemes included - use slug if available, otherwise ID
            const animeIdentifier = anime.slug || animeId
            const animeResponse = await axios.get(`${API_BASE}/anime/${animeIdentifier}`, {
              params: { include: 'animethemes.song' }
            })
            
            const animeData = animeResponse.data.anime
            console.log(`Anime ${animeId} response:`, {
              hasAnimeData: !!animeData,
              hasAnimethemes: !!animeData?.animethemes,
              animethemesType: Array.isArray(animeData?.animethemes) ? 'array' : typeof animeData?.animethemes
            })
            
            if (!animeData) return []
            
            // Handle animethemes - could be array or single object
            let animethemes: any[] = []
            if (Array.isArray(animeData.animethemes)) {
              animethemes = animeData.animethemes
            } else if (animeData.animethemes) {
              animethemes = [animeData.animethemes]
            }
            
            console.log(`Found ${animethemes.length} themes for ${anime.name}`)
            
            const themePromises = animethemes.slice(0, 5).map(async (theme: any) => {
              // Handle song - could be array or single object
              let songs: any[] = []
              if (Array.isArray(theme.song)) {
                songs = theme.song
              } else if (theme.song) {
                songs = [theme.song]
              }
              const song = songs[0] || null
              
              let songArtists: string[] = []
              let songResources: Array<{ id: number; link: string; site: string }> = []
              
              // Fetch song details with artists and resources if song exists
              if (song?.id) {
                try {
                  const songResponse = await axios.get(`${API_BASE}/song/${song.id}`, {
                    params: { include: 'resources,artists' },
                  })
                  
                  const songData = songResponse.data.song || songResponse.data.data
                  const songIncluded = songResponse.data.included || []
                  
                  // Extract artists
                  const artists = songIncluded.filter((item: any) => item.type === 'artist')
                  songArtists = artists.map((artist: any) => {
                    return artist.name || artist.attributes?.name || ''
                  }).filter((name: string) => name)
                  
                  // Extract resources
                  const resources = songIncluded.filter((item: any) => item.type === 'resource')
                  resources.forEach((resource: any) => {
                    const resData = resource.attributes || resource
                    if (resData.link && resData.site) {
                      songResources.push({
                        id: resource.id,
                        link: resData.link,
                        site: resData.site,
                      })
                    }
                  })
                } catch (err) {
                  // Silently handle errors
                }
              }
              
              return {
                id: parseInt(theme.id),
                type: theme.type || 'OP',
                sequence: theme.sequence || 0,
                slug: theme.slug || '',
                attributes: {
                  type: theme.type || 'OP',
                  sequence: theme.sequence || 0,
                  anime: {
                    name: anime.name || 'Unknown Anime',
                    id: animeId,
                    slug: anime.slug || '',
                  },
                  song: song ? {
                    title: song.title || '',
                    id: song.id,
                    artists: songArtists.length > 0 ? songArtists : undefined,
                    resources: songResources.length > 0 ? songResources : undefined,
                  } : null,
                }
              }
            })
            
            return Promise.all(themePromises)
          } catch (err: any) {
            console.error(`Error fetching themes for anime ${anime.id}:`, err.message, err.response?.status)
            return []
          }
        })
        
        const themeArrays = await Promise.all(animePromises)
        themes = themeArrays.flat().slice(0, 30)
        console.log('Total themes from anime:', themes.length)
      }
      
      console.log('Final themes count:', themes.length)
      setResults(themes)
    } catch (error: any) {
      console.error('Search error:', error)
      console.error('Error response:', error.response?.data)
      setResults([])
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="relative">
      <form onSubmit={handleSearch} className="flex gap-3">
        <div className="flex-1 relative">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-text-muted" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search for anime openings and endings..."
            className="input pl-12 pr-4 py-3"
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          className="btn btn-primary px-6"
        >
          {loading ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <>
              <Search className="w-4 h-4" />
              <span className="hidden sm:inline">Search</span>
            </>
          )}
        </button>
        <button
          type="button"
          onClick={handleRandomSearch}
          disabled={loading || randomLoading}
          className="btn btn-secondary px-4 sm:px-6"
          title="Get a random opening"
        >
          {randomLoading ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <>
              <Shuffle className="w-4 h-4" />
              <span className="hidden sm:inline">Random</span>
            </>
          )}
        </button>
      </form>

      {loading && (
        <div className="absolute z-10 w-full mt-3 card animate-scale-in">
          <div className="flex items-center justify-center gap-3 py-4">
            <Loader2 className="w-5 h-5 animate-spin text-primary" />
            <p className="text-text-secondary">Searching...</p>
          </div>
        </div>
      )}

      {!loading && results.length > 0 && (() => {
        const groupedThemes: Record<string, any[]> = {}
        
        results.forEach((theme) => {
          const animeName = theme.attributes?.anime?.name || theme.anime?.name || 'Unknown Anime'
          if (!groupedThemes[animeName]) {
            groupedThemes[animeName] = []
          }
          groupedThemes[animeName].push(theme)
        })
        
        const groupedArray = Object.entries(groupedThemes)
        const totalThemes = results.length
        
        return (
          <div className="absolute z-10 w-full mt-3 bg-bg-primary rounded-2xl border-2 border-border shadow-xl overflow-hidden animate-scale-in">
            <div className="sticky top-0 bg-bg-primary/95 backdrop-blur-sm border-b-2 border-border px-6 py-4 z-10">
              <p className="text-sm font-semibold text-text-primary">
                Found {totalThemes} theme{totalThemes !== 1 ? 's' : ''} across {groupedArray.length} anime
              </p>
            </div>
            <div className="max-h-[550px] overflow-y-auto px-6 py-4">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {groupedArray.map(([animeName, themes], animeIndex) => {
                  const sortedThemes = [...themes].sort((a, b) => {
                    const typeA = a.attributes?.type || a.type || ''
                    const typeB = b.attributes?.type || b.type || ''
                    const seqA = a.attributes?.sequence !== undefined ? a.attributes.sequence : (a.sequence !== undefined ? a.sequence : 0)
                    const seqB = b.attributes?.sequence !== undefined ? b.attributes.sequence : (b.sequence !== undefined ? b.sequence : 0)
                    
                    if (typeA !== typeB) {
                      return typeA === 'OP' ? -1 : 1
                    }
                    return (seqA || 0) - (seqB || 0)
                  })
                  
                  return (
                    <div
                      key={animeName + animeIndex}
                      className="card p-5 hover:border-primary transition-colors"
                    >
                      <h4 className="font-semibold text-text-primary mb-3 line-clamp-2 leading-tight">
                        {animeName}
                      </h4>
                      <div className="flex flex-wrap gap-2">
                        {sortedThemes.map((theme) => {
                          const themeType = theme.attributes?.type || theme.type || ''
                          const sequence = theme.attributes?.sequence !== undefined 
                            ? theme.attributes.sequence 
                            : (theme.sequence !== undefined ? theme.sequence : '')
                          const themeId = theme.id
                          const buttonLabel = `${themeType}${sequence || ''}`
                          const isOP = themeType === 'OP'
                          
                          return (
                              <button
                              key={themeId || `${animeName}-${themeType}-${sequence}`}
                                onClick={(e) => {
                                  e.stopPropagation()
                                  setResults([])
                                  setQuery('')
                                  if (themeId) {
                                    router.push(`/theme/${themeId}`)
                                  }
                                }}
                                className={`badge ${isOP ? 'badge-op' : 'badge-ed'} hover:scale-105 transition-transform cursor-pointer`}
                              >
                                {buttonLabel}
                              </button>
                          )
                        })}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>
        )
      })()}

      {!loading && hasSearched && query.trim() !== '' && results.length === 0 && (
        <div className="absolute z-10 w-full mt-3 card animate-scale-in shadow-xl">
          <div className="text-center py-12">
            <div className="text-5xl mb-4 animate-float">🔍</div>
            <p className="text-text-primary mb-2 font-semibold">
              No results found for &quot;<span className="text-primary-dark">{query}</span>&quot;
            </p>
            <p className="text-sm text-text-muted">
              Try searching for an anime name or song title
            </p>
          </div>
        </div>
      )}
    </div>
  )
}
