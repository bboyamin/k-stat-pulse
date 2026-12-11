import type { IncomingMessage, ServerResponse } from 'node:http'
import { handleKosis } from '../server/handlers/router.ts'

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  await handleKosis(req, res)
}
