import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import { toast } from '@/components/liquid-glass/glass-toast'
import App from './App'
import './index.css'

registerSW({
  immediate: true,
  onOfflineReady() {
    toast.success('오프라인 PWA 준비 완료', {
      description: '홈 화면에 설치하고 오프라인 포켓북을 이용하실 수 있습니다.',
    })
  },
  onNeedRefresh() {
    toast('새 버전이 준비되었습니다', {
      description: '페이지를 새로고침하면 최신 기능과 행정경계가 적용됩니다.',
    })
  },
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
