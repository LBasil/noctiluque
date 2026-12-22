import { fileURLToPath } from 'node:url'
import { createApp } from './app'

const app = createApp({
  origins: process.env.ALLOWED_ORIGINS,
  staticDir: process.env.STATIC_DIR ?? fileURLToPath(new URL('../../client/dist', import.meta.url)),
})
const port = Number(process.env.PORT ?? 3001)
app.http.listen(port, () => console.log(`Noctiluque : serveur prêt sur le port ${port}`))
for (const sig of ['SIGINT', 'SIGTERM'] as const) process.on(sig, () => void app.close().then(() => process.exit(0)))
