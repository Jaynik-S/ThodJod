import { Worker } from 'node:worker_threads'
import type { DrawSnapshot, MissTurn } from '@thodjod/shared'

// One worker bounds concurrency. Finished hands have immutable draw lists,
// so repeat viewers share both the in-flight job and its result until expiry.
export class Reviews {
  private worker?: Worker
  private next = 0
  private pending = new Map<number, (turns?: MissTurn[]) => void>()
  private cache = new WeakMap<DrawSnapshot[], Promise<MissTurn[]>>()
  analyze(draws: DrawSnapshot[]) {
    if (!draws.length) return Promise.resolve([])
    const cached = this.cache.get(draws)
    if (cached) return cached
    if (!this.worker) {
      const worker = new Worker(new URL('./reviewWorker.mjs', import.meta.url))
      this.worker = worker
      worker.on('message', ({ id, turns }) => this.pending.get(id)?.(turns))
      worker.on('error', (error) => console.error('Review worker failed', error))
      worker.on('exit', () => {
        this.worker = undefined
        for (const done of this.pending.values()) done()
      })
    }
    const id = this.next++
    const job = new Promise<MissTurn[]>((resolve, reject) => {
      this.pending.set(id, (turns) => {
        this.pending.delete(id)
        if (turns) resolve(turns)
        else {
          this.cache.delete(draws)
          reject(new Error('Analysis unavailable.'))
        }
      })
      this.worker!.postMessage({ id, draws })
    })
    this.cache.set(draws, job)
    return job
  }
  async close() {
    await this.worker?.terminate()
  }
}
