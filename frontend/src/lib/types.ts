// ต้องตรงกับ schema ใน api.py

export type Label = 'ข่าวปลอม' | 'ข่าวจริง'

export type ConfidenceLevel = 'high' | 'medium' | 'low'

export type FactCheckVerdict = Label | 'ข่าวบิดเบือน'

/** A headline the Anti-Fake News Center has already fact-checked (evidence.py). */
export interface FactCheck {
  title: string
  verdict: FactCheckVerdict
  date: string | null
  link: string
  similarity: number
}

/** weight > 0 pushes towards fake, < 0 towards real, null for whitespace. */
export interface WordWeight {
  text: string
  weight: number | null
}

export interface PredictResult {
  title: string
  result: Label
  confidence: number
  confidence_level: ConfidenceLevel
  fake_probability: number
  real_probability: number
  processed_text: string
  similar: FactCheck[]
  evidence_conflict: boolean
}

export interface HistoryItem {
  id: number
  title: string
  result: Label
  confidence: number
  fake_probability: number
  real_probability: number
  created_at: string
}

export interface Stats {
  total: number
  real: number
  fake: number
}

export interface ModelInfo {
  model: string
  accuracy: number
  device: string
  max_input_chars: number
  low_confidence: number
  high_confidence: number
  fact_checks: number
  min_similarity: number
  strong_similarity: number
  very_similar: number
}
