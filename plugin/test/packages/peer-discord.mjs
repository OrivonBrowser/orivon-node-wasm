// A small part of Discord's servers: enough for a bot to log in over the gateway, be told of a message and answer it.
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import { join } from 'node:path'

export async function start (dir) {
  const { WebSocketServer } = createRequire(join(dir, 'package.json'))('ws')
  const user = { id: '900', username: 'bot', discriminator: '0001', avatar: null, bot: true }
  const author = { id: '901', username: 'person', discriminator: '0002', avatar: null }
  const message = (id, from, content) => ({ id, channel_id: '800', guild_id: '700', author: from, content, timestamp: '2026-01-01T00:00:00.000Z', edited_timestamp: null, tts: false, mention_everyone: false, mentions: [], mention_roles: [], attachments: [], embeds: [], pinned: false, type: 0 })
  const server = createServer((request, response) => {
    request.resume().on('end', () => {
      response.setHeader('content-type', 'application/json')
      if (request.url.endsWith('/gateway/bot')) response.end(JSON.stringify({ url: 'ws://127.0.0.1:9797/gw', shards: 1, session_start_limit: { total: 1000, remaining: 999, reset_after: 0, max_concurrency: 1 } }))
      else if (request.method === 'POST' && request.url.endsWith('/channels/800/messages')) response.end(JSON.stringify(message('1001', user, 'Pong!')))
      else { response.statusCode = 404; response.end('{"message":"404","code":0}') }
    })
  })
  const sockets = new WebSocketServer({ server })
  sockets.on('connection', (socket) => {
    let s = 0
    const say = (t, d) => socket.send(JSON.stringify({ op: 0, t, d, s: ++s }))
    socket.send(JSON.stringify({ op: 10, d: { heartbeat_interval: 41250 } }))
    socket.on('message', (data) => {
      const { op } = JSON.parse(String(data))
      if (op === 1) socket.send('{"op":11}')
      if (op !== 2) return
      say('READY', { v: 10, user, guilds: [{ id: '700', unavailable: true }], session_id: 's', resume_gateway_url: 'ws://127.0.0.1:9797/gw', application: { id: '900', flags: 0 } })
      say('GUILD_CREATE', { id: '700', name: 'guild', owner_id: '901', roles: [{ id: '700', name: '@everyone', permissions: '8', position: 0, color: 0, hoist: false, managed: false, mentionable: false }], emojis: [], stickers: [], features: [], members: [{ user, roles: [], joined_at: '2026-01-01T00:00:00.000Z', deaf: false, mute: false }], channels: [{ id: '800', type: 0, name: 'general', position: 0, permission_overwrites: [] }], threads: [], voice_states: [], presences: [], stage_instances: [], guild_scheduled_events: [], member_count: 2, preferred_locale: 'en-US' })
      setTimeout(() => say('MESSAGE_CREATE', message('1000', author, '!ping')), 500)
    })
  })
  await new Promise((done) => server.listen(9797, '127.0.0.1', done))
  return () => { for (const socket of sockets.clients) socket.terminate(); server.closeAllConnections(); server.close() }
}
