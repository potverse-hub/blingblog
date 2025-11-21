import axios, { AxiosInstance } from 'axios'

const API_BASE = 'https://api.animethemes.moe'

// Priority levels
export enum RequestPriority {
  HIGH = 1,    // Leaderboard, user actions
  MEDIUM = 2,  // Search, theme details
  LOW = 3      // Carousel, background fetching
}

interface QueuedRequest {
  id: string
  priority: RequestPriority
  apiCall: () => Promise<any>
  resolve: (value: any) => void
  reject: (error: any) => void
  retries: number
  maxRetries: number
}

class ApiQueue {
  private queue: QueuedRequest[] = []
  private processing = false
  private rateLimitRemaining = 90
  private rateLimitReset = Date.now() + 60000 // Assume 1 minute window
  private minDelayBetweenRequests = 700 // Minimum delay between requests (ms)
  private lastRequestTime = 0

  // Process requests based on priority
  private async processQueue() {
    if (this.processing || this.queue.length === 0) return

    this.processing = true

    while (this.queue.length > 0) {
      // Sort queue by priority (lower number = higher priority)
      this.queue.sort((a, b) => a.priority - b.priority)

      // Get highest priority request
      const request = this.queue.shift()
      if (!request) break

      // Check rate limit
      const now = Date.now()
      if (now < this.rateLimitReset) {
        // Still in rate limit window
        if (this.rateLimitRemaining <= 0) {
          // Rate limited, wait until reset
          const waitTime = this.rateLimitReset - now + 1000 // Add 1s buffer
          console.log(`Rate limit reached, waiting ${waitTime}ms`)
          await this.delay(waitTime)
          this.rateLimitRemaining = 90 // Reset after waiting
        }
      } else {
        // Rate limit window expired, reset
        this.rateLimitRemaining = 90
        this.rateLimitReset = now + 60000
      }

      // Adaptive delay: reduce delay if there are many queued requests of same priority
      const samePriorityCount = this.queue.filter(r => r.priority === request.priority).length
      const hasHighPriority = this.queue.some(r => r.priority === RequestPriority.HIGH)
      
      // If no high priority requests waiting, process low/medium faster
      // Also reduce delay when many requests of same priority are queued
      let requiredDelay = this.minDelayBetweenRequests
      if (request.priority === RequestPriority.LOW) {
        if (hasHighPriority) {
          // High priority waiting, use longer delay for low priority
          requiredDelay = this.minDelayBetweenRequests * 1.2  // 840ms
        } else {
          // No high priority waiting, process faster
          requiredDelay = this.minDelayBetweenRequests * 0.6  // 420ms, or even faster if many queued
          if (samePriorityCount > 5) {
            requiredDelay = this.minDelayBetweenRequests * 0.4  // 280ms when many queued
          }
        }
      } else if (request.priority === RequestPriority.MEDIUM) {
        requiredDelay = this.minDelayBetweenRequests * 0.7  // 490ms for medium
        if (samePriorityCount > 5 && !hasHighPriority) {
          requiredDelay = this.minDelayBetweenRequests * 0.5  // 350ms when many queued
        }
      }

      const timeSinceLastRequest = now - this.lastRequestTime
      if (timeSinceLastRequest < requiredDelay) {
        await this.delay(requiredDelay - timeSinceLastRequest)
      }

      try {
        const response = await request.apiCall()
        
        // Update rate limit from response headers if available
        const remaining = response.headers?.['x-ratelimit-remaining']
        const reset = response.headers?.['x-ratelimit-reset']
        if (remaining !== undefined) {
          this.rateLimitRemaining = parseInt(remaining, 10)
        }
        if (reset) {
          this.rateLimitReset = parseInt(reset, 10)
        } else {
          // Decrement remaining if header not available
          this.rateLimitRemaining = Math.max(0, this.rateLimitRemaining - 1)
        }

        this.lastRequestTime = Date.now()
        request.resolve(response)
      } catch (error: any) {
        if (error.response?.status === 429) {
          // Rate limited - handle retry with backoff
          const retryAfter = error.response.headers?.['retry-after']
          const waitTime = retryAfter 
            ? parseInt(retryAfter, 10) * 1000 
            : Math.pow(2, request.retries) * 1000

          if (request.retries < request.maxRetries) {
            request.retries++
            console.log(`Rate limited, retrying request ${request.id} (attempt ${request.retries}/${request.maxRetries}) after ${waitTime}ms`)
            
            // Update rate limit state
            this.rateLimitRemaining = 0
            const resetHeader = error.response.headers?.['x-ratelimit-reset']
            if (resetHeader) {
              this.rateLimitReset = parseInt(resetHeader, 10)
            } else {
              this.rateLimitReset = Date.now() + waitTime
            }

            await this.delay(waitTime)
            
            // Re-queue with higher priority if it's a high priority request
            const newPriority = request.priority === RequestPriority.HIGH 
              ? RequestPriority.HIGH 
              : request.priority
            this.queue.unshift({ ...request, priority: newPriority })
          } else {
            console.error(`Max retries reached for request ${request.id}, rejecting`)
            request.reject(error)
          }
        } else {
          // Non-rate-limit error, reject immediately
          request.reject(error)
        }
      }
    }

    this.processing = false
  }

  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms))
  }

  async enqueue<T>(
    apiCall: () => Promise<T>,
    priority: RequestPriority = RequestPriority.MEDIUM,
    maxRetries: number = 3
  ): Promise<T> {
    return new Promise((resolve, reject) => {
      const request: QueuedRequest = {
        id: `req_${Date.now()}_${Math.random()}`,
        priority,
        apiCall,
        resolve,
        reject,
        retries: 0,
        maxRetries
      }

      this.queue.push(request)
      this.processQueue()
    })
  }

  // Get current queue status
  getQueueStatus() {
    return {
      queueLength: this.queue.length,
      rateLimitRemaining: this.rateLimitRemaining,
      rateLimitReset: this.rateLimitReset,
      processing: this.processing
    }
  }
}

// Singleton instance
export const apiQueue = new ApiQueue()

// Convenience function for making prioritized API requests
export async function prioritizedRequest<T>(
  apiCall: () => Promise<T>,
  priority: RequestPriority = RequestPriority.MEDIUM
): Promise<T> {
  return apiQueue.enqueue(apiCall, priority)
}

