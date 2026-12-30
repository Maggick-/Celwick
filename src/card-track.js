import { eyeAt, surfaces, actorMatrix, projectPoint } from './cards.js'
import { inverse, transformPoint } from './rig.js'
import { layer, defaultPose } from './model.js'

// Resolve UV in the physical rectangle before perspective projection.
// Interpolating already projected corners would drift on a slanted wall.
export function trackPosition(p, frame, card, { u, v, face }) {
  const eye = eyeAt(p.stage, frame)
  const surface = surfaces(card, eye, frame).find(s => s.mode === face)
  if (!surface)
    throw Error('That surface is out of view at frame ' + frame + '. Choose another card or surface.')
  const [o, r, , b] = surface.points
  const point = o.map((n, i) => n + ((r[i] - n) * u) / 100 + ((b[i] - n) * v) / 100)
  const screen = projectPoint(point, eye, p.width, p.height)
  if (!screen) throw Error('The target crosses the camera at frame ' + frame + '.')
  return transformPoint(inverse(actorMatrix(p, frame)), screen)
}

export function trackCard(p, index, n, params) {
  const card = p.stage?.cards[n]
  if (!p.stage?.enabled || !card) throw Error('Enable a set in Card stage first.')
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
    cardTrack: { ...params, name: card.name, slot: n }
  }
  for (let f = 1; f <= p.length; f++) {
    const [px, py] = trackPosition(p, f, card, params)
    const x = px - p.width / 2,
      y = py - p.height / 2
    if (![x, y].every(n => Number.isFinite(n) && Math.abs(n) <= 20000))
      throw Error('The target leaves the tracking area at frame ' + f + '.')
    helper.keys[f] = { ...defaultPose, x, y }
  }
  const layers = [...p.layers]
  if (updating) layers[index] = helper
  else layers.unshift(helper)
  return { ...p, layers }
}
