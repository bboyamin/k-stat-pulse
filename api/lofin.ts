import type { IncomingMessage, ServerResponse } from 'node:http'
import { handleLofin } from '../server/handlers/router.ts'

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  await handleLofin(req, res)
}
