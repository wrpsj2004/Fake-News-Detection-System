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
    throw new ApiError('เชื่อมต่อระบบไม่ได้ ตรวจอินเทอร์เน็ตแล้วลองอีกครั้ง')
  }

  if (response.status === 422) {
    throw new ApiError('หัวข้อข่าวต้องยาวไม่เกิน 300 ตัวอักษร')
  }
  if (!response.ok) {
    throw new ApiError(
      response.status >= 500
        ? 'ระบบไม่พร้อมใช้งานชั่วคราว ลองอีกครั้งในอีกสักครู่'
        : `ตรวจไม่สำเร็จ (รหัส ${response.status}) ลองอีกครั้ง`,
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
