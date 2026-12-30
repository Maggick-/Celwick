// Cut-level approvals are independent, even when two cuts refer to one source.
export const states = {
  draft: 'Draft',
  review: 'Needs review',
  changes: 'Changes requested',
  approved: 'Approved'
}

export function freshReview() {
  return { number: 1, state: 'draft', comment: '', history: [] }
}

export function readReview(review = freshReview()) {
  const valid = item =>
    Number.isSafeInteger(item?.number) &&
    item.number > 0 &&
    typeof item.state === 'string' &&
    Object.hasOwn(states, item.state) &&
    typeof item.comment === 'string' &&
    item.comment.length <= 500
  if (
    !valid(review) ||
    !Array.isArray(review.history) ||
    review.history.length > 12 ||
    !review.history.every(
      (r, index) =>
        valid(r) &&
        r.number === review.number - index - 1 &&
        Number.isInteger(r.first) &&
        Number.isInteger(r.last) &&
        r.first > 0 &&
        r.first <= r.last &&
        r.last <= 480 &&
        typeof r.note === 'string' &&
        r.note.length <= 500 &&
        ['Trim changed', 'Source replaced', 'Editor revised', 'New revision', 'Dissolve changed'].includes(
          r.reason
        )
    )
  ) {
    throw Error('Invalid shot revision history.')
  }
  return review
}

export function revise(cut, reason = 'New revision') {
  const { number, state, comment, history } = readReview(cut.review)
  const previous = { number, state, comment, reason, first: cut.first, last: cut.last, note: cut.note }
  return {
    ...cut,
    review: {
      number: number + 1,
      state: 'review',
      comment: '',
      history: [previous, ...history].slice(0, 12)
    }
  }
}

export function reviseField(cut, field, value) {
  if (cut[field] === value) return cut
  const next = field === 'first' || field === 'last' ? revise(cut, 'Trim changed') : cut
  const result = { ...next, [field]: value }
  if (result.poster < result.first || result.poster > result.last) delete result.poster
  return result
}

export function reviewDialog(cut, title, save) {
  const review = readReview(cut.review)
  const d = document.createElement('dialog')
  d.id = 'shotReview'
  d.innerHTML = `
    <div class="heading"><h2>Shot review</h2><button id="reviewClose">Close</button></div>
    <strong id="reviewCaption"></strong>
    <label class="field">Status<select id="reviewState"></select></label>
    <label class="field">Review note<textarea id="reviewComment" rows="3" maxlength="500" placeholder="What needs attention in this cut?"></textarea></label>
    <div class="actions"><button id="reviewNext" title="Record this decision and start a new review">New revision</button><button class="primary" id="reviewSave">Save review</button></div>
    <details id="reviewPast" open><summary>Revision history</summary><ol></ol></details>`
  const el = id => d.querySelector('#' + id)
  el('reviewCaption').textContent = title + ' · r' + review.number + ' · ' + cut.first + '–' + cut.last
  for (const [key, text] of Object.entries(states)) el('reviewState').add(new Option(text, key))
  el('reviewState').value = review.state
  el('reviewComment').value = review.comment
  const list = d.querySelector('ol')
  if (!review.history.length)
    list.textContent = 'New revisions, trims and source changes retain earlier decisions here.'
  for (const item of review.history) {
    const li = document.createElement('li')
    li.textContent =
      'r' +
      item.number +
      ' · ' +
      states[item.state] +
      ' · ' +
      item.first +
      '–' +
      item.last +
      ' · ' +
      item.reason
    for (const text of [item.note, item.comment && 'Review · ' + item.comment]) {
      if (!text) continue
      const note = document.createElement('p')
      note.textContent = text
      li.append(note)
    }
    list.append(li)
  }
  const apply = next => {
    const updated = {
      ...cut,
      review: { ...review, state: el('reviewState').value, comment: el('reviewComment').value }
    }
    d.close()
    save(next ? revise(updated) : updated)
  }
  el('reviewClose').onclick = () => d.close()
  el('reviewNext').onclick = () => apply(true)
  el('reviewSave').onclick = () => apply(false)
  document.body.append(d)
  d.onclose = () => d.remove()
  d.showModal()
}
