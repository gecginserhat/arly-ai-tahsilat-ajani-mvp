/** Basit CSV dışa aktarma (Excel'in Türkçe ayarlarıyla uyumlu: ; ayraç, UTF-8 BOM) */
export function toCSV(rows: (string | number)[][]): string {
  const esc = (v: string | number) => {
    const s = typeof v === 'number' ? v.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: false }) : v
    return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  return rows.map((r) => r.map(esc).join(';')).join('\r\n')
}

export function downloadCSV(filename: string, rows: (string | number)[][]) {
  const blob = new Blob(['\ufeff' + toCSV(rows)], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
