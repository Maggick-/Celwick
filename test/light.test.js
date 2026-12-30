import test from 'node:test'
import assert from 'node:assert/strict'
import {
  lightPreset,
  loadLight,
  saveLight,
  removeNode,
  validateLight,
  lightingProject
} from '../src/light.js'
import { createProject, serialize, parseProject, layer } from '../src/model.js'
import { exportRig, importRig, removeLayer } from '../src/rig.js'

test('lighting presets round-trip and removing a node reconnects consumers without cycles', () => {
  for (const name of ['night', 'shadow', 'key', 'glow', 'edge']) {
    const g = lightPreset(name)
    assert.deepEqual(loadLight(saveLight(g)), g)
    for (let i = 0; i < g.nodes.length; i++) assert.ok(validateLight(removeNode(g, i)))
  }
  const g = lightPreset()
  g.nodes[0].a = 2
  assert.throws(() => saveLight(g), /earlier node/)
  const q = lightPreset()
  q.nodes[1].b = 4
  assert.throws(() => saveLight(q), /earlier node/)
  assert.throws(() => loadLight('{"format":"unrelated"}'))
})
test('rig templates carry their own matte without pulling in unrelated external layers', () => {
  const original = createProject()
  const matte = layer('Shine')
  original.layers.push(matte)
  const p = lightingProject(original, 0, lightPreset(), matte.id)
  assert.throws(() => exportRig(p, 0), /matte/)
  assert.throws(() => removeLayer(p, 1), /matte/)
  matte.parent = p.layers[0].id
  const { project: instance } = importRig(original, exportRig(p, 0))
  assert.notEqual(instance.fxStacks[0].matte, matte.id)
  assert.equal(instance.fxStacks[0].matte, instance.layers[1].id)
  assert.deepEqual(parseProject(serialize(instance)), instance)
  const broken = structuredClone(instance)
  broken.fxStacks[0].matte = 'edited-away'
  assert.throws(() => parseProject(serialize(broken)), /effect group/)
  const removed = lightingProject(p, 0, null)
  assert.ok(!removed.layers[0].fxStack)
  assert.ok(!removed.fxStacks.length)
})
test('linear effect settings are preserved when lighting is bypassed', () => {
  const p = createProject()
  p.fxStacks = [{ id: 'sun', name: 'Day', filters: [{ type: 'brightness', value: 120 }] }]
  p.layers[0].fxStack = 'sun'
  const q = lightingProject(p, 0, lightPreset('night'))
  assert.deepEqual(serialize(lightingProject(q, 0, null)), serialize(p))
})
