var E = (function () {
  'use strict'

  /* ---------- small helpers ---------- */
  const pad = n => String(n).padStart(2, '0')
  const dkey = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
  const addDays = (k, n) => { const [y, m, d] = k.split('-').map(Number); return dkey(new Date(y, m - 1, d + n)) }
  const addMonths = (ym, k) => { const [y, m] = ym.split('-').map(Number); const d = new Date(y, m - 1 + k, 1); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}` }
  const hm = m => { m = ((Math.round(m) % 1440) + 1440) % 1440; return `${pad(Math.floor(m / 60))}:${pad(m % 60)}` }
  const toMin = s => { const [h, m] = String(s).split(':').map(Number); return h * 60 + (m || 0) }
  const ceil5 = m => Math.ceil(m / 5) * 5
  const sum = (a, f) => a.reduce((s, x) => s + (f ? f(x) : x), 0)
  const fin = t => t.start + t.dur
  const lastEnd = ts => ts.reduce((m, t) => (t.start == null ? m : Math.max(m, fin(t))), 0)
  let seq = 0
  const uid = () => Date.now().toString(36) + (seq++).toString(36) + Math.random().toString(36).slice(2, 6)
  const q = names => names.slice(0, 2).map(n => `‘${n}’`).join(', ') + (names.length > 2 ? ` และอีก ${names.length - 2} ฉาก` : '')
  const fmtDur = m => { m = Math.round(m); if (m < 60) return `${m} นาที`; const h = Math.floor(m / 60), r = m % 60; return `${h} ชม.${r ? ` ${r} นาที` : ''}` }
  // Task: {id,date,title,dur,fixed,start,prio(3 must|2 should|1 could),energy('hi'|'lo'),deadline,done,brk,ord}
  const dl = t => (t.deadline == null ? Infinity : t.deadline)
  const en = t => (t.energy === 'hi' ? 1 : 0)
  // deadline first (EDF), then priority, then energy (heavy first; light first when tired), then creation order
  const order = tired => (a, b) => (dl(a) - dl(b)) || (b.prio - a.prio) || (tired ? en(a) - en(b) : en(b) - en(a)) || ((a.ord || 0) - (b.ord || 0))

  // first gap >= dur (+buffer) at or after `from`; busy = sorted [start,end) pairs
  function findSlot(busy, from, end, dur, buf) {
    let c = from
    for (const [s, e] of busy) {
      if (e <= c) continue
      if (c + dur + buf <= s) break
      c = Math.max(c, e + buf)
    }
    return c + dur <= end ? c : null
  }

  const current = (ts, now) => ts.find(t => !t.done && t.start != null && t.start <= now && now < fin(t))

  // Places every flexible, unfinished, unpinned task greedily; fixed/done/pinned ones stay put.
  // ponytail: greedy first-fit, no task splitting — fine for a personal day (<50 tasks).
  function plan(ts, o) {
    const out = ts.map(t => ({ ...t }))
    const pin = o.pin || new Set()
    const busy = [], flex = []
    for (const t of out) {
      if (t.done || t.fixed || pin.has(t.id)) { if (t.start != null) busy.push([t.start, fin(t)]) }
      else flex.push(t)
    }
    busy.sort((a, b) => a[0] - b[0])
    flex.sort(order(o.tired))
    const from = Math.max(o.from, o.dayStart), over = []
    for (const t of flex) {
      const s = findSlot(busy, from, o.dayEnd, t.dur, o.buf)
      if (s == null) { t.start = null; over.push(t.id); continue }
      t.start = s
      busy.push([s, s + t.dur]); busy.sort((a, b) => a[0] - b[0])
    }
    return { tasks: out, over }
  }

  // Quiet re-plan after normal edits (add / edit / delete). Past days are left alone.
  function replanDay(all, date, c) {
    if (date < c.today) return { tasks: all, over: [] }
    const isToday = date === c.today, st = c.set
    const day = all.filter(t => t.date === date), pin = new Set()
    if (isToday) { const cur = current(day, c.now); if (cur && !cur.fixed) pin.add(cur.id) }
    const r = plan(day, { from: isToday ? ceil5(c.now) : st.dayStart, dayStart: st.dayStart, dayEnd: st.dayEnd, buf: st.buf, pin })
    const m = new Map(r.tasks.map(t => [t.id, t]))
    return { tasks: all.map(t => m.get(t.id) || t), over: r.over }
  }

  /* ---------- time retake: a sudden change -> the rest of today re-flows ---------- */
  // c = {tasks, today, now(min), set:{dayStart,dayEnd,buf}}
  // ch = {type:'late'|'emergency'|'overrun'|'urgent'|'cancel'|'tired'|'move'|'free'|'sync', ...}
  // tg = {mode:'balance'|'protect'|'compress'|'ease', over(bool, default on), pull(id)}
  //   balance  = deadline/priority order (the default planner)
  //   protect  = push "could" work off today so must-dos fit
  //   compress = no buffers, trim should/could work by ~25%, stretch the day up to +60 min for must-dos
  //   ease     = lighter day: heavy non-must work moves to other days, light work first
  function retakeTime(c, ch, tg) {
    const st = c.set, today = c.today, now = c.now, tmr = addDays(today, 1), mode = tg.mode || 'balance'
    const before = c.tasks.filter(t => t.date === today)
    let ts = before.map(t => ({ ...t }))
    const tags = {}
    if (ch.type === 'sync' && ch.carry) {
      for (const t of c.tasks) if (t.date < today && !t.done) { ts.push({ ...t, date: today, start: null, fixed: false, deadline: null }); tags[t.id] = 'carry' }
    }
    if (tg.pull) { const p = c.tasks.find(t => t.id === tg.pull); if (p) { ts.push({ ...p, date: today, start: null }); tags[p.id] = 'pull' } }

    let from = ceil5(now), tired = false, squeezed = 0
    const pin = new Set(), gone = [], moved = []
    const cur = current(ts, now)
    if (cur && !cur.fixed) pin.add(cur.id)
    const byId = id => ts.find(t => t.id === id)
    // pause the task in progress: keep only its remaining minutes and let it re-flow
    const interrupt = () => { if (cur && !cur.fixed) { cur.dur = Math.max(5, fin(cur) - from); pin.delete(cur.id) } }
    // urgent work / a break happens *now*; if it hits a fixed appointment the tips flag the clash
    const insert = (title, dur, extra) => {
      const t = { id: uid(), date: today, title, dur, fixed: true, start: from, prio: 3, energy: 'hi', deadline: null, done: false, brk: false, ord: Date.now(), ...extra }
      ts.push(t); tags[t.id] = 'new'
    }

    switch (ch.type) {
      case 'late': from = ceil5(now + ch.min); pin.clear(); break
      case 'emergency': interrupt(); from = ch.rest ? Math.max(ceil5(now), st.dayEnd) : ceil5(now + ch.min); pin.clear(); break
      case 'overrun': { const t = byId(ch.id); if (t) t.dur += ch.min; break }
      case 'urgent': interrupt(); insert(ch.title, ch.min, {}); break
      case 'cancel': { const t = byId(ch.id); if (t) { ts = ts.filter(x => x !== t); pin.delete(t.id); gone.push({ id: t.id, to: ch.to }) } break }
      case 'tired': interrupt(); insert('พักสักหน่อย', ch.min, { brk: true, prio: 1, energy: 'lo' }); tired = true; break
      case 'move': { const t = byId(ch.id); if (t) { t.start = ch.start; t.fixed = true } break }
      case 'free': if (cur) { cur.done = true; cur.dur = Math.max(5, from - cur.start); pin.delete(cur.id) } break
    }
    const free = t => !t.fixed && !t.done && !pin.has(t.id) && !tags[t.id]
    if (mode === 'ease') {
      tired = true
      for (const t of ts.filter(t => free(t) && t.energy === 'hi' && t.prio < 3)) { ts = ts.filter(x => x !== t); moved.push(t.id) }
    }
    const o = { from, dayStart: st.dayStart, dayEnd: st.dayEnd, buf: st.buf, tired, pin }
    if (mode === 'compress') {
      o.buf = 0
      for (const t of ts) if (free(t) && t.prio < 3 && t.dur > 20) { const d = Math.max(15, ceil5(t.dur * 0.75)); squeezed += t.dur - d; t.dur = d }
    }
    let r = plan(ts, o)
    const isMust = id => (r.tasks.find(t => t.id === id) || {}).prio === 3
    const bumpable = () => r.tasks.filter(t => free(t) && t.prio === 1 && t.start != null).sort((a, b) => b.start - a.start)
    if (mode === 'protect') {
      for (let i = 0; i < 30 && r.over.some(isMust); i++) {
        const x = bumpable()[0]
        if (!x) break
        ts = ts.filter(t => t.id !== x.id); moved.push(x.id); r = plan(ts, o)
      }
    }
    if (mode === 'compress') for (let x = 15; x <= 60 && r.over.some(isMust); x += 15) { o.dayEnd = Math.min(1435, st.dayEnd + x); r = plan(ts, o) }

    // whatever leaves today goes to the first day this week that still has room (most important first)
    const find = id => r.tasks.find(t => t.id === id) || before.find(t => t.id === id) || c.tasks.find(t => t.id === id)
    const leaving = (tg.over === false ? [] : r.over).concat(moved, gone.filter(g => g.to === 'tomorrow').map(g => g.id))
      .filter(find).sort((a, b) => find(b).prio - find(a).prio || dl(find(a)) - dl(find(b)))
    const homes = {}, pool = c.tasks.filter(t => t.date > today).map(t => ({ ...t }))
    const pd = { from: st.dayStart, dayStart: st.dayStart, dayEnd: st.dayEnd, buf: st.buf }
    for (const id of leaving) {
      const t = find(id), copy = d => ({ ...t, date: d, start: t.fixed ? t.start : null })
      let home = tmr
      for (let i = 1; i <= 7; i++) {
        const d = addDays(today, i), day = pool.filter(x => x.date === d)
        const p = plan(day.concat(copy(d)), pd)
        if (!p.over.includes(id) && p.over.length <= plan(day, pd).over.length) { home = d; break }
      }
      homes[id] = home
      pool.push(copy(home))
    }

    const opt = {}
    if (r.over.some(isMust) && bumpable().length) opt.bump = true
    if (['cancel', 'free', 'sync'].includes(ch.type) && !r.over.length) {
      const room = st.dayEnd - Math.max(from, lastEnd(r.tasks)) - st.buf
      const p = c.tasks.filter(t => t.date === tmr && !t.done && !t.fixed && t.dur <= room).sort((a, b) => b.prio - a.prio || a.dur - b.dur)[0]
      if (p && room >= 20) opt.pull = { id: p.id, title: p.title, dur: p.dur }
    }
    return { before, after: r.tasks, over: r.over, gone, moved, tags, from, tired, opt, now, homes, squeezed }
  }

  function stretchOf(ts, from) {
    const s = ts.filter(t => t.start != null && !t.done && !t.brk && fin(t) > from).sort((a, b) => a.start - b.start)
    for (let i = 0; i < s.length;) {
      let j = i, end = fin(s[i])
      while (j + 1 < s.length && s[j + 1].start - end < 15) { j++; end = Math.max(end, fin(s[j])) }
      if (j > i && end - s[i].start > 150) return { a: s[i].start, b: end, len: end - s[i].start, mid: s[Math.floor((i + j) / 2)].title }
      i = j + 1
    }
    return null
  }

  // how good is a plan? lower = better. Losing a must-do or a deadline dominates; then overtime, then deferred minutes.
  function score(c, ch, r) {
    const find = id => r.after.find(t => t.id === id) || c.tasks.find(t => t.id === id)
    const left = r.over.concat(r.moved).map(id => c.tasks.find(t => t.id === id) || find(id)).filter(Boolean) // original length: a trimmed task that leaves anyway is not "less" deferred
    const mustMissed = left.filter(t => t.prio === 3).length
    const dlMissed = r.after.filter(t => t.deadline != null && !t.done && t.start != null && fin(t) > t.deadline).length + left.filter(t => t.deadline != null).length
    const deferMin = sum(left, t => t.dur), end = lastEnd(r.after), overtime = Math.max(0, end - c.set.dayEnd)
    const strain = ch.type === 'tired' ? sum(r.after.filter(t => !t.done && !t.fixed && t.energy === 'hi' && t.start != null && t.start >= r.from), t => t.dur) : 0
    return { mustMissed, dlMissed, deferN: left.length, deferMin, end, overtime, squeezed: r.squeezed,
      score: mustMissed * 1000 + dlMissed * 500 + overtime * 3 + deferMin + r.squeezed * 0.7 + strain * 1.2 }
  }

  function timeTips(c, ch, tg, base, r) {
    const T = [], st = c.set
    const find = id => r.after.find(t => t.id === id) || base.after.find(t => t.id === id)
    const over = r.over.map(find)
    if (ch.type === 'emergency') T.push({ k: 'info', t: ch.rest ? 'ปิดวันนี้ไว้ก่อน งานที่เหลือย้ายไปวันที่ยังว่างในสัปดาห์นี้แล้ว' : `กันเวลาฉุกเฉินไว้ถึง ${hm(r.from)} ที่เหลือจัดใหม่หลังจากนั้นทั้งหมด` })
    if (over.length) T.push({ k: 'warn', key: 'over', on: tg.over !== false, label: 'ย้ายไปวันที่ว่าง', t: `วันนี้ไม่พอสำหรับ ${over.length} ฉาก (${fmtDur(sum(over, t => t.dur))}) — ${q(over.map(t => t.title))} ฉันหาวันที่ยังว่างในสัปดาห์นี้ให้แล้ว` })
    const mustNow = over.filter(t => t.prio === 3)
    if (mustNow.length) T.push({ k: 'warn', t: `ถ้าอยากทำ ${q(mustNow.map(t => t.title))} ให้ทันวันนี้ ต้องอยู่ถึงราว ${hm(Math.min(1439, st.dayEnd + sum(mustNow, t => t.dur + st.buf)))}` })
    for (const t of r.after) {
      if (t.deadline == null || t.done) continue
      if (t.start == null) T.push({ k: 'warn', t: `${q([t.title])} จะไม่ทันเดดไลน์ ${hm(t.deadline)}` })
      else if (fin(t) > t.deadline) T.push({ k: 'warn', t: `${q([t.title])} จะเสร็จ ${hm(fin(t))} เลยเดดไลน์ ${hm(t.deadline)} ไปนิด` })
    }
    if (ch.type === 'late' || ch.type === 'emergency') {
      const hit = r.after.filter(t => t.fixed && !t.done && !r.tags[t.id] && t.start != null && t.start < r.from && fin(t) > c.now)
      if (hit.length) T.push({ k: 'warn', t: `นัดที่ทับช่วงนี้: ${hit.map(t => `‘${t.title}’ (${hm(t.start)})`).join(', ')} — แจ้งเลื่อนนัด หรือใช้ “นัดเลื่อน” นะ` })
    }
    const fx = r.after.filter(t => t.fixed && !t.done && t.start != null && fin(t) > r.from).sort((a, b) => a.start - b.start)
    for (let i = 1; i < fx.length; i++) if (fx[i].start < fin(fx[i - 1])) T.push({ k: 'warn', t: `${q([fx[i - 1].title])} ชนกับ ${q([fx[i].title])} ตอน ${hm(fx[i].start)} — เลือกอย่างใดอย่างหนึ่งนะ` })
    const e0 = lastEnd(r.before), e1 = lastEnd(r.after)
    if (e0 && e1 && e1 > e0 + 10) T.push({ k: 'info', t: `ทั้งวันเลื่อนออกไป ${fmtDur(e1 - e0)} — เลิกราว ${hm(e1)}` })
    if (e0 && e1 && e0 > e1 + 10 && !over.length && !r.moved.length) T.push({ k: 'good', t: `เลิกเร็วขึ้น ${fmtDur(e0 - e1)} ได้เวลาคืนมาแล้ว` })
    if (base.opt.pull) T.push({ k: 'idea', key: 'pull', on: !!tg.pull, label: 'ดึงมาทำวันนี้', t: `มีเวลาเหลือ ลองดึง ${q([base.opt.pull.title])} (${fmtDur(base.opt.pull.dur)}) จากพรุ่งนี้มาทำเลยไหม` })
    if (r.tired) T.push({ k: 'info', t: 'จัดงานเบาๆ ไว้ก่อน งานที่ต้องใช้หัวเยอะไว้ทีหลัง' })
    const s = stretchOf(r.after, r.from)
    if (s) T.push({ k: 'idea', t: `ทำต่อเนื่องยาว ${fmtDur(s.len)} (${hm(s.a)}–${hm(s.b)}) แทรกพักสั้นๆ หลัง ${q([s.mid])} จะดีกว่านะ` })
    if (!T.some(t => t.k === 'warn')) T.push({ k: 'good', t: e1 ? `ลงตัวแล้ว เลิกราว ${hm(e1)}${st.dayEnd - e1 >= 30 ? ` ยังเหลือเวลาว่างท้ายวัน ${fmtDur(st.dayEnd - e1)}` : ''}` : 'ลงตัวแล้ว วันนี้ว่างเต็มที่' })
    return T
  }

  // Work out every strategy that could matter, score them, recommend the best; tg.mode picks another.
  function previewTime(c, ch, tg) {
    tg = tg || {}
    const base = retakeTime(c, ch, {})
    const late = r => r.after.some(t => t.deadline != null && !t.done && t.start != null && fin(t) > t.deadline)
    const trouble = base.over.length > 0 || late(base)
    const heavy = base.after.some(t => !t.fixed && !t.done && t.energy === 'hi' && t.prio < 3 && t.start != null)
    const modes = ['balance']
    if (base.opt.bump) modes.push('protect')
    if (trouble) modes.push('compress')
    if (heavy && (trouble || ch.type === 'tired' || ch.type === 'emergency')) modes.push('ease')
    const seen = new Set(), runs = []
    for (const m of modes) {
      const r = retakeTime(c, ch, { ...tg, mode: m }), k = JSON.stringify([r.after.map(t => [t.id, t.start, t.dur]), r.moved, r.over])
      if (seen.has(k)) continue // two strategies that land on the same plan = one card
      seen.add(k); runs.push({ m, r, s: score(c, ch, r) })
    }
    const best = runs.reduce((a, b) => (b.s.score < a.s.score ? b : a))
    const pick = runs.find(x => x.m === tg.mode) || best
    return { ...pick.r, opt: base.opt, mode: pick.m, best: best.m, plans: runs.map(x => ({ mode: x.m, ...x.s })), tips: timeTips(c, ch, tg, base, pick.r) }
  }
return {previewTime,replanDay,addDays,dkey,hm,toMin};})();