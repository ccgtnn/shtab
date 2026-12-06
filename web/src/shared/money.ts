// Decimal strings preserve all bigint kopecks; no floating-point rubles.
const maxKopecks = 9223372036854775807n
export function parseKopecks(input: string): string {
  const text = input.trim()
  if (!/^(?:\d+|\d{1,3}(?:[ \u00a0\u202f]+\d{3})+)(?:[,.]\d{1,2})?$/.test(text)) {
    throw new Error('Введите неотрицательную сумму, не более двух знаков после запятой.')
  }
  const [whole = '', fraction = ''] = text.replace(/[ \u00a0\u202f]/g, '').split(/[,.]/)
  const value = BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0'))
  if (value > maxKopecks) throw new Error('Слишком большая сумма.')
  return value.toString()
}
export function formatKopecks(value: string): string {
  const cents = BigInt(value)
  const absolute = cents < 0n ? -cents : cents
  const rubles = (absolute / 100n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ')
  return `${cents < 0n ? '−' : ''}${rubles},${(absolute % 100n).toString().padStart(2, '0')} ₽`
}
