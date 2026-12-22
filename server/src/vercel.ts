import type { IncomingMessage, ServerResponse } from 'node:http'
import { serveApi } from './http'
import { storeFromEnv } from './store'

const store = storeFromEnv(process.env)
export default (req: IncomingMessage, res: ServerResponse) => serveApi(req, res, store)
