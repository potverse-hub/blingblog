'use client'

import { useEffect, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import axios from 'axios'
import Link from 'next/link'
import { ArrowLeft, Star, ExternalLink, Music, Loader2, AlertTriangle } from 'lucide-react'
import Footer from '@/components/Footer'
import Navbar from '@/components/Navbar'
import RatingStars from '@/components/RatingStars'
import VideoPlayer from '@/components/VideoPlayer'
import { useAuth } from '@/contexts/AuthContext'
import { useToast } from '@/contexts/ToastContext'

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001'
const API_BASE = 'https://api.animethemes.moe'

interface ThemeDetails {
  id: number
  type: string
  sequence: number
  slug: string
  anime?: {
    id: number
    name: string
    slug: string
    year: number
    season: string
    synopsis?: string
    image?: string
  }
  song?: {
    id: number
    title: string
    artists?: string[]
    resources?: Array<{
      id: number
      link: string
      site: string
    }>
  }
  animethemeentries?: Array<{
    id: number
    version: number
    nsfw?: boolean
    videos?: Array<{
      id: number
      link: string
      basename: string
      resolution: number
    }>
  }>
}

export default function ThemePage() {
  const params = useParams()
  const router = useRouter()
  const themeId = params.id as string
  const { isAuthenticated } = useAuth()
  const { showToast } = useToast()
  const [theme, setTheme] = useState<ThemeDetails | null>(null)
  const [loading, setLoading] = useState(true)
  const [userRating, setUserRating] = useState<number | null>(null)
  const [averageRating, setAverageRating] = useState<number | null>(null)
  const [totalRatings, setTotalRatings] = useState(0)
  const [ratingLoading, setRatingLoading] = useState(false)
  const [hasNSFWContent, setHasNSFWContent] = useState(false)
  const [nsfwAccepted, setNsfwAccepted] = useState(false)

  useEffect(() => {
    if (themeId) {
      fetchThemeDetails()
      fetchRatings()
    }
  }, [themeId])

  const fetchThemeDetails = async () => {
    try {
      setLoading(true)
      const response = await axios.get(`${API_BASE}/animetheme/${themeId}`, {
        params: {
          include: 'anime,song,animethemeentries.videos,anime.images',
        },
      })
      
      const themeData = response.data.animetheme || response.data.data
      
      if (!themeData) {
        return
      }
      
      const theme = themeData.attributes || themeData
      const included = response.data.included || []
      
      let anime = null
      let song = null
      
      if (themeData.anime) {
        anime = Array.isArray(themeData.anime) ? themeData.anime[0] : themeData.anime
      } else if (included.length > 0) {
        const animeRel = themeData.relationships?.anime?.data || theme.relationships?.anime?.data
        if (animeRel) {
          anime = included.find((item: any) => 
            item.type === 'anime' && (item.id === animeRel.id || item.id === animeRel)
          )
        } else {
          anime = included.find((item: any) => item.type === 'anime')
        }
      }
      
      if (themeData.song) {
        song = Array.isArray(themeData.song) ? themeData.song[0] : themeData.song
      } else if (included.length > 0) {
        const songRel = themeData.relationships?.song?.data || theme.relationships?.song?.data
        if (songRel) {
          song = included.find((item: any) => 
            item.type === 'song' && (item.id === songRel.id || item.id === songRel)
          )
        } else {
          song = included.find((item: any) => item.type === 'song')
        }
      }
      
      // Fetch synopsis, image, and song resources
      let synopsis = ''
      let animeImage: string | null = null
      let songResources: Array<{ id: number; link: string; site: string }> = []
      let songArtists: string[] = []
      
      // Extract artists from included resources
      const artistsIncluded = included.filter((item: any) => item.type === 'artist')
      if (artistsIncluded.length > 0) {
        songArtists = artistsIncluded.map((artist: any) => {
          return artist.name || artist.attributes?.name || ''
        }).filter((name: string) => name)
      }
      
      if (anime) {
        const animeSlug = (anime.attributes || anime).slug || anime.slug
        if (animeSlug) {
          try {
            const animeDetail = await axios.get(`${API_BASE}/anime/${animeSlug}`, {
              params: { include: 'images' },
            })
            synopsis = animeDetail.data.anime?.synopsis || ''
            
            // Extract image from included resources
            const animeIncluded = animeDetail.data.included || []
            const images = animeIncluded.filter((item: any) => item.type === 'image')
            if (images.length > 0) {
              const imageData = images[0].attributes || images[0]
              animeImage = imageData.link || imageData.path || null
            }
          } catch (e) {
            // Ignore errors fetching synopsis/image
            console.error('Error fetching anime details:', e)
          }
        }
      }
      
      if (song) {
        const songId = song.id || song.attributes?.id || (song.attributes || song).id
        if (songId) {
          try {
            const songResponse = await axios.get(`${API_BASE}/song/${songId}`, {
              params: { include: 'resources,artists' },
            })
            
            const songData = songResponse.data.song || songResponse.data.data
            const songIncluded = songResponse.data.included || []
            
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
            
            // Extract artists from song response if not already found
            if (songArtists.length === 0) {
              const artists = songIncluded.filter((item: any) => item.type === 'artist')
              songArtists = artists.map((artist: any) => {
                return artist.name || artist.attributes?.name || ''
              }).filter((name: string) => name)
            }
          } catch (err) {
            // Ignore
          }
        }
      }
      
      // Handle entries
      let entries = []
      if (themeData.animethemeentries) {
        entries = Array.isArray(themeData.animethemeentries) ? themeData.animethemeentries : [themeData.animethemeentries]
      } else if (included.length > 0) {
        const entriesRel = themeData.relationships?.animethemeentries?.data || theme.relationships?.animethemeentries?.data
        if (entriesRel) {
          entries = included.filter((item: any) => 
            item.type === 'animethemeentry' && entriesRel.some((rel: any) => rel.id === item.id)
          )
        }
      }
      
      const entriesWithVideos = entries.map((entry: any) => {
        const entryData = entry.attributes || entry
        let videos = []
        
        if (entry.videos) {
          videos = Array.isArray(entry.videos) ? entry.videos : [entry.videos]
        } else if (included.length > 0) {
          const videosRel = entry.relationships?.videos?.data
          if (videosRel) {
            videos = included.filter((item: any) => 
              item.type === 'video' && videosRel.some((rel: any) => rel.id === item.id)
            )
          }
        }
        
        return {
          id: entry.id || entryData.id,
          version: entryData.version || entry.version,
          nsfw: entryData.nsfw !== undefined ? entryData.nsfw : (entry.nsfw !== undefined ? entry.nsfw : false),
          videos: videos.map((video: any) => {
            const videoData = video.attributes || video
            return {
              id: video.id || videoData.id,
              link: videoData.link || video.link,
              basename: videoData.basename || video.basename,
              resolution: videoData.resolution || video.resolution,
            }
          }),
        }
      }).filter((entry: any) => entry.videos && entry.videos.length > 0)
      
      // Check if any entry has NSFW content
      const nsfwDetected = entriesWithVideos.some((entry: any) => entry.nsfw === true)
      setHasNSFWContent(nsfwDetected)
      
      // Check if user has already accepted NSFW for this theme
      if (nsfwDetected) {
        const acceptedThemes = JSON.parse(localStorage.getItem('nsfwAcceptedThemes') || '[]')
        if (acceptedThemes.includes(themeId)) {
          setNsfwAccepted(true)
        }
      } else {
        setNsfwAccepted(true) // No NSFW content, allow access
      }
      
      setTheme({
        id: parseInt(themeId),
        type: theme.type || themeData.type,
        sequence: theme.sequence !== undefined ? theme.sequence : (themeData.sequence || 0),
        slug: theme.slug || themeData.slug,
        anime: anime ? {
          id: parseInt(anime.id || anime.attributes?.id || 0),
          name: (anime.attributes || anime).name || anime.name || 'Unknown Anime',
          slug: (anime.attributes || anime).slug || anime.slug || '',
          year: (anime.attributes || anime).year || anime.year || 0,
          season: (anime.attributes || anime).season || anime.season || '',
          synopsis: synopsis.substring(0, 300) + (synopsis.length > 300 ? '...' : ''),
          image: animeImage || undefined,
        } : undefined,
        song: song ? {
          id: parseInt(song.id || song.attributes?.id || 0),
          title: (song.attributes || song).title || song.title || '',
          artists: songArtists.length > 0 ? songArtists : undefined,
          resources: songResources.length > 0 ? songResources : undefined,
        } : undefined,
        animethemeentries: entriesWithVideos,
      })
    } catch (error) {
      console.error('Error fetching theme details:', error)
    } finally {
      setLoading(false)
    }
  }

  const fetchRatings = async () => {
    try {
      const [avgResponse, userResponse] = await Promise.all([
        axios.get(`${API_URL}/api/ratings/theme/${themeId}`),
        isAuthenticated
          ? axios.get(`${API_URL}/api/ratings/user/${themeId}`)
          : Promise.resolve({ data: { rating: null } }),
      ])

      setAverageRating(avgResponse.data.averageRating)
      setTotalRatings(avgResponse.data.totalRatings)
      if (isAuthenticated && userResponse.data.rating) {
        setUserRating(userResponse.data.rating)
      }
    } catch (error: any) {
      // Silently handle network errors (backend not running)
      if (error.code !== 'ERR_NETWORK' && error.code !== 'ERR_CONNECTION_REFUSED') {
        console.error('Error fetching ratings:', error)
      }
    }
  }

  const handleRating = async (rating: number) => {
    if (!isAuthenticated) {
      showToast('Please login to rate themes', 'info')
      return
    }

    setRatingLoading(true)
    let ratingValue: number
    
    try {
      ratingValue = typeof rating === 'number' ? rating : parseFloat(rating)
      
      const response = await axios.post(`${API_URL}/api/ratings`, {
        themeId: parseInt(themeId),
        rating: ratingValue,
      })
      
      if (response.data.deleted) {
        setUserRating(null)
        showToast('Rating removed', 'info')
      } else {
        setUserRating(ratingValue)
        showToast(`Rating ${userRating ? 'updated' : 'set'} to ${ratingValue}/10`, 'success')
      }
      
      await fetchRatings()
    } catch (error: any) {
      // Silently handle network errors (backend not running)
      if (error.code === 'ERR_NETWORK' || error.code === 'ERR_CONNECTION_REFUSED') {
        // Backend is not running, don't show error toast
        return
      }
      const errorMessage = error.response?.data?.error || error.message || 'Failed to save rating'
      showToast(errorMessage, 'error')
    } finally {
      setRatingLoading(false)
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-bg-primary">
        <Navbar />
        <div className="container-custom py-20">
          <div className="text-center mt-12">
            <Loader2 className="w-10 h-10 text-primary animate-spin mx-auto" />
            <p className="mt-6 text-text-secondary text-lg">Loading theme...</p>
          </div>
        </div>
      </div>
    )
  }

  if (!theme) {
    return (
      <div className="min-h-screen bg-bg-primary">
        <Navbar />
        <div className="container-custom py-20">
          <div className="card max-w-md mx-auto text-center">
            <p className="text-text-secondary mb-4">Theme not found</p>
            <Link href="/" className="btn btn-primary">
              <ArrowLeft className="w-4 h-4" />
              Go back home
            </Link>
          </div>
        </div>
      </div>
    )
  }

  const handleNSFWAccept = () => {
    // Store acceptance in localStorage
    const acceptedThemes = JSON.parse(localStorage.getItem('nsfwAcceptedThemes') || '[]')
    if (!acceptedThemes.includes(themeId)) {
      acceptedThemes.push(themeId)
      localStorage.setItem('nsfwAcceptedThemes', JSON.stringify(acceptedThemes))
    }
    setNsfwAccepted(true)
  }

  const handleNSFWDecline = () => {
    router.push('/')
  }

  const entriesWithVideos = theme.animethemeentries?.map((entry) => {
    const videoSources = (entry.videos || []).map((video) => ({
      src: video.link,
      resolution: video.resolution,
      basename: video.basename,
    }))
    return {
      entry,
      sources: videoSources,
    }
  }).filter((item) => item.sources.length > 0) || []

  const isOP = theme.type === 'OP'

  // Show NSFW warning modal if content is NSFW and not accepted
  if (hasNSFWContent && !nsfwAccepted) {
    return (
      <div className="min-h-screen bg-bg-primary">
        <Navbar />
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="card max-w-lg w-full animate-scale-in shadow-2xl">
            <div className="flex items-center justify-center mb-6">
              <div className="p-4 rounded-full bg-error/20">
                <AlertTriangle className="w-12 h-12 text-error" />
              </div>
            </div>
            
            <h2 className="text-3xl font-bold text-text-primary text-center mb-4">
              Age Verification Required
            </h2>
            
            <div className="space-y-4 mb-8">
              <p className="text-text-secondary text-center leading-relaxed">
                This opening or ending contains content that is not safe for work (NSFW).
              </p>
              <p className="text-text-secondary text-center leading-relaxed">
                You must be 18 years or older to view this content.
              </p>
              <div className="p-4 rounded-lg bg-error/10 border border-error/20">
                <p className="text-sm text-text-primary font-medium text-center">
                  By continuing, you confirm that you are 18+ years old and agree to view NSFW content.
                </p>
              </div>
            </div>
            
            <div className="flex flex-col sm:flex-row gap-3">
              <button
                onClick={handleNSFWDecline}
                className="btn btn-ghost flex-1"
              >
                Go Back Home
              </button>
              <button
                onClick={handleNSFWAccept}
                className="btn btn-primary flex-1"
              >
                I am 18+ and want to continue
              </button>
            </div>
          </div>
        </div>
        <Footer />
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-bg-primary">
      <Navbar />
      
      <div className="container-custom py-8">
        <Link href="/" className="btn btn-ghost mb-8 mt-4">
          <ArrowLeft className="w-4 h-4" />
          Back to Home
        </Link>

        <div className="card p-8 md:p-10">
          <div className="mb-8">
            <span className={`badge ${isOP ? 'badge-op' : 'badge-ed'} mb-4`}>
              {theme.type} {theme.sequence}
            </span>
            
            <h1 className="text-4xl md:text-5xl font-bold mb-4 text-text-primary">
              {theme.anime?.name || 'Unknown Anime'}
            </h1>
            
            {theme.anime?.synopsis && (
              <p className="text-text-secondary mb-6 leading-relaxed">
                {theme.anime.synopsis}
              </p>
            )}
            
            {theme.song?.title && (
              <div className="mb-6">
                <div className="flex items-center gap-2 mb-3">
                  <Music className="w-5 h-5 text-primary" />
                  <div>
                    <p className="text-xl font-semibold text-text-primary">{theme.song.title}</p>
                    {theme.song.artists && theme.song.artists.length > 0 && (
                      <p className="text-sm text-text-muted mt-1">{theme.song.artists.join(', ')}</p>
                    )}
                  </div>
                </div>
                
                {theme.song.resources && theme.song.resources.length > 0 && (
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm text-text-muted">Listen on:</span>
                    {theme.song.resources.map((resource) => (
                      <a
                        key={resource.id}
                        href={resource.link}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-sm px-3 py-1.5 rounded-lg bg-bg-tertiary text-text-secondary hover:text-primary hover:bg-primary/10 transition-colors flex items-center gap-1"
                      >
                        {resource.site}
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    ))}
                  </div>
                )}
              </div>
            )}
            
            {theme.anime && (
              <p className="text-text-muted">
                {theme.anime.season} {theme.anime.year}
              </p>
            )}
          </div>

          {entriesWithVideos.length > 0 && (
            <div className="mb-8">
              <div className="space-y-6">
                {entriesWithVideos.map((item, index) => (
                  <div key={item.entry.id || index} className="card p-6">
                    <VideoPlayer
                      sources={item.sources}
                      title={`${theme.anime?.name || 'Anime'} - ${theme.type}${theme.sequence}${item.entry.version ? ` (Version ${item.entry.version})` : ''}`}
                      className="w-full"
                      poster={theme.anime?.image}
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="card p-6">
            <div className="flex items-center gap-3 mb-6">
              <div className={`h-8 w-1 rounded-full ${isOP ? 'bg-primary' : 'bg-secondary'}`}></div>
              <h2 className="text-2xl font-bold text-text-primary">Rating</h2>
            </div>
            
            {averageRating !== null && (
              <div className="mb-8 p-6 rounded-xl bg-warning/20 border-2 border-warning/40">
                <div className="flex items-center gap-4 mb-3">
                  <div className="p-3 rounded-full bg-warning/30">
                    <Star className="w-8 h-8 text-warning fill-warning" />
                  </div>
                  <div>
                    <span className="text-4xl font-bold text-text-primary">
                      {averageRating}
                    </span>
                    <span className="text-xl text-text-muted ml-2">/ 10</span>
                  </div>
                </div>
                <p className="text-sm text-text-secondary font-medium">
                  Based on {totalRatings} {totalRatings === 1 ? 'rating' : 'ratings'}
                </p>
              </div>
            )}
            
            <div>
              <p className="text-text-secondary mb-4 font-medium">
                {userRating ? (
                  <span>Your rating: <span className="text-primary font-semibold">{userRating}/10</span></span>
                ) : (
                  'Rate this theme:'
                )}
              </p>
              <RatingStars
                rating={userRating}
                onRate={handleRating}
                disabled={!isAuthenticated || ratingLoading}
              />
              {!isAuthenticated && (
                <p className="text-sm text-text-muted mt-4">
                  Please <span className="text-primary cursor-pointer hover:underline">login</span> to rate this theme
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
      
      <Footer />
    </div>
  )
}
