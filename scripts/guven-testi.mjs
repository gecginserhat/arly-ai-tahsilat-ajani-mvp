/**
 * Derlenmiş uygulamayı gerçek tarayıcıda dener: dışarıya veri çıkabiliyor mu, yedek başka cihazda açılıyor mu?
 * Playwright projeye eklenmedi; makinede kuruluysa çalışır: npm run build && node scripts/guven-testi.mjs
 */
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { extname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const { chromium } = createRequire(import.meta.url)('playwright')
const dist = fileURLToPath(new URL('../dist', import.meta.url))
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' }
const listen = (handler) => new Promise((done) => { const s = createServer(handler).listen(0, '127.0.0.1', () => done(s)) })
const url = (s) => `http://127.0.0.1:${s.address().port}`

// "Dışarısı": kendisine ulaşan her isteği yazar
const hits = []
const outside = await listen((req, res) => { hits.push(req.url.split('?')[0].slice(1)); res.writeHead(200, { 'access-control-allow-origin': '*' }).end() })
outside.on('upgrade', (req, socket) => { hits.push(req.url.slice(1)); socket.destroy() })
const serve = (withPolicy) => listen(async (req, res) => {
  const path = req.url === '/' ? '/index.html' : req.url.split('?')[0]
  try {
    let body = await readFile(join(dist, path))
    if (path === '/index.html' && !withPolicy) body = body.toString().replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/, '')
    res.writeHead(200, { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream' }).end(body)
  } catch { res.writeHead(404).end() }
})
const [locked, unlocked] = await Promise.all([serve(true), serve(false)])
const browser = await chromium.launch()
const problems = []
const check = (name, ok, extra = '') => { console.log(`${ok ? 'GEÇTİ' : 'KALDI'}  ${name}${extra && `: ${extra}`}`); if (!ok) problems.push(name) }

const TRIES = ['fetch', 'xhr', 'beacon', 'resim', 'betik', 'stil', 'font', 'cerceve', 'form', 'websocket', 'eventsource', 'video']
async function leak(site) {
  hits.length = 0
  const page = await browser.newPage()
  await page.goto(url(site))
  await page.evaluate((out) => {
    const safe = (f) => { try { f() } catch { /* engellendi */ } }
    const add = (tag, set) => safe(() => { const e = document.createElement(tag); Object.assign(e, set); document.body.append(e); return e })
    safe(() => fetch(`${out}/fetch?veri=1`, { mode: 'no-cors' }).catch(() => 0))
    safe(() => { const x = new XMLHttpRequest(); x.open('GET', `${out}/xhr`); x.send() })
    safe(() => navigator.sendBeacon(`${out}/beacon`, 'veri'))
    add('img', { src: `${out}/resim` })
    add('script', { src: `${out}/betik` })
    add('link', { rel: 'stylesheet', href: `${out}/stil` })
    safe(() => new FontFace('x', `url(${out}/font)`).load().catch(() => 0))
    add('iframe', { src: `${out}/cerceve` })
    add('iframe', { name: 'hedef' })
    add('form', { action: `${out}/form`, method: 'post', target: 'hedef', id: 'f' })
    safe(() => document.getElementById('f').submit())
    safe(() => new WebSocket(`${out.replace('http', 'ws')}/websocket`))
    safe(() => new EventSource(`${out}/eventsource`))
    add('video', { src: `${out}/video`, preload: 'auto' })
  }, url(outside))
  await page.waitForTimeout(1500)
  await page.close()
  return TRIES.filter((t) => hits.includes(t))
}

const open = await leak(unlocked)
check('Kural olmadan denemeler dışarı ulaşıyor (test gerçekten ölçüyor)', open.length === TRIES.length, `${open.length}/${TRIES.length} ${TRIES.filter((t) => !open.includes(t)).join(',')}`)
const closed = await leak(locked)
check('Kural varken hiçbiri ulaşmıyor', closed.length === 0, `${closed.length}/${TRIES.length} ${closed.join(',')}`)

// Kullanım boyunca: istek, politika ihlali, hata
const phone = async () => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } })
  const page = await context.newPage()
  page.setDefaultTimeout(8000)
  page.on('request', (r) => { if (!r.url().startsWith(url(locked)) && !r.url().startsWith('blob:')) problems.push(`dış istek ${r.url()}`) })
  page.on('console', (m) => { if (m.type() === 'error') problems.push(`konsol ${m.text()}`) })
  page.on('pageerror', (e) => problems.push(`hata ${e.message}`))
  await page.goto(url(locked))
  return page
}
const saved = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('arly-pilot')).state)
const shot = (page, name) => process.env.SHOTS && page.screenshot({ path: `${process.env.SHOTS}/e-${name}.png`, fullPage: true })
const visible = (l) => l.waitFor({ timeout: 3000 }).then(() => true, () => false)
const tab = (page, name) => page.locator('nav').getByText(name).click()

