// Language data that is read by the item (patch 0962): locales far apart in the package, from two threads at once.
const { Worker, isMainThread, parentPort } = require('worker_threads')
const all = () => [
  new Intl.DateTimeFormat('ja', { dateStyle: 'full', timeZone: 'UTC' }).format(0), new Date(0).toLocaleString('en-US', { timeZone: 'Asia/Tokyo' }),
  new Intl.NumberFormat('de', { style: 'currency', currency: 'EUR' }).format(1234.5), new Intl.PluralRules('ar').select(3), new Intl.ListFormat('zu').format(['a', 'b', 'c']),
  new Intl.DisplayNames('zh', { type: 'region' }).of('IT'), 'ı'.toLocaleUpperCase('tr'), ['z', 'ä', 'a'].sort(new Intl.Collator('sv').compare).join(), ['z', 'ä', 'a'].sort(new Intl.Collator('de').compare).join(),
  [...new Intl.Segmenter('th', { granularity: 'word' }).segment('สวัสดีครับ')].map((one) => one.segment).join('|'), new TextDecoder('shift_jis').decode(Uint8Array.of(0x82, 0xa0)), new Intl.RelativeTimeFormat('ru').format(-3, 'day'),
  Intl.supportedValuesOf('currency').length > 100, 'é'.normalize('NFD').length
].join(' ; ')
if (isMainThread) {
  const worker = new Worker(__filename)
  worker.once('message', (theirs) => { const ours = all(); console.log(ours); console.log(ours === theirs) })
} else parentPort.postMessage(all())
