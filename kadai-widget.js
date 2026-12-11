// 課題しめきりウィジェット(Scriptable用)
// moodle+R の「カレンダーをエクスポートする」でコピーしたURLを、下の " " の間に貼ってください。
// このURLは自分専用の鍵のようなものなので、人に見せないでください。
const ICS_URL = "ここにURLを貼る"

// ウィジェットをタップしたときに開くページ(空ならmoodleのダッシュボードを自動で開きます)
const TAP_URL = ""

// 科目の色を自分で決めたいときは、ここに書きます(なくても自動で色分けされます)
// 左は科目名か、課題名に含まれる言葉。例: "マーケティング論": "#e64980",
const COURSE_COLORS = {
}

// ---- ここから下は変えなくて大丈夫です ----

const C = {
  bg: Color.dynamic(new Color("#ffd43b"), new Color("#2b2300")),
  ink: Color.dynamic(new Color("#1d1a12"), new Color("#f5f0e0")),
  sub: Color.dynamic(new Color("#5f5947"), new Color("#c9bf9c")),
  red: Color.dynamic(new Color("#c52416"), new Color("#ff8f7d")),
}
// 黄色の上でも読める濃い色と、ダークモード用の明るい色の組
const PALETTE = [
  ["#1f5fd1", "#7aa7ff"], ["#1b8a4b", "#6fd49a"], ["#7b3fc4", "#c49bff"], ["#0f7f86", "#5fd3d9"],
  ["#c2257a", "#ff8cc6"], ["#a35400", "#ffb366"], ["#2c3e8f", "#9aa8ff"], ["#5e7d00", "#c2e05a"],
]
let courseIndex = {}
function colorFor(t) {
  for (const k in COURSE_COLORS) {
    if (k && (t.course === k || (t.title || "").includes(k))) return new Color(COURSE_COLORS[k])
  }
  if (!t.course || !(t.course in courseIndex)) return C.sub
  const [l, d] = PALETTE[courseIndex[t.course] % PALETTE.length]
  return Color.dynamic(new Color(l), new Color(d))
}
function bar(stack, color, h) {
  const b = stack.addStack()
  b.size = new Size(5, h)
  b.cornerRadius = 2.5
  b.backgroundColor = color
  stack.addSpacer(7)
}

const fm = FileManager.local()
const CACHE = fm.joinPath(fm.documentsDirectory(), "kadai-cache.ics")

// --- parse start
function unesc(s) {
  return s.replace(/\\n/gi, " ").replace(/\\([,;\\])/g, "$1").trim()
}
function parseDate(v) {
  const m = v.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?/)
  if (!m) return null
  const [, y, mo, d, h, mi, s, z] = m
  if (h === undefined) return new Date(+y, +mo - 1, +d, 23, 59) // 日付だけなら、その日の23:59
  if (z) return new Date(Date.UTC(+y, +mo - 1, +d, +h, +mi, +(s || 0)))
  return new Date(+y, +mo - 1, +d, +h, +mi, +(s || 0))
}
function cleanTitle(t) {
  const c = t.replace(/(の)?提出期限(です)?$/, "").replace(/\s+is due$/i, "").replace(/^[「『](.*)[」』]$/, "$1").trim()
  return c || t
}
function parseICS(text) {
  const lines = text.replace(/\r\n?/g, "\n").replace(/\n[ \t]/g, "").split("\n")
  const out = []
  let ev = null
  for (const line of lines) {
    if (line === "BEGIN:VEVENT") { ev = {}; continue }
    if (line === "END:VEVENT") { if (ev && ev.due) out.push(ev); ev = null; continue }
    if (!ev) continue
    const i = line.indexOf(":")
    if (i < 0) continue
    const name = line.slice(0, i).split(";")[0].toUpperCase()
    const val = line.slice(i + 1)
    if (name === "SUMMARY") ev.title = cleanTitle(unesc(val))
    else if (name === "CATEGORIES") ev.course = unesc(val.split(/(?<!\\),/)[0])
    else if (name === "DTSTART") ev.due = parseDate(val)
  }
  return out
}
// --- parse end

function pad(n) { return String(n).padStart(2, "0") }
function fmt(d) { return `${d.getMonth() + 1}/${d.getDate()}(${"日月火水木金土"[d.getDay()]}) ${pad(d.getHours())}:${pad(d.getMinutes())}` }
function left(ms) {
  const m = Math.floor(ms / 60000)
  if (m < 60) return [m, "分"]
  if (m < 2880) return [Math.floor(m / 60), "時間"]
  return [Math.floor(m / 1440), "日"]
}
function leftText(ms) { const [n, u] = left(ms); return `あと${n}${u}` }

async function load() {
  let text = null, stale = false
  if (/^(https?|webcal):/i.test(ICS_URL.trim())) {
    try {
      const r = new Request(ICS_URL.trim().replace(/^webcal:/i, "https:"))
      r.timeoutInterval = 20
      text = await r.loadString()
      if (!text.includes("BEGIN:VCALENDAR")) throw new Error("not ics")
      fm.writeString(CACHE, text)
    } catch (e) { text = null }
  }
  if (!text && fm.fileExists(CACHE)) { text = fm.readString(CACHE); stale = true }
  return { text, stale }
}

// 「今すぐ更新」を押すとScriptableでこのスクリプトを動かし、最新の締切を読み込む
function refreshUrl() {
  return "scriptable:///run/" + encodeURIComponent(Script.name())
}

