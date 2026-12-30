import { poleSide } from './limb.js'
import { poseController, gazeEditor, gripEditor, passEditor, cardTrackEditor } from './acting-ui.js'
import { inverse, transformPoint, isPart, targetAt, activeContact, canParent } from './rig.js'
import { cameraMatrix } from './drawing.js'
import { branchProject } from './space19.js'
import {
  chainPoints,
  contactRange,
  jointLimits,
  groupLayers,
  ungroup,
  savePose,
  recallPose,
  forgetPose,
  connectLimb,
  pinHere,
  pinTarget,
  holdRotation,
  switchFK,
  bakeLimb
} from './character.js'

export function characterPanel({ state, commit, stop, toast, scenePoint, redraw }) {
  const get = id => document.getElementById(id)
  const panel = get('rigPanel')
  const block = document.createElement('div')
  block.id = 'characterPanel'
  block.innerHTML = `
    <div class="rigPair actingTools">
      <button id="poseController" class="secondary">Pose mixer…</button>
      <button id="gazeEditor" class="secondary">Gaze…</button>
      <button id="passEditor" class="secondary" style="grid-column:1/-1">Pass prop between hands…</button>
      <button id="cardTracker" class="secondary" style="grid-column:1/-1" hidden>Track a card…</button>
    </div>
    <details id="ikPanel">
      <summary>Two-bone IK <small id="ikMode"></small></summary>
      <section id="ikSetup">
        <p>Select the upper arm or thigh. Use a child for the lower bone and a grandchild for the hand or foot. Each needs a distinct joint pivot.</p>
        <label>Lower bone<select id="ikLower"></select></label>
        <label>End layer<select id="ikTip"></select></label>
        <button class="secondary" id="ikBind">Pin current pose</button>
      </section>
      <section id="ikEdit" hidden>
        <p id="ikJoints"></p>
        <div class="rigPair">
          <label>World X<input id="ikX" type="number" min="-20000" max="20000" step="any"></label>
          <label>World Y<input id="ikY" type="number" min="-20000" max="20000" step="any"></label>
        </div>
        <div class="rigPair">
          <button class="primary" id="ikPick" title="Pick a world-space target on the canvas">Pick target</button>
          <button class="secondary" id="ikSet" title="Set a target key using the two coordinates">Key target</button>
          <button class="secondary" id="ikPole" title="Pick the point toward which the elbow or knee should bend">Pick pole</button>
          <button class="secondary" id="ikFlip" title="Flip the elbow or knee across the axis of the limb">Flip pole</button>
        </div>
        <button class="secondary" id="ikSwitch" title="Match this pose and switch control at the playhead">Switch to FK</button>
        <label class="rigCheck"><input type="checkbox" id="ikAngle"> Hold end rotation</label>
        <label class="rigCheck"><input type="checkbox" id="ikGuide" checked> Show joints and target</label>
        <p id="ikStatus"></p>
        <details id="contactPanel">
          <summary>Contact range <small id="ikAnchor"></small></summary>
          <section>
            <label>Follow<select id="ikProp"></select></label>
            <div class="rigPair">
              <label>In<input type="number" min="1" id="ikFirst"></label>
              <label>Out<input type="number" min="1" id="ikLast"></label>
            </div>
            <p>Keep this grip at the playhead’s position relative to the prop or the scene. A new target or FK key releases it.</p>
            <div class="rigPair">
              <button class="primary" id="ikAttach">Pin range</button>
              <button id="ikRelease">Clear range</button>
            </div>
            <div id="ikRanges"></div>
            <button id="gripEditor" class="secondary">Transfer grip…</button>
          </section>
        </details>
        <details id="limitPanel">
          <summary>Joint limits <small id="ikLimit"></small></summary>
          <section>
            <p>Limit elbow or knee bend for this chain. 0° is straight and 180° is fully folded.</p>
            <div class="rigPair">
              <label>Min °<input id="ikMin" type="number" min="0" max="180"></label>
              <label>Max °<input id="ikMax" type="number" min="0" max="180"></label>
              <button class="secondary" id="ikLimits">Apply</button>
              <button id="ikRelax">Reset</button>
            </div>
          </section>
        </details>
        <button id="ikBake" title="Replace IK with ordinary rotation keys on every frame. Undo restores the chain.">Bake motion and unbind</button>
      </section>
    </details>
    <details id="posePanel">
      <summary>Pose presets <small id="poseCount"></small></summary>
      <section>
        <p>Store this branch’s pose. Key pose applies motion and IK. Pose mixer can also switch named drawings.</p>
        <div class="rigPair rigWide">
          <input id="poseName" type="text" aria-label="Pose name" maxlength="80" placeholder="Name this pose">
          <button class="secondary" id="poseSave">Save</button>
        </div>
        <select id="poseList" aria-label="Saved poses"></select>
        <div class="rigPair">
          <button class="primary" id="poseApply">Key pose</button>
          <button id="poseForget">Remove</button>
        </div>
      </section>
    </details>
    <details id="groupPanel">
      <summary>Layer groups</summary>
      <section>
        <p>Group this layer with siblings. The new parent controls transform, visibility and opacity.</p>
        <div id="rigSiblings"></div>
        <div class="rigPair rigWide">
          <input id="groupName" type="text" aria-label="Group name" maxlength="80" placeholder="Group name">
          <button class="secondary" id="groupCreate">Group</button>
        </div>
        <button id="groupRemove" title="Release children at the current pose. Group animation is removed.">Ungroup at this frame</button>
      </section>
    </details>`
  panel.insertBefore(block, panel.firstElementChild.nextSibling)

  const lower = get('ikLower'),
    tip = get('ikTip'),
    pick = get('ikPick'),
    guide = get('ikGuide'),
    pole = get('ikPole')
  const x = get('ikX'),
    y = get('ikY'),
    presets = get('poseList'),
    canvas = get('canvas')
  const details = get('ikPanel')
  let picking = false,
    previousRow,
    previousLayers,
    previousFrame
  function selectOptions(select, rows, empty) {
    const last = select.value
    select.replaceChildren(...rows.map(r => new Option(r.name, r.id)))
    if (!rows.length) select.add(new Option(empty, ''))
    else if (rows.some(r => r.id === last)) select.value = last
    select.disabled = !rows.length
  }

  function loadTips() {
    const { project: p, index } = state()
    selectOptions(
      tip,
      p.layers.filter(r => r.parent === lower.value),
      'No grandchild'
    )
    get('ikBind').disabled = p.layers[index].locked || !tip.value
  }
  lower.onchange = loadTips

  function mode(value) {
    picking = value
    pick.textContent = value === pick ? 'Cancel' : 'Pick target'
    pole.textContent = value === pole ? 'Cancel' : 'Pick pole'
    pick.setAttribute('aria-pressed', String(value === pick))
    pole.setAttribute('aria-pressed', String(value === pole))
    if (value) canvas.classList.add('pickPivot')
    else canvas.classList.remove('pickPivot')
  }

  function refresh(p, index, frame) {
    const row = p.layers[index],
      chain = row.chain,
      pin = targetAt(p, row, frame)
    get('cardTracker').hidden = !p.stage?.enabled || !p.stage.cards.length
    get('cardTracker').textContent = row.cardTrack ? 'Refresh card track…' : 'Track a card…'
    if (row !== previousRow || frame !== previousFrame || panel.hidden) mode(false)
    if (previousLayers !== p.layers || previousRow !== row) {
      const changed = previousRow?.id !== row.id
      if (changed || !!previousRow?.chain !== !!chain) {
        details.open = !!chain
        get('poseName').value = ''
        get('groupName').value = ''
      }
      get('ikSetup').hidden = !!chain
      get('ikEdit').hidden = !chain
      if (!chain) {
        selectOptions(
          lower,
          p.layers.filter(r => r.parent === row.id),
          'No child layer'
        )
        loadTips()
      } else {
        const elbow = p.layers.find(r => r.id === chain.lower)
        const end = p.layers.find(r => r.id === chain.tip)
        get('ikJoints').textContent = [row.name, elbow.name, end.name].join(' → ')
        for (const id of ['ikPick', 'ikSet', 'ikX', 'ikY', 'ikSwitch', 'ikBake'])
          get(id).disabled = row.locked || elbow.locked
        for (const id of ['ikAttach', 'ikRelease', 'ikLimits', 'ikRelax', 'gripEditor'])
          get(id).disabled = row.locked || elbow.locked || end.locked
        const prop = get('ikProp'),
          min = chain.limits?.min ?? 0,
          max = chain.limits?.max ?? 180
        get('ikMin').value = min
        get('ikMax').value = max
        get('ikLimit').textContent = min === 0 && max === 180 ? 'Free' : min + '° – ' + max + '°'
        prop.replaceChildren(new Option('Scene · fixed point', ''))
        p.layers.forEach((r, i) => {
          if (canParent(p, index, i)) prop.add(new Option(i + 1 + ' · ' + r.name, r.id))
        })
        get('ikFirst').max = get('ikLast').max = p.length
        const ranges = get('ikRanges')
        ranges.replaceChildren()
        for (const interval of chain.contacts ?? []) {
          const b = document.createElement('button')
          b.textContent =
            interval.first +
            '–' +
            interval.last +
            '  ·  ' +
            (p.layers.find(r => r.id === interval.prop)?.name ?? 'Scene') +
            (interval.handoff ? ' → ' + p.layers.find(r => r.id === interval.handoff.prop)?.name : '')
          b.title = 'Select this range for editing or removal'
          b.onclick = () => selectContact(interval, frame, p.length)
          ranges.append(b)
        }
      }
      const book = row.poseBook ?? []
      get('poseController').disabled = row.locked
      get('poseController').title =
        book.length < 2
          ? 'Save two branch poses to blend them'
          : 'Blend branch poses horizontally or on a grid'
      get('gazeEditor').disabled = row.locked || !!chain || isPart(p, row.id) || !!row.pass
      get('passEditor').disabled = row.locked || !!chain || isPart(p, row.id) || !!row.gaze
      get('passEditor').textContent = row.pass ? 'Prop pass · on…' : 'Pass prop between hands…'
      get('gazeEditor').textContent = row.gaze ? 'Gaze · on…' : 'Gaze…'
      get('poseCount').textContent = book.length ? String(book.length) : ''
      selectOptions(
        presets,
        book.map(({ name }) => ({ id: name, name })),
        'No saved poses'
      )
      get('poseSave').disabled = get('poseName').disabled = row.locked
      get('poseApply').disabled = get('poseForget').disabled = row.locked || !book.length
      const siblings = get('rigSiblings')
      siblings.replaceChildren()
      for (const item of p.layers) {
        if (item.parent !== row.parent) continue
        const label = document.createElement('label')
        label.className = 'rigCheck'
        const check = document.createElement('input')
        check.type = 'checkbox'
        check.value = item.id
        check.checked = item === row
        check.disabled = item === row || item.locked || isPart(p, item.id)
        label.append(check, document.createTextNode(item.name))
        siblings.append(label)
      }
      get('groupCreate').disabled = row.locked || isPart(p, row.id)
      get('groupRemove').hidden = !row.isGroup
      get('groupRemove').disabled = row.locked
      previousRow = row
      previousLayers = p.layers
    }
    const contact = activeContact(row, frame)
    if (chain) {
      const label = p.layers.find(r => r.id === contact?.prop)?.name
      get('ikAnchor').textContent = contact?.handoff ? 'Transfer' : contact ? label || 'Scene' : 'Off'
      selectContact(contact, frame, p.length)
    }
    previousFrame = frame
    get('ikMode').textContent = chain ? (pin?.enabled ? 'Pinned' : 'FK') : ''
    if (!chain) return
    const [start, , [tx, ty]] = chainPoints(p, index, frame)
    const active = pin?.enabled
    x.value = (active ? pin.x : tx).toFixed(3)
    y.value = (active ? pin.y : ty).toFixed(3)
    pole.disabled = get('ikFlip').disabled = !active || get('ikSwitch').disabled
    get('ikAngle').checked = !!active && pin.angle !== undefined
    get('ikAngle').disabled = pole.disabled || p.layers.find(r => r.id === chain.tip).locked
    get('ikSwitch').textContent = active ? 'Switch to FK' : 'Pin here'
    const miss = active ? Math.hypot(tx - pin.x, ty - pin.y) : 0
    get('ikStatus').textContent =
      miss > 0.05
        ? 'Out of reach by ' + miss.toFixed(1) + ' px. Check joint limits or move the target.'
        : active
          ? (row.keys[frame]?.ik ? 'Target key' : 'Interpolated target') +
            ' · Frame ' +
            frame +
            ' · Pole ' +
            (pin.polePoint ? 'point' : poleSide(start, pin) === 1 ? 'right' : 'left')
          : 'FK · Rotate the joints with Move or pin the current end position.'
  }
  function selectContact(c, frame, length) {
    get('ikFirst').value = c?.first ?? frame
    get('ikLast').value = c?.last ?? length
    get('ikProp').value = c?.prop ?? ''
  }
  function run(fn, select) {
    stop()
    const { project: p, index, frame } = state()
    try {
      const next = fn(p, index, frame)
      if (next !== p) commit(next, select?.(next, index) ?? index)
    } catch (e) {
      toast(e.message)
    }
  }
  for (const button of [pick, pole])
    button.onclick = () => {
      stop()
      mode(picking === button ? false : button)
      if (picking)
        toast(
          button === pick
            ? 'Click the target on the canvas. Escape cancels.'
            : 'Click the side the joint should bend toward. Escape cancels.'
        )
    }
  const target = (p, i, f, x, y) => {
    const pin = targetAt(p, p.layers[i], f)
    const current = pin?.enabled ? p : pinHere(p, i, f)
    return pinTarget(current, i, f, { ...targetAt(current, current.layers[i], f), x, y })
  }
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && picking) mode(false)
  })
  document.addEventListener(
    'pointerdown',
    e => {
      if (!picking || picking.contains(e.target)) return
      const setPole = picking === pole
      mode(false)
      if (e.button !== 0 || e.target !== canvas || panel.hidden || !details.open) return
      e.preventDefault()
      e.stopPropagation()
      run((p, i, f) => {
        const [x, y] = transformPoint(
          inverse(cameraMatrix(branchProject(p, i, f), f, p.layers[i].depth)),
          scenePoint(e)
        )
        if (setPole) return pinTarget(p, i, f, { ...targetAt(p, p.layers[i], f), polePoint: [x, y] }, true)
        return target(p, i, f, x, y)
      })
    },
    true
  )
  get('ikSet').onclick = () => run((p, i, f) => target(p, i, f, x.valueAsNumber, y.valueAsNumber))
  get('ikBind').onclick = () => run((p, i, f) => connectLimb(p, i, f, lower.value, tip.value))
  get('ikSwitch').onclick = () =>
    run((p, i, f) => (targetAt(p, p.layers[i], f)?.enabled ? switchFK(p, i, f) : pinHere(p, i, f)))
  get('ikFlip').onclick = () =>
    run((p, i, f) => {
      const pin = targetAt(p, p.layers[i], f)
      return pinTarget(
        p,
        i,
        f,
        { ...pin, polePoint: null, pole: -poleSide(chainPoints(p, i, f)[0], pin) },
        true
      )
    })
  const interval = clear =>
    run((p, i, f) =>
      contactRange(
        p,
        i,
        f,
        get('ikFirst').valueAsNumber,
        get('ikLast').valueAsNumber,
        get('ikProp').value || null,
        clear
      )
    )
  get('ikAttach').onclick = () => interval(false)
  const openActing = dialog => () => {
    stop()
    const { project, index, frame } = state()
    if (dialog === poseController && (project.layers[index].poseBook?.length ?? 0) < 2) {
      get('posePanel').open = true
      get('poseName').focus()
      return toast('Save two poses on this layer first. Try the Firefly example for a ready-made grid.')
    }
    dialog(project, index, frame, (next, i) => {
      if (state().project !== project) throw Error('The scene changed. Reopen this control.')
      commit(next, i)
    })
  }
  get('poseController').onclick = openActing(poseController)
  get('gazeEditor').onclick = openActing(gazeEditor)
  get('passEditor').onclick = openActing(passEditor)
  get('cardTracker').onclick = openActing(cardTrackEditor)
  get('gripEditor').onclick = openActing(gripEditor)
  get('ikRelease').onclick = () => interval(true)
  get('ikLimits').onclick = () =>
    run((p, i) => jointLimits(p, i, get('ikMin').valueAsNumber, get('ikMax').valueAsNumber))
  get('ikRelax').onclick = () => run((p, i) => jointLimits(p, i, 0, 180))
  get('ikBake').onclick = () => run(bakeLimb)
  get('ikAngle').onchange = e => run((p, i, f) => holdRotation(p, i, f, e.target.checked))
  guide.onchange = redraw
  details.ontoggle = () => {
    if (!details.open && picking) mode(false)
    redraw()
  }
  get('poseSave').onclick = () =>
    run((p, i, f) => {
      const name = get('poseName').value.trim()
      const next = savePose(p, i, f, name)
      queueMicrotask(() => {
        presets.value = name
        get('poseName').value = ''
      })
      return next
    })
  get('poseApply').onclick = () => run((p, i, f) => recallPose(p, i, f, presets.value))
  get('poseForget').onclick = () => run((p, i) => forgetPose(p, i, presets.value))
  get('groupCreate').onclick = () =>
    run((p, i) =>
      groupLayers(
        p,
        i,
        Array.from(get('rigSiblings').querySelectorAll(':checked'), x => x.value),
        get('groupName').value.trim() || p.layers[i].name.slice(0, 74) + ' group'
      )
    )
  get('groupRemove').onclick = () => run(ungroup, (p, i) => Math.min(i, p.layers.length - 1))

  function draw(g, zoom) {
    const { project: p, index, frame } = state()
    const row = p.layers[index]
    if (!row.chain || panel.hidden || !details.open || !guide.checked) return
    const projection = cameraMatrix(branchProject(p, index, frame), frame, row.depth)
    const joints = chainPoints(p, index, frame).map(pt => transformPoint(projection, pt))
    const pin = targetAt(p, row, frame)
    g.save()
    g.strokeStyle = '#172231'
    g.lineWidth = 4 / zoom
    g.beginPath()
    joints.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)))
    g.stroke()
    g.lineWidth = 2 / zoom
    g.strokeStyle = '#fff7df'
    g.stroke()
    g.strokeStyle = '#172231'
    for (const [x, y] of joints) {
      g.beginPath()
      g.arc(x, y, 5 / zoom, 0, Math.PI * 2)
      g.fillStyle = '#ffbf59'
      g.fill()
      g.stroke()
    }
    if (pin?.enabled) {
      if (pin.polePoint) {
        const [px, py] = transformPoint(projection, pin.polePoint)
        g.save()
        g.beginPath()
        g.moveTo(...joints[1])
        g.lineTo(px, py)
        g.setLineDash([6 / zoom, 4 / zoom])
        g.strokeStyle = '#fff7df'
        g.stroke()
        g.setLineDash([])
        g.translate(px, py)
        g.rotate(Math.PI / 4)
        g.fillStyle = '#fff7df'
        g.fillRect(-5 / zoom, -5 / zoom, 10 / zoom, 10 / zoom)
        g.strokeStyle = '#172231'
        g.strokeRect(-5 / zoom, -5 / zoom, 10 / zoom, 10 / zoom)
        g.restore()
      }
      const [cx, cy] = transformPoint(projection, [pin.x, pin.y])
      g.translate(cx, cy)
      g.scale(1 / zoom, 1 / zoom)
      g.lineWidth = 4
      g.strokeRect(-10, -10, 20, 20)
      g.strokeStyle = '#88fff1'
      g.lineWidth = 2
      g.strokeRect(-10, -10, 20, 20)
    }
    g.restore()
  }
  return { refresh, draw }
}
