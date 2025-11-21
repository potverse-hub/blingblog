'use client'

import { useEffect, useState } from 'react'
import axios from 'axios'
import { useAuth } from '@/contexts/AuthContext'
import Navbar from '@/components/Navbar'
import Carousel from '@/components/Carousel'
import Leaderboard from '@/components/Leaderboard'
import SearchBar from '@/components/SearchBar'
import Footer from '@/components/Footer'
import { Loader2 } from 'lucide-react'
import { prioritizedRequest, RequestPriority } from '@/utils/apiQueue'

const API_BASE = 'https://api.animethemes.moe'
const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001'
const ANILIST_API = 'https://graphql.anilist.co'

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
    artists?: string[]
  }
}

export default function Home() {
  const { isAuthenticated, authLoading } = useAuth()
  const [ongoingThemes, setOngoingThemes] = useState<AnimeTheme[]>([])
  const [loading, setLoading] = useState(true)
  const [topAnimeImage, setTopAnimeImage] = useState<string | null>(null)
  // Calculate current season and year
  const now = new Date()
  const currentYear = now.getFullYear()
  const month = now.getMonth()
  let currentSeason = 'Winter'
  if (month >= 2 && month < 5) currentSeason = 'Spring'
  else if (month >= 5 && month < 8) currentSeason = 'Summer'
  else if (month >= 8 && month < 11) currentSeason = 'Fall'

  useEffect(() => {
    // Fetch from server-side cache (system-wide, updates once per 24 hours)
    // Only force refresh on first load if cache is empty or very old
    setLoading(true)
    axios.get(`${API_URL}/api/carousel`)
      .then((response) => {
        const { themes, cached, cacheAge } = response.data
        if (themes && themes.length > 0) {
          setOngoingThemes(themes)
          if (cached) {
            console.log(`Loaded carousel from server cache (age: ${cacheAge} hours)`)
            // If cache is older than 23 hours, trigger background refresh
            if (cacheAge && cacheAge >= 23) {
              console.log('Cache is old, refreshing in background...')
              axios.get(`${API_URL}/api/carousel`, {
                params: { refresh: 'true' }
              }).then((refreshResponse) => {
                const { themes: newThemes } = refreshResponse.data
                if (newThemes && newThemes.length > 0) {
                  setOngoingThemes(newThemes)
                  console.log('Carousel refreshed in background')
                }
              }).catch((err) => {
                console.error('Background refresh failed:', err)
              })
            }
          } else {
            console.log('Loaded fresh carousel data from server')
          }
        } else {
          // If no themes, try to refresh
          console.log('No themes in cache, fetching fresh data...')
          axios.get(`${API_URL}/api/carousel`, {
            params: { refresh: 'true' }
          }).then((refreshResponse) => {
            const { themes: newThemes } = refreshResponse.data
            if (newThemes && newThemes.length > 0) {
              setOngoingThemes(newThemes)
            } else {
              setOngoingThemes([])
            }
          }).catch((err) => {
            console.error('Refresh failed:', err)
            setOngoingThemes([])
          })
        }
        setLoading(false)
      })
      .catch((error) => {
        console.error('Error fetching carousel from server:', error)
        setOngoingThemes([])
        setLoading(false)
      })

    // Set the hero background image
    setTopAnimeImage('https://cdn.mos.cms.futurecdn.net/U92exgSa9Lbeoj6RxH2eCW.jpg')
  }, [currentSeason, currentYear])

  return (
    <div className="min-h-screen bg-bg-primary flex flex-col">
      <Navbar />
      
      {/* Hero Section with Background Image - only at top */}
      {topAnimeImage && (
        <div className="relative w-full h-[400px] md:h-[500px] overflow-hidden">
          {/* Sharp center image */}
          <div 
            className="absolute inset-0 bg-cover bg-center bg-no-repeat opacity-20 z-0"
            style={{
              backgroundImage: `url(${topAnimeImage})`,
              maskImage: 'radial-gradient(ellipse 80% 100% at 50% 60%, black 50%, transparent 75%)',
              WebkitMaskImage: 'radial-gradient(ellipse 80% 100% at 50% 60%, black 50%, transparent 75%)',
            }}
          />
          {/* Blurred edge image - sides and bottom only */}
          <div 
            className="absolute inset-0 bg-cover bg-center bg-no-repeat opacity-20 z-0"
            style={{
              backgroundImage: `url(${topAnimeImage})`,
              filter: 'blur(8px)',
              maskImage: 'radial-gradient(ellipse 80% 100% at 50% 60%, transparent 50%, black 75%)',
              WebkitMaskImage: 'radial-gradient(ellipse 80% 100% at 50% 60%, transparent 50%, black 75%)',
            }}
          />
          {/* Gradient fade overlay */}
          <div className="absolute inset-0 bg-gradient-to-b from-transparent via-bg-primary/60 to-bg-primary z-0" />
            </div>
      )}
      
      <main className="container-custom flex-1 relative">
        <div className={`${topAnimeImage ? '-mt-[300px] md:-mt-[350px]' : 'py-16'} mb-6 animate-fade-in text-center relative z-10`}>
          <h1 className="text-5xl md:text-6xl lg:text-7xl mb-6 max-w-4xl mx-auto drop-shadow-lg animate-title-entrance font-bold" style={{ willChange: 'transform, opacity, filter', color: 'var(--primary)' }}>
            {'Shudaika'.split('').map((letter, index) => (
              <span key={index} className="title-letter">
                {letter === ' ' ? '\u00A0' : letter}
              </span>
            ))}
          </h1>
          <p className="text-lg md:text-xl text-text-secondary max-w-3xl leading-relaxed mx-auto drop-shadow-md">
            Discover and rate your favorite anime openings and endings
          </p>
        </div>

        <div className="mb-20 animate-fade-in" style={{ animationDelay: '0.1s' }}>
          <SearchBar />
        </div>

        {loading ? (
          <div className="text-center py-24">
            <Loader2 className="w-10 h-10 text-primary animate-spin mx-auto" />
            <p className="mt-6 text-text-secondary text-lg">Loading themes...</p>
          </div>
        ) : (
          <>
            <section className="mb-24 animate-fade-in" style={{ animationDelay: '0.2s' }}>
              <div className="flex items-center gap-4 mb-10">
                <div className="h-12 w-2 bg-primary rounded-full"></div>
                <h2 className="text-3xl md:text-4xl font-bold text-text-primary">Currently Airing</h2>
                <span className="px-4 py-1.5 rounded-full bg-primary/20 border border-primary/30 text-sm font-medium text-text-primary mt-1">
                  {currentSeason} {currentYear}
                </span>
              </div>
              <Carousel themes={ongoingThemes} />
            </section>

            <section className="mb-24 animate-fade-in" style={{ animationDelay: '0.3s' }}>
              <div className="flex items-center gap-4 mb-10">
                <div className="h-12 w-2 bg-secondary rounded-full"></div>
                <h2 className="text-3xl md:text-4xl font-bold text-text-primary">Top Rated</h2>
              </div>
              <Leaderboard />
            </section>
          </>
        )}

        {!authLoading && !isAuthenticated && (
          <div className="mb-24 animate-fade-in" style={{ animationDelay: '0.4s' }}>
            <div className="card max-w-2xl p-8">
              <div className="flex items-center gap-4 mb-4">
                <div className="text-4xl">⭐</div>
                <div>
                  <p className="text-text-primary mb-1 font-semibold text-lg">Sign in to rate your favorite themes!</p>
                  <p className="text-sm text-text-muted">Join the community and share your opinions</p>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>
      
      <Footer />
    </div>
  )
}
