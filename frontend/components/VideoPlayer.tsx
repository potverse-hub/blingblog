'use client'

import { useState, useRef, useEffect } from 'react'
import { Play, Pause, Volume2, VolumeX, Maximize, Minimize, Loader2 } from 'lucide-react'

interface VideoSource {
  src: string
  resolution: number
  basename?: string
}

interface VideoPlayerProps {
  sources: VideoSource[]
  title?: string
  className?: string
  poster?: string
}

export default function VideoPlayer({ sources, title, className = '', poster }: VideoPlayerProps) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const [isPlaying, setIsPlaying] = useState(false)
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [volume, setVolume] = useState(1)
  const [isMuted, setIsMuted] = useState(false)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [showControls, setShowControls] = useState(true)
  const [selectedResolution, setSelectedResolution] = useState<number>(0)
  const [bufferedRanges, setBufferedRanges] = useState<Array<{ start: number; end: number }>>([])
  const [isLoading, setIsLoading] = useState(true)
  const [isHovering, setIsHovering] = useState(false)
  const isChangingResolutionRef = useRef(false)

  // Sort sources by resolution (highest first)
  const sortedSources = [...sources].sort((a, b) => b.resolution - a.resolution)
  const safeSelectedIndex = Math.min(selectedResolution, sortedSources.length - 1)
  const currentSource = sortedSources[safeSelectedIndex] || sortedSources[0]

  // Handle resolution change
  const handleResolutionChange = (newIndex: number) => {
    const video = videoRef.current
    if (!video) return

    const savedTime = video.currentTime
    const wasPlaying = !video.paused
    const newSource = sortedSources[newIndex]

    if (!newSource || newSource.src === currentSource.src) return

    isChangingResolutionRef.current = true
    setSelectedResolution(newIndex)
    
    video.src = newSource.src
    
    const handleCanPlay = () => {
      video.currentTime = savedTime
      if (wasPlaying) {
        video.play().catch(console.error)
      }
      isChangingResolutionRef.current = false
      video.removeEventListener('canplay', handleCanPlay)
    }
    
    if (video.readyState >= 2) {
      video.currentTime = savedTime
      if (wasPlaying) {
        video.play().catch(console.error)
      }
      isChangingResolutionRef.current = false
    } else {
      video.addEventListener('canplay', handleCanPlay, { once: true })
      if (video.readyState === 0) {
        video.load()
      }
    }
  }

  // Preload video immediately when component mounts or source changes
  useEffect(() => {
    const video = videoRef.current
    if (!video || !currentSource.src) return

    // Ensure preload is set to auto
    video.preload = 'auto'
    
    // If source changed, reload to start downloading
    if (video.src !== currentSource.src) {
      video.src = currentSource.src
      video.load()
    } else if (video.readyState === 0) {
      // If video hasn't started loading, trigger load
      video.load()
    }
    
    // Set loading state while video is buffering
    if (video.readyState < 3) {
      setIsLoading(true)
    }
  }, [currentSource.src])

  useEffect(() => {
    const video = videoRef.current
    if (!video) return

    const updateTime = () => setCurrentTime(video.currentTime)
    const updateDuration = () => setDuration(video.duration)
    const handlePlay = () => {
      setIsPlaying(true)
      setIsLoading(false)
    }
    const handlePause = () => setIsPlaying(false)
    const handleEnded = () => setIsPlaying(false)
    const handleCanPlay = () => setIsLoading(false)
    const handleCanPlayThrough = () => setIsLoading(false)
    const handleWaiting = () => setIsLoading(true)
    const handlePlaying = () => setIsLoading(false)
    
    const handleProgress = () => {
      if (video.buffered.length > 0 && video.duration > 0) {
        const ranges: Array<{ start: number; end: number }> = []
        for (let i = 0; i < video.buffered.length; i++) {
          ranges.push({
            start: video.buffered.start(i),
            end: video.buffered.end(i),
          })
        }
        setBufferedRanges(ranges)
      }
    }
    
    const handleLoadedData = () => setIsLoading(false)
    const handleLoadStart = () => setIsLoading(true)

    video.addEventListener('timeupdate', updateTime)
    video.addEventListener('loadedmetadata', updateDuration)
    video.addEventListener('canplay', handleCanPlay)
    video.addEventListener('canplaythrough', handleCanPlayThrough)
    video.addEventListener('progress', handleProgress)
    video.addEventListener('loadeddata', handleLoadedData)
    video.addEventListener('loadstart', handleLoadStart)
    video.addEventListener('waiting', handleWaiting)
    video.addEventListener('playing', handlePlaying)
    video.addEventListener('play', handlePlay)
    video.addEventListener('pause', handlePause)
    video.addEventListener('ended', handleEnded)

    return () => {
      video.removeEventListener('timeupdate', updateTime)
      video.removeEventListener('loadedmetadata', updateDuration)
      video.removeEventListener('canplay', handleCanPlay)
      video.removeEventListener('canplaythrough', handleCanPlayThrough)
      video.removeEventListener('progress', handleProgress)
      video.removeEventListener('loadeddata', handleLoadedData)
      video.removeEventListener('loadstart', handleLoadStart)
      video.removeEventListener('waiting', handleWaiting)
      video.removeEventListener('playing', handlePlaying)
      video.removeEventListener('play', handlePlay)
      video.removeEventListener('pause', handlePause)
      video.removeEventListener('ended', handleEnded)
    }
  }, [currentSource?.src])

  useEffect(() => {
    const video = videoRef.current
    if (video) {
      video.volume = volume
    }
  }, [volume])

  useEffect(() => {
    const video = videoRef.current
    if (video) {
      video.muted = isMuted
    }
  }, [isMuted])

  const togglePlay = () => {
    const video = videoRef.current
    if (!video) return
    if (isPlaying) {
      video.pause()
    } else {
      video.play()
    }
  }

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const video = videoRef.current
    if (!video) return
    const newTime = parseFloat(e.target.value)
    video.currentTime = newTime
    setCurrentTime(newTime)
  }

  const handleVolumeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newVolume = parseFloat(e.target.value)
    setVolume(newVolume)
    if (newVolume > 0 && isMuted) {
      setIsMuted(false)
    }
  }

  const toggleMute = () => {
    setIsMuted(!isMuted)
  }

  const toggleFullscreen = () => {
    const container = containerRef.current
    if (!container) return

    if (!isFullscreen) {
      if (container.requestFullscreen) {
        container.requestFullscreen()
      }
    } else {
      if (document.exitFullscreen) {
        document.exitFullscreen()
      }
    }
  }

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(!!document.fullscreenElement)
    }
    document.addEventListener('fullscreenchange', handleFullscreenChange)
    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange)
  }, [])

  const formatTime = (time: number) => {
    if (isNaN(time)) return '0:00'
    const minutes = Math.floor(time / 60)
    const seconds = Math.floor(time % 60)
    return `${minutes}:${seconds.toString().padStart(2, '0')}`
  }

  const getBufferedSegments = () => {
    if (!duration || bufferedRanges.length === 0) return []
    return bufferedRanges.map(range => ({
      start: (range.start / duration) * 100,
      end: (range.end / duration) * 100,
    }))
  }

  const bufferedSegments = getBufferedSegments()
  const progressPercent = duration ? (currentTime / duration) * 100 : 0

  return (
    <div
      ref={containerRef}
      className={`relative bg-bg-tertiary rounded-2xl overflow-hidden border-2 border-border shadow-lg group ${className}`}
      onMouseEnter={() => {
        setIsHovering(true)
        setShowControls(true)
      }}
      onMouseLeave={() => {
        setIsHovering(false)
        if (!isPlaying) setShowControls(true)
        else setShowControls(false)
      }}
      onMouseMove={() => setShowControls(true)}
      onClick={(e) => {
        const target = e.target as HTMLElement
        if (target.tagName === 'VIDEO' || target.closest('.video-container')) {
          togglePlay()
        }
      }}
    >
      <div className="video-container relative w-full aspect-video bg-black">
        <video
          ref={videoRef}
          src={currentSource.src}
          className="w-full h-full object-contain"
          preload="auto"
          playsInline
          poster={poster}
        />

        {/* Loading Spinner */}
        {isLoading && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/40 backdrop-blur-sm z-10">
            <div className="p-4 rounded-full bg-white/90 backdrop-blur-md">
              <Loader2 className="w-8 h-8 text-primary-dark animate-spin" />
            </div>
          </div>
        )}

        {/* Center Play Button */}
        {!isPlaying && showControls && (
          <button
            onClick={(e) => {
              e.stopPropagation()
              togglePlay()
            }}
            className="absolute inset-0 flex items-center justify-center z-20 pointer-events-auto"
          >
            <div className="w-20 h-20 rounded-full bg-white/90 backdrop-blur-md border-4 border-primary shadow-xl flex items-center justify-center hover:scale-110 transition-transform duration-300">
              <Play className="w-10 h-10 text-primary-dark ml-1" fill="currentColor" />
            </div>
          </button>
        )}

        {/* Controls Overlay */}
        <div
          className={`absolute inset-0 bg-black/60 transition-opacity duration-300 pointer-events-none z-10 ${
            showControls ? 'opacity-100' : 'opacity-0'
          }`}
        >
          {/* Top Title Bar */}
          {title && (
            <div className="absolute top-0 left-0 right-0 p-4 pointer-events-none">
              <h3 className="text-white font-semibold text-lg drop-shadow-lg">{title}</h3>
            </div>
          )}

          {/* Bottom Controls */}
          <div 
            className="absolute bottom-0 left-0 right-0 p-4 space-y-3 pointer-events-auto"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Progress Bar */}
            <div className="flex items-center gap-3">
              <div className="flex-1 relative h-2.5 bg-bg-tertiary/50 rounded-full overflow-hidden">
                {/* Buffered segments */}
                {bufferedSegments.map((segment, index) => (
                  <div
                    key={index}
                    className="absolute inset-y-0 bg-primary/30 rounded-full"
                    style={{
                      left: `${segment.start}%`,
                      width: `${segment.end - segment.start}%`,
                    }}
                  />
                ))}
                
                {/* Progress bar */}
                <div 
                  className="absolute inset-y-0 bg-primary rounded-full transition-all duration-100"
                  style={{ width: `${progressPercent}%` }}
                />
                
                {/* Seek input */}
                <input
                  type="range"
                  min="0"
                  max={duration || 0}
                  value={currentTime}
                  onChange={handleSeek}
                  className="absolute inset-0 w-full h-full bg-transparent appearance-none cursor-pointer z-10 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:shadow-lg [&::-webkit-slider-thumb]:cursor-pointer [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-primary [&::-moz-range-thumb]:w-4 [&::-moz-range-thumb]:h-4 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:bg-white [&::-moz-range-thumb]:cursor-pointer [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-primary"
                />
              </div>
              <span className="text-white text-sm font-mono min-w-[90px] text-right drop-shadow-lg">
                {formatTime(currentTime)} / {formatTime(duration)}
              </span>
            </div>

            {/* Control Buttons */}
            <div className="flex items-center gap-4">
              <button
                onClick={togglePlay}
                className="text-white hover:text-primary-light transition-colors duration-200 hover:scale-110"
                aria-label={isPlaying ? 'Pause' : 'Play'}
              >
                {isPlaying ? (
                  <Pause className="w-7 h-7" fill="currentColor" />
                ) : (
                  <Play className="w-7 h-7" fill="currentColor" />
                )}
              </button>

              {/* Volume Control */}
              <div className="flex items-center gap-2">
                <button
                  onClick={toggleMute}
                  className="text-white hover:text-primary-light transition-colors duration-200 hover:scale-110"
                  aria-label={isMuted ? 'Unmute' : 'Mute'}
                >
                  {isMuted || volume === 0 ? (
                    <VolumeX className="w-6 h-6" />
                  ) : (
                    <Volume2 className="w-6 h-6" />
                  )}
                </button>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.01"
                  value={isMuted ? 0 : volume}
                  onChange={handleVolumeChange}
                  className="w-24 h-1.5 bg-white/30 rounded-full appearance-none cursor-pointer [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-3 [&::-webkit-slider-thumb]:h-3 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:cursor-pointer [&::-webkit-slider-thumb]:shadow-md [&::-moz-range-thumb]:w-3 [&::-moz-range-thumb]:h-3 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:bg-white [&::-moz-range-thumb]:cursor-pointer [&::-moz-range-thumb]:border-none"
                />
              </div>

              {/* Resolution Selector */}
              {sortedSources.length > 1 && (
                <div className="flex items-center gap-1.5 ml-2">
                  {sortedSources.map((source, index) => (
                    <button
                      key={index}
                      onClick={(e) => {
                        e.stopPropagation()
                        handleResolutionChange(index)
                      }}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all duration-200 ${
                        safeSelectedIndex === index
                          ? 'bg-white text-primary-dark shadow-lg scale-105'
                          : 'bg-white/20 text-white/80 hover:bg-white/30 hover:text-white border border-white/20'
                      }`}
                    >
                      {source.resolution}p
                    </button>
                  ))}
                </div>
              )}

              {/* Fullscreen Button */}
              <button
                onClick={toggleFullscreen}
                className="text-white hover:text-primary-light transition-colors duration-200 hover:scale-110 ml-auto"
                aria-label="Fullscreen"
              >
                {isFullscreen ? (
                  <Minimize className="w-6 h-6" />
                ) : (
                  <Maximize className="w-6 h-6" />
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
