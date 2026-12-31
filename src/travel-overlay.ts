export class TravelOverlay {
  private element = document.getElementById('travel-overlay')!
  private status = this.element.querySelector<HTMLElement>('#travel-status')!
  private progress = this.element.querySelector('progress')!
  private frame = this.element.querySelector('canvas')!
  private retry = this.element.querySelector<HTMLButtonElement>('[data-action="travel-retry"]')!
  private stay = this.element.querySelector<HTMLButtonElement>('[data-action="travel-stay"]')!

  show(name: string) {
    this.element.hidden = false
    this.status.textContent = `Загружаем «${name}»…`
    this.progress.hidden = false
    this.progress.value = 0
    this.retry.hidden = true
    this.stay.hidden = false
    this.status.focus({ preventScroll: true })
  }

  updateProgress(value: number) {
    this.progress.value = value
  }

  showError(name: string) {
    this.status.textContent = `Не удалось загрузить «${name}».`
    this.progress.hidden = true
    this.retry.hidden = false
    this.retry.focus({ preventScroll: true })
  }

  holdFrame(canvas: HTMLCanvasElement) {
    this.progress.value = 1
    this.stay.hidden = true
    this.frame.width = canvas.width
    this.frame.height = canvas.height
    const context = this.frame.getContext('2d')
    if (context) {
      context.drawImage(canvas, 0, 0)
      this.frame.hidden = false
    }
  }

  hide() {
    this.element.hidden = true
    this.frame.hidden = true
    this.frame.width = 0
    this.frame.height = 0
  }
}
