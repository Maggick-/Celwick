import { eyeAt, surfaces, actorMatrix, projectPoint } from './cards.js'
import { inverse, transformPoint } from './rig.js'
import { layer, defaultPose } from './model.js'
import { worldCard } from './sets18.js'
import { surfacePoint, branchProject } from './space19.js'

// Resolve UV in the physical rectangle before perspective projection.
// Interpolating already projected corners would drift on a slanted wall.
export function trackPosition(p, frame, card, { u, v, face }) {
  const eye = eyeAt(p.stage, frame)
  const surface = surfaces(worldCard(p.stage, card, frame), eye, frame).find(s => s.mode === face)
  if (!surface)
    throw Error('That surface is out of view at frame ' + frame + '. Choose another card or surface.')
  const point = surfacePoint(surface, u / 100, v / 100)
  const screen = projectPoint(point, eye, p.width, p.height)
  if (!screen) throw Error('The target crosses the camera at frame ' + frame + '.')
  return transformPoint(inverse(actorMatrix(p, frame)), screen)
}

function sampleAnchor(p, frame, card, params) {
  const [px, py] = trackPosition(p, frame, card, params)
  const x = px - p.width / 2,
    y = py - p.height / 2
  if (![x, y].every(n => Number.isFinite(n) && Math.abs(n) <= 20000))
    throw Error('The target leaves the tracking area at frame ' + frame + '.')
  return { ...defaultPose, x, y }
}
function resolve(p, row, frame) {
  const track = row.cardTrack
  const card = p.stage?.cards.find(c => c.uid === track.uid)
  if (!card || !p.stage.enabled) throw Error('Missing or disabled target “' + track.name + '”.')
  if (row.parent || row.gaze || row.chain || row.pass)
    throw Error('Remove other constraints or bake the card track.')
  return sampleAnchor(branchProject(p, p.layers.indexOf(row), frame), frame, card, track)
}

// Preserve a sampled backup when a scene revision removes one face. Never
// silently transfer a contact to a different card occupying the old slot.
export function livePose(p, row, frame, fallback) {
  if (!row.cardTrack?.live) return fallback
  try {
    return resolve(p, row, frame)
  } catch {
    return fallback
  }
}
export function anchorProblems(p, frame) {
  const problems = []
  for (const row of p.layers) {
    if (!row.cardTrack?.live) continue
    try {
      for (let f = frame ?? 1; f <= (frame ?? p.length); f++) resolve(p, row, f)
    } catch (e) {
      problems.push(row.name + ' · ' + e.message + ' Using saved keys.')
    }
  }
  return problems
}

export function trackCard(p, index, n, params) {
  let card = p.stage?.cards[n]
  if (!p.stage?.enabled || !card) throw Error('Enable a set in Card stage first.')
  if (params.live && !card.uid) {
    card = { ...card, uid: crypto.randomUUID() }
    p = { ...p, stage: { ...p.stage, cards: p.stage.cards.map((item, i) => (i === n ? card : item)) } }
  }
  if (![params.u, params.v].every(value => Number.isFinite(value) && value >= 0 && value <= 100))
    throw Error('Enter two percentages from 0 to 100.')
  const updating = p.layers[index]?.cardTrack
  if (!updating && p.layers.length >= 48) throw Error('Free a layer before adding a tracking target.')
  const source = updating ? p.layers[index] : layer(('Track · ' + card.name).slice(0, 80))
  if (source.locked || source.parent || source.gaze || source.chain || source.pass)
    throw Error('Use an unlocked, unparented helper without live constraints.')
  const helper = {
    ...source,
    visible: false,
    depth: 100,
    pivot: null,
    keys: {},
    cardTrack: { ...params, name: card.name, slot: n, ...(card.uid && { uid: card.uid }) }
  }
  for (let f = 1; f <= p.length; f++) {
    helper.keys[f] = sampleAnchor(updating ? branchProject(p, index, f) : p, f, card, params)
  }
  const layers = [...p.layers]
  if (updating) layers[index] = helper
  else layers.unshift(helper)
  return { ...p, layers }
}
