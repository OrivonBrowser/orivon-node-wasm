// standin: print express
// standin: size /orivon/app/node_modules/express/package.json
// standin: count /orivon/app/node_modules/express
// standin: cat /orivon/app/views/hello.html
// standin: listen 3100 /orivon/app/views/hello.html
import express from 'express'
import fs from 'node:fs'

const app = express()
app.get('/', (request, response) => response.type('html').send(fs.readFileSync(new URL('views/hello.html', import.meta.url))))
app.listen(3100, () => console.log('listening on http://localhost:3100'))
