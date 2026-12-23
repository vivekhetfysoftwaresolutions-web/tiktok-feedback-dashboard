import { createContext, useContext } from 'react'
import type { Dataset, Settings } from './types'
import type { Filters } from './metrics'
import type { QFilters } from './quality'
export interface App { data: Dataset; settings: Settings; f: Filters; setF: (p: Partial<Filters>) => void; q: QFilters; setQ: (p: Partial<QFilters>) => void; canWrite: boolean; openUpload: () => void; openChecks: () => void; saveSettings: (s: Settings) => void }
export const Ctx = createContext<App>(null as any)
export const useApp = () => useContext(Ctx)
