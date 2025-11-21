'use client'

import { Music, Github, ExternalLink } from 'lucide-react'
import Link from 'next/link'

export default function Footer() {
  return (
    <footer className="border-t-2 border-border bg-bg-secondary mt-24">
      <div className="container-custom">
        <div className="py-12 px-6 md:px-8">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-12 mb-12">
            <div>
              <div className="flex items-center gap-2 mb-4">
                <div className="p-2 rounded-lg bg-primary/20">
                  <Music className="w-5 h-5 text-primary-dark" />
                </div>
                <span className="text-lg font-bold text-text-primary">Shudaika</span>
              </div>
              <p className="text-sm text-text-secondary leading-relaxed">
                Discover and rate your favorite anime openings and endings
              </p>
            </div>
            
            <div>
              <h3 className="font-semibold text-text-primary mb-4">Resources</h3>
              <ul className="space-y-3">
                <li>
                  <a
                    href="https://api.animethemes.moe"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-sm text-text-secondary hover:text-primary-dark transition-colors flex items-center gap-2 group"
                  >
                    <span className="group-hover:translate-x-1 transition-transform">AnimeThemes API</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </li>
                <li>
                  <a
                    href="https://jikan.moe"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-sm text-text-secondary hover:text-primary-dark transition-colors flex items-center gap-2 group"
                  >
                    <span className="group-hover:translate-x-1 transition-transform">Jikan API</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </li>
              </ul>
            </div>
            
            <div>
              <h3 className="font-semibold text-text-primary mb-4">About</h3>
              <p className="text-sm text-text-secondary leading-relaxed">
                Rate and discover anime themes from your favorite shows. Join the community and share your opinions.
              </p>
            </div>
          </div>
          
          <div className="pt-8 border-t border-border">
            <p className="text-sm text-text-muted text-center">
              © {new Date().getFullYear()} Shudaika. Built with Next.js and Tailwind CSS.
            </p>
          </div>
        </div>
      </div>
    </footer>
  )
}

