// Wait until the FastAPI backend answers, so Vite does not start proxying
// /api requests while the model is still loading. Used by `npm run dev:all`.
const URL = 'http://127.0.0.1:8000/api/info'
const TIMEOUT_MS = 180_000

const start = Date.now()
console.log('Waiting for the API (loading the model)...')

while (Date.now() - start < TIMEOUT_MS) {
  try {
    if ((await fetch(URL)).ok) {
      console.log(`API ready after ${((Date.now() - start) / 1000).toFixed(1)}s`)
      process.exit(0)
    }
  } catch {
    // not up yet
  }
  await new Promise((resolve) => setTimeout(resolve, 500))
}

console.error(`API did not respond at ${URL} within ${TIMEOUT_MS / 1000}s`)
process.exit(1)
