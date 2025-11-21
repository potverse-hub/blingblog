'use client'

import { useState, useMemo } from 'react'

interface RatingStarsProps {
  rating: number | null
  onRate: (rating: number) => void
  disabled?: boolean
}

export const getRatingColor = (value: number): string => {
  // Smooth color transition from red (0) -> yellow (5) -> green (10)
  // Using HSL for smooth interpolation
  let hue: number
  if (value <= 5) {
    // Red (0) to Yellow (5): hue 0 to 60
    hue = (value / 5) * 60
  } else {
    // Yellow (5) to Green (10): hue 60 to 120
    hue = 60 + ((value - 5) / 5) * 60
  }
  // Saturation and lightness for pastel colors
  return `hsl(${hue}, 70%, 75%)`
}

export default function RatingStars({ rating, onRate, disabled }: RatingStarsProps) {
  const [tempRating, setTempRating] = useState<number | null>(null)
  const [isDragging, setIsDragging] = useState(false)
  const displayRating = tempRating !== null ? tempRating : (rating || 0)

  const sliderColor = useMemo(() => getRatingColor(displayRating), [displayRating])

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = parseFloat(e.target.value)
    setTempRating(value)
    setIsDragging(true)
  }

  const handleMouseUp = () => {
    if (tempRating !== null && !disabled) {
      onRate(tempRating)
      setTempRating(null)
    }
    setIsDragging(false)
  }

  const handleTouchEnd = () => {
    if (tempRating !== null && !disabled) {
      onRate(tempRating)
      setTempRating(null)
    }
    setIsDragging(false)
  }

  const handleMouseLeave = () => {
    if (tempRating !== null && !isDragging) {
      setTempRating(null)
    }
    setIsDragging(false)
  }

  return (
    <div className="w-full">
      <style dangerouslySetInnerHTML={{
        __html: `
          .rating-slider::-webkit-slider-thumb {
            appearance: none;
            width: 22px;
            height: 22px;
            border-radius: 50%;
            background: ${sliderColor};
            cursor: pointer;
            border: 3px solid white;
            box-shadow: 0 2px 8px rgba(0, 0, 0, 0.15);
          }
          .rating-slider::-moz-range-thumb {
            width: 22px;
            height: 22px;
            border-radius: 50%;
            background: ${sliderColor};
            cursor: pointer;
            border: 3px solid white;
            box-shadow: 0 2px 8px rgba(0, 0, 0, 0.15);
          }
        `
      }} />
      <div className="flex items-center gap-4 relative">
        <div className="flex-1 relative">
          {isDragging && tempRating !== null && (
            <div 
              className="absolute bottom-full mb-2 pointer-events-none z-20"
              style={{ 
                left: `calc(${(displayRating / 10) * 100}% - 30px)`,
              }}
            >
              <div className="bg-bg-primary border-2 border-primary/30 text-text-primary px-3 py-1.5 rounded-lg text-sm font-semibold shadow-lg whitespace-nowrap backdrop-blur-sm">
                {displayRating.toFixed(1)} / 10
              </div>
            </div>
          )}
          <input
            type="range"
            min="0"
            max="10"
            step="0.5"
            value={displayRating}
            onChange={handleChange}
            onMouseUp={handleMouseUp}
            onMouseLeave={handleMouseLeave}
            onTouchEnd={handleTouchEnd}
            disabled={disabled}
            className={`rating-slider flex-1 h-3 rounded-lg appearance-none cursor-pointer w-full ${
              disabled ? 'cursor-not-allowed opacity-50' : ''
            }`}
            style={{
              background: `linear-gradient(to right, ${getRatingColor(0)} 0%, ${getRatingColor(displayRating)} ${(displayRating / 10) * 100}%, var(--bg-tertiary) ${(displayRating / 10) * 100}%, var(--bg-tertiary) 100%)`,
              transition: 'background 0.2s ease',
            } as React.CSSProperties}
          />
        </div>
        <div className="flex items-center gap-2 min-w-[70px]">
          <span 
            className="text-xl font-bold transition-colors duration-200"
            style={{ color: sliderColor }}
          >
            {displayRating.toFixed(1)}
          </span>
          <span className="text-text-muted text-sm">/ 10</span>
        </div>
      </div>
    </div>
  )
}
