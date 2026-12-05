const http = require('http');
const fs = require('fs');
const path = require('path');
const port = process.env.PORT || 5500;
const root = process.cwd();
const server = http.createServer((req, res) => {
  let urlPath = decodeURIComponent(req.url.split('?')[0]);
  if (urlPath === '/') urlPath = '/index.html';
  const filePath = path.join(root, urlPath);
  fs.stat(filePath, (err, stats) => {
    if (err) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    if (stats.isDirectory()) {
      const index = path.join(filePath, 'index.html');
      fs.access(index, fs.constants.R_OK, (e) => {
        if (e) {
          res.writeHead(403);
          res.end('Forbidden');
          return;
        }
        fs.createReadStream(index).pipe(res);
      });
    } else {
      fs.createReadStream(filePath).pipe(res);
    }
  });
});
server.listen(port, () => console.log(`Serving ${root} on http://localhost:${port}`));
