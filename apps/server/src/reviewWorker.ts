import { parentPort } from 'node:worker_threads'
import { analyzeDraw } from '@thodjod/game-engine/review'
import type { DrawSnapshot } from '@thodjod/shared'

parentPort!.on('message', ({ id, draws }: { id: number; draws: DrawSnapshot[] }) => {
  try {
    const turns = draws.map(analyzeDraw).filter((t) => t !== null)
    parentPort!.postMessage({ id, turns })
  } catch (error) {
    console.error('Miss review failed', error)
    parentPort!.postMessage({ id })
  }
})
