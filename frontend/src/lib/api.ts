import type { HistoryItem, ModelInfo, PredictResult, Stats, WordWeight } from './types'

export class ApiError extends Error {}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response
  try {
    response = await fetch(path, {
      ...init,
      headers: { 'Content-Type': 'application/json', ...init?.headers },
    })
  } catch {
    throw new ApiError('เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ ตรวจสอบว่ารัน uvicorn api:app แล้ว')
  }

  if (response.status === 422) {
    throw new ApiError('ข้อมูลไม่ถูกต้อง หัวข้อข่าวต้องยาว 1–300 ตัวอักษร')
  }
  if (!response.ok) {
    throw new ApiError(
      response.status >= 500
        ? 'เซิร์ฟเวอร์ไม่ตอบสนอง ตรวจสอบว่ารัน uvicorn api:app แล้ว'
        : `เกิดข้อผิดพลาด (${response.status})`,
    )
  }
  return response.json() as Promise<T>
}

export const api = {
  info: () => request<ModelInfo>('/api/info'),
  stats: () => request<Stats>('/api/stats'),
  history: (limit = 100) => request<HistoryItem[]>(`/api/history?limit=${limit}`),
  predict: (title: string) =>
    request<PredictResult>('/api/predict', {
      method: 'POST',
      body: JSON.stringify({ title }),
    }),
  explain: (title: string) =>
    request<{ words: WordWeight[] }>('/api/explain', {
      method: 'POST',
      body: JSON.stringify({ title }),
    }).then((response) => response.words),
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'เกิดข้อผิดพลาดที่ไม่คาดคิด'
}
