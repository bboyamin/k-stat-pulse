import type { IncomingMessage, ServerResponse } from 'node:http'
import { handleHealth } from '../server/handlers/router.js'

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  try {
    await handleHealth(req, res)
  } catch (err) {
    res.statusCode = 500
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.end(
      JSON.stringify({
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      }),
    )
  }
}
