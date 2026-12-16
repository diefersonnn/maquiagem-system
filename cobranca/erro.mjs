/** Erro com uma mensagem que pode aparecer para quem usa o app. */
export class UserError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}
