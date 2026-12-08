export type QrIdRecord = {
  id: number
  user_id: number
  emp_name: string | null
  employee_number: string | null
  section: string | null
  status: string | null
  active: boolean
  picture_uploaded: number
  signature_uploaded: number
  qr_uploaded: number
}

export type QrIdData = {
  summary: { total: number; active: number; inactive: number; sections: number }
  statuses: { status: string; total: number }[]
  sections: string[]
  records: { data: QrIdRecord[]; total: number; current_page: number; last_page: number; from: number | null; to: number | null }
}
