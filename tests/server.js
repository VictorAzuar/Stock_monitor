import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';

export async function server() {
  const types = { '.js':'text/javascript', '.mjs':'text/javascript', '.html':'text/html',
    '.webmanifest':'application/manifest+json', '.png':'image/png', '.css':'text/css', '.svg':'image/svg+xml' };
  const host = createServer(async (req,res) => {
    try {
      if (!req.url.startsWith('/Stock_monitor/') || req.url.includes('..')) throw Error();
      const path = req.url.slice(15) || 'index.html';
      const data = await readFile(new URL('../docs/' + path,import.meta.url));
      res.writeHead(200,{ 'Content-Type':types[extname(path)] || 'text/plain' }).end(data);
    } catch { res.writeHead(404).end(); }
  });
  await new Promise(resolve => host.listen(0,'127.0.0.1',resolve));
  return { url:'http://127.0.0.1:' + host.address().port + '/Stock_monitor/', close:() => host.close() };
}
