'use client'

import { useEffect } from 'react'

interface ToastProps {
  message: string
  onClose: () => void
  duration?: number
}

export default function Toast({ message, onClose, duration = 3000 }: ToastProps) {
  useEffect(() => {
    const timer = setTimeout(() => {
      onClose()
    }, duration)

    return () => clearTimeout(timer)
  }, [duration, onClose])

  return (
    <div className="fixed bottom-6 right-6 z-50" style={{ animation: `toastFlyUpDown ${duration}ms ease-in-out forwards` }}>
      <div className="bg-text-primary/95 backdrop-blur-xl border-2 border-primary rounded-lg px-6 py-4 shadow-2xl flex items-center gap-3 min-w-[300px] max-w-md" style={{ backgroundColor: 'rgba(45, 45, 45, 0.95)' }}>
        <div className="flex-shrink-0">
          <div className="w-6 h-6 rounded-full bg-success/30 flex items-center justify-center">
            <svg className="w-4 h-4 text-success" fill="currentColor" viewBox="0 0 20 20">
              <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
            </svg>
          </div>
        </div>
        <p className="text-bg-primary text-sm font-medium flex-1" style={{ color: '#f0ede8' }}>{message}</p>
        <button
          onClick={onClose}
          className="flex-shrink-0 text-bg-primary/70 hover:text-bg-primary transition-colors"
          style={{ color: 'rgba(240, 237, 232, 0.7)' }}
          aria-label="Close"
        >
          <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
            <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
          </svg>
        </button>
      </div>
    </div>
  )
}

