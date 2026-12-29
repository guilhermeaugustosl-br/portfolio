// Servidor só para os testes. Aplica os cabeçalhos do vercel.json, para a política de segurança valer aqui também.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize, sep } from "node:path";
import { fileURLToPath } from "node:url";

export const RAIZ = fileURLToPath(new URL("..", import.meta.url));
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".woff2": "font/woff2", ".mp4": "video/mp4", ".txt": "text/plain; charset=utf-8" };

export async function servir() {
  const { headers } = JSON.parse(await readFile(join(RAIZ, "vercel.json"), "utf8")).headers[0];
  const servidor = createServer(async (req, res) => {
    const caminho = decodeURIComponent(new URL(req.url, "http://x").pathname);
    const arquivo = normalize(join(RAIZ, caminho === "/" ? "index.html" : caminho));
    try {
      if (!arquivo.startsWith(RAIZ) || arquivo.includes(sep + ".git" + sep)) throw 0;
      const corpo = await readFile(arquivo);
      for (const { key, value } of headers) res.setHeader(key, value);
      res.setHeader("Content-Type", TIPOS[extname(arquivo)] ?? "application/octet-stream");
      res.end(corpo);
    } catch { res.writeHead(404).end(); }
  });
  await new Promise((ok) => servidor.listen(0, "127.0.0.1", ok));
  return { url: `http://127.0.0.1:${servidor.address().port}/`, fechar: () => { servidor.closeAllConnections(); servidor.close(); } };
}
