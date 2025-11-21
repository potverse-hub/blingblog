'use client'

import { Swiper, SwiperSlide } from 'swiper/react'
import { Autoplay, Navigation, Pagination } from 'swiper/modules'
import 'swiper/css'
import 'swiper/css/navigation'
import 'swiper/css/pagination'
import ThemeCard from './ThemeCard'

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
  }
  song?: {
    title: string
  }
}

interface CarouselProps {
  themes: AnimeTheme[]
}

export default function Carousel({ themes }: CarouselProps) {
  // Check if themes is array of arrays (grouped) or array of single themes
  const isGrouped = themes.length > 0 && Array.isArray(themes[0])
  const themeGroups = isGrouped ? (themes as AnimeTheme[][]) : themes.map(t => [t as AnimeTheme])
  
  if (themeGroups.length === 0) {
    return (
      <div className="card text-center py-16">
        <div className="text-6xl mb-4 animate-float">🎌</div>
        <p className="text-lg font-semibold text-text-primary mb-2">No currently airing anime found</p>
        <p className="text-text-muted">Check back later for new seasonal releases!</p>
      </div>
    )
  }

  return (
    <div className="w-full relative overflow-visible">
      <style jsx global>{`
        .carousel-swiper {
          overflow: visible !important;
        }
        .carousel-swiper .swiper-wrapper {
          overflow: visible !important;
        }
        .carousel-swiper .swiper-button-next,
        .carousel-swiper .swiper-button-prev {
          color: var(--primary) !important;
          background: var(--bg-primary);
          backdrop-filter: blur(12px);
          border-radius: 50%;
          width: 44px !important;
          height: 44px !important;
          border: 2px solid var(--border);
          transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
          box-shadow: 0 2px 12px rgba(0, 0, 0, 0.1);
          margin-top: -22px !important;
          z-index: 20 !important;
        }
        /* Position arrows symmetrically at outer edges of carousel */
        .carousel-swiper .swiper-button-prev {
          left: -22px !important;
          right: auto !important;
        }
        .carousel-swiper .swiper-button-next {
          right: -22px !important;
          left: auto !important;
        }
        .carousel-swiper .swiper-button-next:hover,
        .carousel-swiper .swiper-button-prev:hover {
          background: var(--bg-secondary);
          border-color: var(--primary);
          transform: scale(1.05);
          box-shadow: 0 4px 16px rgba(127, 168, 184, 0.2);
        }
        .carousel-swiper .swiper-button-next::after,
        .carousel-swiper .swiper-button-prev::after {
          font-size: 18px !important;
          font-weight: 600;
        }
        .swiper-pagination {
          bottom: 8px !important;
          padding-top: 12px;
          position: relative !important;
          margin-top: 16px;
        }
        .swiper-pagination-bullet {
          background: var(--border) !important;
          opacity: 0.5 !important;
          width: 6px !important;
          height: 6px !important;
          transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
          border-radius: 50% !important;
          margin: 0 4px !important;
        }
        .swiper-pagination-bullet-active {
          background: var(--primary) !important;
          opacity: 1 !important;
          width: 24px !important;
          border-radius: 12px !important;
          box-shadow: 0 2px 6px rgba(127, 168, 184, 0.25);
        }
        .swiper-slide {
          height: auto !important;
          display: flex;
          padding-top: 4px;
          padding-bottom: 4px;
        }
        .swiper-slide > * {
          height: 100%;
          width: 100%;
        }
      `}</style>
      <Swiper
        modules={[Autoplay, Navigation, Pagination]}
        spaceBetween={28}
        slidesPerView={1}
        autoplay={{
          delay: 5000,
          disableOnInteraction: false,
          pauseOnMouseEnter: true,
        }}
        navigation
        pagination={{ clickable: true }}
        breakpoints={{
          640: {
            slidesPerView: 2,
            spaceBetween: 24,
          },
          768: {
            slidesPerView: 3,
            spaceBetween: 28,
          },
          1024: {
            slidesPerView: 4,
            spaceBetween: 32,
          },
          1280: {
            slidesPerView: 4,
            spaceBetween: 36,
          },
        }}
        className="pb-20 carousel-swiper"
      >
        {themeGroups.map((themeGroup, index) => (
          <SwiperSlide key={themeGroup[0]?.id || index}>
            <ThemeCard themes={themeGroup} />
          </SwiperSlide>
        ))}
      </Swiper>
    </div>
  )
}
