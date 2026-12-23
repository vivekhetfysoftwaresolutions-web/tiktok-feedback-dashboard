/** Every record keeps the file and Excel row it came from, and its original labels. */
export interface PlatformRow { y: number; w: number; p: string; c: number | null; v: number | null; d: number | null; file: string; row: number }
export interface FeedbackRow { y: number; w: number; o: string; s: string; f: string; r: string; x: string; num?: 1; file: string; row: number }
export interface QualityRow { y: number; w: number; s: string; p: string; n: number; file: string; sheet: string; row: number }
export interface QualityPivot { y: number; w: number; total: number | null; items: [string, number][]; file: string; sheet: string }
export interface FileLog { name: string; at: string; year: number; note: string; rejected: { sheet: string; row: number; why: string }[] }
export interface Dataset { platform: PlatformRow[]; feedback: FeedbackRow[]; quality: QualityRow[]; pivots: QualityPivot[]; files: FileLog[] }
export interface Settings { aliases: Record<string, string>; rate: number; rise: number }
export const emptyDataset = (): Dataset => ({ platform: [], feedback: [], quality: [], pivots: [], files: [] })
export const defaultSettings = (): Settings => ({ aliases: {}, rate: 0.005, rise: 0.001 })
export type Section = 'platform' | 'feedback' | 'quality' | 'pivots'
export const sectionName: Record<Section, string> = { platform: 'Platform rates', feedback: 'Feedback records', quality: 'Quality product rows', pivots: 'Quality pivot totals' }
