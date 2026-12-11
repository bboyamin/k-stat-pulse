import type { IncomingMessage, ServerResponse } from 'node:http'
import { handleRealtime } from '../server/handlers/router.ts'

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  await handleRealtime(req, res)
}
