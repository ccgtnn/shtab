export function leaveForOAuth(value: string): void {
  const url = new URL(value)
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
  if ((url.protocol !== 'https:' && !(local && url.protocol === 'http:')) || url.username || url.password) {
    throw new Error('Сервер вернул небезопасный адрес возврата. Начните подключение заново.')
  }
  window.location.replace(url.href)
}
