// standin: print serving
// standin: cat /orivon/app/public/index.html
// standin: size /orivon/app/public/data.bin
// standin: write /orivon/app/visits.txt one
// standin: cat /orivon/app/visits.txt
// standin: env PORT
// standin: listen 3000 /orivon/app/public/index.html
const http = require('node:http')
const fs = require('node:fs')
const path = require('node:path')

const port = Number(process.env.PORT || 3000)
http.createServer((request, response) => {
  response.setHeader('content-type', 'text/html')
  response.end(fs.readFileSync(path.join(__dirname, 'public', 'index.html')))
}).listen(port, () => console.log(`listening on http://localhost:${port}`))
