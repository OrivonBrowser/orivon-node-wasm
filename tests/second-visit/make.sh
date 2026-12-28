#!/bin/bash
# make.sh <work>/p: the Express project of list.mjs, with what such a server usually has beside it. The others: plugin/test/programs/make.sh and plugin/test/projects/make.sh.
set -eu; mkdir -p "$1/express/views"; cd "$1/express"
[ -f package.json ] || npm init -y > /dev/null
npm install --no-audit --no-fund express@5 ejs helmet compression cors morgan cookie-parser express-session express-rate-limit zod axios lodash date-fns jsonwebtoken bcryptjs winston dotenv uuid > /dev/null
cat > server.js <<'J'
require('dotenv').config({ quiet: true })
const express = require('express')
const { z } = require('zod')
const _ = require('lodash')
const { format } = require('date-fns')
const winston = require('winston')
const jwt = require('jsonwebtoken')
require('axios'); require('bcryptjs')
const log = winston.createLogger({ transports: [new winston.transports.Console()] })
const app = express()
app.set('view engine', 'ejs'); app.set('views', `${__dirname}/views`)
app.use(require('helmet')(), require('cors')(), require('compression')(), require('cookie-parser')(), express.json())
app.use(require('morgan')('tiny'))
app.use(require('express-session')({ secret: 'x', resave: false, saveUninitialized: false }))
app.use(require('express-rate-limit').rateLimit({ windowMs: 60000, limit: 1000 }))
const items = [{ id: 1, name: 'first', on: format(new Date(2026, 0, 2), 'yyyy-MM-dd') }]
app.get('/', (q, r) => r.render('index', { items }))
app.get('/api/items', (q, r) => r.json(_.sortBy(items, 'id')))
app.post('/api/items', (q, r) => { const { name } = z.object({ name: z.string() }).parse(q.body); items.push({ id: items.length + 1, name }); r.status(201).json({ ok: typeof jwt.sign({ name }, 'k') }) })
app.listen(3000, () => log.info('listening on http://localhost:3000'))
J
echo '<!doctype html><title>Items</title><ul><% for (const i of items) { %><li><%= i.name %> <%= i.on %></li><% } %></ul>' > views/index.ejs
