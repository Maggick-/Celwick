// A look stores only light parameters. Each instance keeps its own images,
// animation and placement so publishing a change never shares the drawing.
const numeric = (v, lo, hi) => Number.isFinite(v) && v >= lo && v <= hi
const label = str => typeof str === 'string' && str.trim() && str.length <= 64
function check(ok) {
  if (!ok) throw Error('Invalid set lighting template.')
}
export function validateTemplates(s) {
  const list = s.looks === undefined ? [] : s.looks
  check(Array.isArray(list) && list.length <= 48)
  const ids = new Set()
  for (const look of list) {
    check(
      look &&
        label(look.id) &&
        !ids.has(look.id) &&
        label(look.name) &&
        numeric(look.shadow, 0, 100) &&
        numeric(look.glow, 0, 300) &&
        (look.mask === null || label(look.mask))
    )
    ids.add(look.id)
    const v = look.spill
    if (v !== undefined)
      check(
        v &&
          /^#[0-9a-f]{6}$/i.test(v.color) &&
          numeric(v.radius, 0.01, 50) &&
          numeric(v.power, 0, 300) &&
          numeric(v.floor, -250, 250)
      )
  }
  for (const c of s.cards) if (c.look !== undefined) check(ids.has(c.look))
  if (s.marks !== undefined) {
    check(Array.isArray(s.marks) && s.marks.length <= 480)
    for (const m of s.marks)
      check(
        m &&
          Number.isInteger(m.frame) &&
          numeric(m.frame, 1, 480) &&
          label(m.note) &&
          Number.isInteger(m.offset) &&
          numeric(m.offset, -479, 479)
      )
  }
}
export function missingInputs(s) {
  if (!s?.looks) return []
  const inputs = new Map(s.looks.map(l => [l.id, l.mask]))
  return s.cards
    .filter(c => inputs.get(c.look) && c.emit === undefined)
    .map(c => c.name + ' needs “' + inputs.get(c.look) + '”. Assign a glow mask or detach the look.')
}
export function checkInputs(s) {
  const [problem] = missingInputs(s)
  if (problem) throw Error(problem)
}
function instance(card, look) {
  if (!look) {
    const { look: old, ...independent } = card
    return independent
  }
  return { ...card, look: look.id, shadow: look.shadow, glow: look.glow, spill: look.spill }
}
export function bindLook(s, index, id) {
  const look = s.looks?.find(l => l.id === id)
  if (id && !look) throw Error('Choose a lighting template.')
  return { ...s, cards: s.cards.map((c, i) => (i === index ? instance(c, look) : c)) }
}
export function publishLook(s, index, name, mask, id = crypto.randomUUID()) {
  const c = s.cards[index]
  if (!c || !label(name)) throw Error('Select a light and name the template.')
  const look = {
    id,
    name: name.trim(),
    mask: mask?.trim() || null,
    shadow: c.shadow,
    glow: c.glow,
    spill: c.spill
  }
  const next = {
    ...s,
    looks: [...(s.looks || []).filter(l => l.id !== id), look],
    cards: s.cards.map((card, i) => (i === index || card.look === id ? instance(card, look) : card))
  }
  validateTemplates(next)
  return next
}
export function deleteLook(s, id) {
  return {
    ...s,
    looks: s.looks.filter(l => l.id !== id),
    cards: s.cards.map(c => (c.look === id ? instance(c, null) : c))
  }
}
export function markWipe(s, frame, note, offset) {
  if (!label(note)) throw Error('Enter a short review note.')
  const marks = [
    ...(s.marks || []).filter(m => m.frame !== frame),
    { frame, note: note.trim(), offset }
  ].sort((a, b) => a.frame - b.frame)
  return { ...s, marks }
}
