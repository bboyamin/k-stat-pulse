import type { IncomingMessage, ServerResponse } from 'node:http'
import { handleKosis } from '../server/handlers/router.js'

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  try {
    await handleKosis(req, res)
  } catch (err) {
    res.statusCode = 500
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.end(
      JSON.stringify({
        status: 'error',
        data: null,
        message: 'KOSIS 서버 함수 처리 중 오류가 발생했습니다.',
        errorDetail: err instanceof Error ? err.message : String(err),
      }),
    )
  }
}