// タップ先: カレンダーURLと同じサーバーのダッシュボード(/my/)
function tapUrl() {
  if (/^https:\/\//i.test(TAP_URL.trim())) return TAP_URL.trim()
  const m = ICS_URL.trim().match(/^(?:https?|webcal):\/\/([^\/?#\s]+)(\/[^?#\s]*)?/i)
  if (!m) return null
  const p = (m[2] || "").match(/^(.*)\/calendar\/export_execute\.php$/i)
  const base = p ? p[1] : ""
  return `https://${m[1]}${base}/my/`
}

function txt(stack, s, size, color, bold, lines) {
  const t = stack.addText(s)
  t.font = bold ? Font.boldSystemFont(size) : Font.systemFont(size)
  t.textColor = color
  if (lines) t.lineLimit = lines
  return t
}

function build(tasks, msg, stale, fam) {
  const now = Date.now()
  const w = new ListWidget()
  w.refreshAfterDate = new Date(now + 10 * 60000)
  const tap = tapUrl()
  if (tap) w.url = tap
  const next = tasks[0]
  const acc = fam.startsWith("accessory")

  if (acc) {
    if (!next) { txt(w, msg || "締切なし", 13, Color.white(), true, 2); return w }
    const ms = next.due - now
    if (fam === "accessoryInline") {
      txt(w, `${next.title} ${leftText(ms)}`, 13, Color.white(), true, 1)
    } else if (fam === "accessoryCircular") {
      const [n, u] = left(ms)
      w.addAccessoryWidgetBackground = true
      const a = txt(w, String(n), 20, Color.white(), true, 1); a.centerAlignText()
      const b = txt(w, u, 10, Color.white(), false, 1); b.centerAlignText()
    } else {
      txt(w, leftText(ms), 15, Color.white(), true, 1)
      txt(w, next.title, 13, Color.white(), false, 1)
      txt(w, fmt(next.due), 12, Color.white(), false, 1)
    }
    return w
  }

  w.backgroundColor = C.bg
  w.setPadding(14, 14, 12, 14)
  if (!next) {
    txt(w, "課題しめきり", 12, C.sub, true)
    w.addSpacer()
    txt(w, msg || "これからの締切はありません", 15, C.ink, true, 3)
    w.addSpacer()
    return w
  }

  const ms = next.due - now
  const hot = ms < 86400000
  const head = w.addStack()
  head.centerAlignContent()
  txt(head, "次の締切まで", 12, C.sub, true, 1)
  if (fam !== "small") {
    head.addSpacer()
    const rb = head.addStack()
    rb.setPadding(3, 10, 3, 10)
    rb.cornerRadius = 11
    rb.borderWidth = 1.5
    rb.borderColor = C.ink
    rb.url = refreshUrl()
    txt(rb, "↻ 今すぐ更新", 12, C.ink, true, 1)
  }
  const [n, u] = left(ms)
  const big = w.addStack()
  big.bottomAlignContent()
  txt(big, String(n), fam === "small" ? 40 : 34, hot ? C.red : C.ink, true, 1)
  big.addSpacer(2)
  txt(big, u, 16, hot ? C.red : C.ink, true, 1)
  const nt = w.addStack()
  nt.centerAlignContent()
  bar(nt, colorFor(next), fam === "small" ? 30 : 18)
  txt(nt, next.title, fam === "small" ? 14 : 15, C.ink, true, fam === "small" ? 2 : 1)
  const nd = w.addStack()
  txt(nd, fmt(next.due), 12, C.sub, false, 1)
  if (next.course && fam !== "small") {
    nd.addSpacer(8)
    txt(nd, next.course, 12, colorFor(next), true, 1)
  }

  const more = fam === "large" ? 7 : fam === "medium" ? 2 : 0
  if (more) {
    w.addSpacer(8)
    for (const t of tasks.slice(1, 1 + more)) {
      const r = w.addStack()
      r.centerAlignContent()
      const soon = t.due - now < 86400000
      bar(r, colorFor(t), 15)
      txt(r, t.title, 13, C.ink, false, 1)
      r.addSpacer(6)
      const d = txt(r, fam === "large" ? fmt(t.due) : leftText(t.due - now), 13, soon ? C.red : C.ink, true, 1)
      d.rightAlignText()
      if (fam === "large") w.addSpacer(4)
    }
  }
  w.addSpacer()
  const d = new Date()
  txt(w, `${stale ? "オフライン・" : ""}更新 ${pad(d.getHours())}:${pad(d.getMinutes())}`, 11, C.sub, false, 1)
  return w
}

const fam = config.widgetFamily || "medium"
let tasks = [], msg = ""
if (!/^(https?|webcal):/i.test(ICS_URL.trim())) {
  msg = "スクリプトの先頭にmoodleのカレンダーURLを貼ってください"
}
const { text, stale } = msg ? { text: null, stale: false } : await load()
if (text) {
  const now = Date.now()
  const all = parseICS(text)
  ;[...new Set(all.map(t => t.course).filter(Boolean))].sort().forEach((c, i) => { courseIndex[c] = i })
  const seen = new Set()
  tasks = all
    .filter(t => t.due && t.due.getTime() > now)
    .sort((a, b) => a.due - b.due)
    .filter(t => { const k = t.title + t.due.getTime(); if (seen.has(k)) return false; seen.add(k); return true })
} else if (!msg) {
  msg = "締切を読み込めませんでした。URLと通信状態を確認してください"
}

const widget = build(tasks, msg, stale, fam)
if (config.runsInWidget) {
  Script.setWidget(widget)
} else {
  // アプリで開いたとき(「今すぐ更新」を押したときも)は、最新の内容を大きく表示する
  await widget.presentLarge()
}
Script.complete()
