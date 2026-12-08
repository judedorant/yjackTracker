export type Stock = { id: number; serial_number: string | null; brand: string | null; ntlogin: string | null; assigned_ntlogin: string | null; assigned_name: string | null; status_id: number | null; status: string | null; created_at: string | null; updated_at: string | null; log_id?: number | null; employee_number?: string | null }
export type AdfDetails = {
  reference: string
  employee: string
  employeeId: string
  startDate: string
  cents: number
  payouts: number
}

export type AdfRecord = { id: string; stock: Pick<Stock, 'serial_number' | 'brand' | 'status'>; personnel: string; details: AdfDetails; processedAt?: string | null; balanceCents?: number }
export type StockData = {
  summary: { total: number; with_ntlogin: number; brands: number }
  statuses: { status: string; total: number }[]
  inventory: { data: Stock[]; total: number; current_page: number; last_page: number; from: number | null; to: number | null }
}

export type YjackLog = {
  id: number
  stock_id: number
  serial_number: string | null
  brand: string | null
  ntlogin: string | null
  user_name: string | null
  employee_number: string | null
  location: string | null
  department: string | null
  remarks: string | null
  released_by: string | null
  status: string | null
  created_at: string | null
}

export type LogData = {
  logs: { data: YjackLog[]; total: number; current_page: number; last_page: number; from: number | null; to: number | null }
}
