/**
 * Excel (.xlsx / .xls) dosyasını içe aktarma ekranının beklediği satır dizisine çevirir.
 * SheetJS yalnız Excel dosyası seçildiğinde yüklenir (ayrı paket parçası).
 * Hücreler ham değerleriyle okunur: tarih hücreleri Excel seri numarası,
 * tutarlar sayı olarak gelir; ikisini de içe aktarma motoru tanır.
 */
export async function readSpreadsheet(buf: ArrayBuffer): Promise<{ sheet: string; rows: string[][] }> {
  const XLSX = await import('xlsx')
  const wb = XLSX.read(buf, { type: 'array' })
  for (const name of wb.SheetNames) {
    const raw = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[name], { header: 1, raw: true, defval: '', blankrows: false })
    const rows = raw.map((r) => r.map((c) => (c === null || c === undefined ? '' : String(c).trim())))
    if (rows.length >= 2) return { sheet: name, rows }
  }
  return { sheet: wb.SheetNames[0] ?? '', rows: [] }
}
