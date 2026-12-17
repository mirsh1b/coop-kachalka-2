const veil = document.querySelector<HTMLElement>('#veil')!
const hint = document.querySelector<HTMLElement>('#hint')!
const button = document.querySelector<HTMLButtonElement>('#reload')!
button.onclick = () => window.location.reload()
let hideTimer:number|undefined

export function show(label:string) {
  window.clearTimeout(hideTimer)
  button.hidden = true
  hint.textContent = label
  veil.hidden = false
  veil.classList.remove('out')
}
export function ready() {
  veil.classList.add('out')
  window.clearTimeout(hideTimer)
  hideTimer = window.setTimeout(() => { veil.hidden = true }, 340)
}
export function fail(message:string) {
  show(message)
  button.hidden = false
}
