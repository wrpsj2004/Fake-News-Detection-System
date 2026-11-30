// ต้องตรงกับ schema ใน api.py

export type Label = 'ข่าวปลอม' | 'ข่าวจริง'

export type ConfidenceLevel = 'high' | 'medium' | 'low'

export interface PredictResult {
  title: string
  result: Label
  confidence: number
  confidence_level: ConfidenceLevel
  fake_probability: number
  real_probability: number
  processed_text: string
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
}
