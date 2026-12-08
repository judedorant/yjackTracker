import { readSheet } from 'read-excel-file/browser'

export function parsePaymentRows(sheet: unknown[][]) {
  const [header = [], ...rows] = sheet
  const normalize = (value: unknown) => String(value ?? '').trim().toLowerCase().replace(/[^a-z0-9]/g, '')
  const keys = header.map(normalize)
  const employee = keys.indexOf('employeenumber')
  const serial = keys.indexOf('serialnumber')
  const amount = keys.indexOf('amount')
  const period = keys.indexOf('payperiod')
  const category = keys.indexOf('category')
  const processed = keys.indexOf('processeddate')
  const reference = keys.includes('reference') ? keys.indexOf('reference') : keys.indexOf('controlnumber')
  if ([employee, serial, amount, period, reference].includes(-1)) {
    throw new Error('The sheet needs Employee Number, Serial Number, Amount, Payperiod, and Reference (or Control Number).')
  }
  const payments = rows.flatMap((cells, index) => {
    const row = index + 2
    const text = (column: number) => String(cells[column] ?? '').trim()
    if (cells.every(cell => cell == null || cell === '')) return []
    if (category >= 0 && !['paid', 'lost', 'defective'].includes(normalize(cells[category]))) {
      throw new Error(`Excel row ${row} must have Category set to Paid, Lost, or Defective.`)
    }
    const value = text(amount).replace(/^(?:PHP\s*|₱)/i, '').replace(/,/g, '').trim()
    const cents = /^-?\d+(?:\.\d{1,2})?$/.test(value) ? Math.round(Math.abs(Number(value)) * 100) : 0
    const rawDate = cells[period]
    const dateText = text(period)
    const iso = /^\d{4}-\d{2}-\d{2}$/.test(dateText)
    const date = rawDate instanceof Date ? rawDate
      : iso ? new Date(dateText + 'T00:00:00Z')
      : /^[a-z]+ \d{1,2}, \d{4}$/i.test(dateText) ? new Date(dateText + ' UTC') : null
    const payperiod = date && !Number.isNaN(date.getTime()) ? date.toISOString().slice(0, 10) : ''
    const rawProcessed = cells[processed]
    const processedAt = rawProcessed instanceof Date && !Number.isNaN(rawProcessed.getTime())
      ? new Date(Math.round(rawProcessed.getTime() / 1000) * 1000).toISOString().slice(0, 19).replace('T', ' ')
      : text(processed).replace('T', ' ')
    if (!text(employee) || !text(serial) || !payperiod || (iso && payperiod !== dateText) || !cents || cents > 9999999999) {
      throw new Error(`Excel row ${row} needs an employee number, serial, valid pay period, and nonzero amount.`)
    }
    if (!text(reference) && !/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(processedAt)) {
      throw new Error(`Excel row ${row} needs the original Processed Date when Reference is blank.`)
    }
    return [{ row, employeeId: text(employee), serial: text(serial), reference: text(reference), processedAt: text(reference) ? null : processedAt, payperiod, cents }]
  })
  if (!payments.length || payments.length > 500) throw new Error('Upload a worksheet with 1 to 500 payment rows.')
  return payments
}

export async function readAdfPayments(file: File) {
  return parsePaymentRows(await readSheet(file))
}
