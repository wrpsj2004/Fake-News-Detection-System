// Start the FastAPI backend (backend/api.py) with the project's virtual environment.
// Used by `npm run dev:api` and `npm run dev:all`.
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const python = join(
  root,
  '.venv',
  process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python',
)

if (!existsSync(python)) {
  console.error(`Python virtual environment not found: ${python}`)
  console.error('Create it first (see README "Getting started").')
  process.exit(1)
}

const child = spawn(
  python,
  ['-m', 'uvicorn', 'backend.api:app', '--reload', '--host', '127.0.0.1', '--port', '8000'],
  { cwd: root, stdio: 'inherit', env: { ...process.env, PYTHONIOENCODING: 'utf-8' } },
)

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => child.kill(signal))
}
child.on('exit', (code) => process.exit(code ?? 0))
