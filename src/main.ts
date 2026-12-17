import { gameContext } from './core/graphics'
import { fail, show } from './core/veil'

async function boot() {
  const view = document.querySelector<HTMLCanvasElement>('#game')!
  const ui = document.querySelector<HTMLElement>('#ui')!
  const context = gameContext(view)
  if (!context) {
    throw new Error('Включите аппаратное ускорение и откройте игру в браузере с WebGL 2.')
  }
  show('Настраиваем тренажёры…')
  const { start } = await import('./core/game')
  const close = start(view, ui, context)
  if (import.meta.hot) import.meta.hot.dispose(close)
  window.addEventListener('pagehide', event => { if (!event.persisted) close() })
}
void boot().catch(err => {
  console.error(err)
  fail(err instanceof Error && err.message.startsWith('Включите') ? err.message :
    'Не удалось открыть игру. Проверьте соединение и повторите загрузку.')
})
