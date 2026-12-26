// Development entry. The production build bundles reviewWorker.ts directly.
import { tsImport } from 'tsx/esm/api'
await tsImport('./reviewWorker.ts', import.meta.url)