const a = await phone()
await visible(a.locator('h1', { hasText: 'Bugün kimi' }))
await shot(a, 'acilis')
await a.getByText('Örnek listeyle dene').click()
await tab(a, 'Liste yükle')
await a.locator('.samples summary').click()
await a.getByText('Üstte rapor başlığı').click()
await a.getByText('Satırları kontrol et').click()
await a.getByText('Listeyi onayla').click()
await a.getByText('Tamam', { exact: true }).click()
check('Excel dosyası kural varken okunuyor', (await saved(a)).invoices.length > 0)
check('İlk yüklemeden sonra yedek hatırlatılıyor', await visible(a.locator('.remind')))
await shot(a, 'hatirlat')
await a.locator('.who').first().click()
await a.getByText('Cevabını işaretle').click()
await a.locator('textarea').fill('yarın öderim')
await a.getByText('Sözü kaydet').click()
await a.locator('.undo').getByText('Kapat').click()
await tab(a, 'Müşteriler')
await a.locator('.row').first().click()
await a.getByPlaceholder('Örneğin').fill('Muhasebeci salı günü orada & "ğüşiöç"')
await a.getByText('Notu kaydet').click()
await tab(a, 'Bugün')
const [file] = await Promise.all([a.waitForEvent('download'), a.getByText('Yedek al', { exact: true }).click()])
const path = await file.path()
await shot(a, 'indi')
check('Onaylanmadan yedek alınmış sayılmıyor', (await saved(a)).backup.at === '')
await a.getByText('Evet, indi').click()
await a.locator('.remind').waitFor({ state: 'detached' })
check('Yedekten sonra hatırlatma kalkıyor', true, file.suggestedFilename())
await tab(a, 'Ayarlar')
await visible(a.locator('h1', { hasText: 'Ayarlar' }))
await shot(a, 'ayarlar')

const b = await phone()
await b.getByText('Yedekten geri yükle').click()
await b.getByLabel('Yedek dosyası').setInputFiles({ name: 'bozuk.json', mimeType: 'application/json', buffer: (await readFile(path)).subarray(0, 300) })
check('Yarım yedek reddediliyor', await visible(b.getByText('yarım kalmış')))
await b.getByLabel('Yedek dosyası').setInputFiles(path)
await b.getByText('Geri yükle', { exact: true }).click()
await b.reload()
const [{ backup: _a, ...first }, { backup: _b, ...second }] = [await saved(a), await saved(b)]
check('Başka cihazda geri yüklenen veri birebir aynı', JSON.stringify(first) === JSON.stringify(second), `${second.customers.length} müşteri, ${second.invoices.length} fatura, ${second.promises.length} söz`)
await tab(b, 'Bugün')
check('Geri yükledikten sonra liste çalışıyor', await visible(b.locator('h1', { hasText: /^Bugün \d+ müşteri/ })))

await b.clock.setFixedTime(new Date(Date.now() + 7 * 86_400_000))
await b.reload()
check('Bir hafta sonra yeniden hatırlatıyor', await visible(b.locator('.remind')), await b.locator('.remind p').first().innerText())
await b.getByText('Yarın hatırlat').click()
await b.locator('.remind').waitFor({ state: 'detached' })
check('Kullanım boyunca dış istek, kural ihlali ya da hata yok', !problems.length, problems.join(' | '))

await browser.close()
for (const s of [outside, locked, unlocked]) { s.closeAllConnections(); s.close() }
process.exitCode = problems.length ? 1 : 0
