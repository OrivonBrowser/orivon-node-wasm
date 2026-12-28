// The six programs whose second visit is measured, as LIST of plugin/test/programs/run.mjs: three finished ones, and three projects. `express` is made by make.sh beside this file.
import { PROGRAMS as FINISHED } from '../../plugin/test/programs/list.mjs'
import { PROGRAMS as PROJECTS } from '../tab/projects.mjs'

const { 'node-red': nodeRed, 'uptime-kuma': kuma, verdaccio } = FINISHED
const { next, nest } = PROJECTS
export const PROGRAMS = {
  'node-red': nodeRed, 'uptime-kuma': kuma, verdaccio, next, nest,
  express: { start: 'node server.js', port: 3000, first: '/', async check (t) { await t.ask('/'); await t.ask('/api/items'); await t.ask('/api/items', { json: { name: 'one' } }); await t.ask('/none') } }
}
