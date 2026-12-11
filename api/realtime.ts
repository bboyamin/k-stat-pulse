import type { IncomingMessage, ServerResponse } from 'node:http'
import { handleRealtime } from '../server/handlers/router.js'

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  try {
    await handleRealtime(req, res)
  } catch (err) {
    res.statusCode = 500
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.end(
      JSON.stringify({
        status: 'error',
        message: '실시간 API 서버 함수 오류',
        errorDetail: err instanceof Error ? err.message : String(err),
      }),
    )
  }
}
