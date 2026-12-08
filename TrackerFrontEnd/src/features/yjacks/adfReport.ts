import type { AdfRecord } from './types'

function excelDate(value: string | null | undefined) {
  if (!value) return null
  const date = new Date(value.replace(' ', 'T') + 'Z')
  return Number.isNaN(date.getTime()) ? null : date
}

export async function createAdfReport(records: AdfRecord[]) {
  const { default: ExcelJS } = await import('exceljs')
  const workbook = new ExcelJS.Workbook()
  const sheet = workbook.addWorksheet('Authority to Deduct', { views: [{ state: 'frozen', ySplit: 1 }] })
  const headers = ['Employee Number', 'Name', 'Serial Number', 'Processed Date', 'Amount', 'Deduction', 'Payperiod', 'Type', 'Category', 'Reference']
  const widths = [22, 32, 24, 24, 16, 20, 23, 14, 16, 24]
  sheet.columns = headers.map((header, index) => ({ header, width: widths[index] }))
  for (const { details, stock, processedAt } of records) {
    sheet.addRow([
      details.employeeId, details.employee, stock.serial_number ?? '',
      excelDate(processedAt), details.cents / 100,
      details.payouts === 1 ? 'Full' : `Installment (${details.payouts})`,
      excelDate(details.startDate), 'Y-jack', stock.status ?? '', details.reference,
    ])
  }
  sheet.getColumn(4).numFmt = 'yyyy-mm-dd hh:mm:ss'
  sheet.getColumn(5).numFmt = '#,##0.00'
  sheet.getColumn(7).numFmt = 'mmmm dd, yyyy'
  const header = sheet.getRow(1)
  header.height = 22
  header.font = { bold: true, color: { argb: 'FFFFFFFF' } }
  header.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF285F4D' } }
  sheet.autoFilter = `A1:J${sheet.rowCount}`
  return workbook.xlsx.writeBuffer()
}
