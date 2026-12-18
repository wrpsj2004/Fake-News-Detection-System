import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // ส่งคำขอ /api ไปที่ FastAPI (uvicorn backend.api:app) ระหว่างพัฒนา
    proxy: {
      '/api': 'http://127.0.0.1:8000',
    },
  },
})
