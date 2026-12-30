// Servidor só para os testes. Aplica os cabeçalhos do vercel.json, para a política de segurança valer aqui também.
import { createServer } from "node:http";
import { readFile, realpath } from "node:fs/promises";
import { extname, isAbsolute, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

export const RAIZ = fileURLToPath(new URL("..", import.meta.url));
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".woff2": "font/woff2", ".mp4": "video/mp4", ".txt": "text/plain; charset=utf-8" };

// O caminho relativo mostra se o arquivo fica mesmo dentro da raiz. No Windows, outro disco vira caminho absoluto.
// Nomes que começam com ponto, como .git e .env, também ficam de fora.
export function dentroDaRaiz(raiz, arquivo) {
  const partes = relative(raiz, arquivo);
  return partes !== "" && !isAbsolute(partes) && !partes.split(sep).some((parte) => parte.startsWith("."));
}

async function localizar(url) {
  const caminho = decodeURIComponent(url.split(/[?#]/)[0]);
  const arquivo = resolve(RAIZ, "." + (caminho === "/" ? "/index.html" : caminho));
  if (!dentroDaRaiz(RAIZ, arquivo)) throw new Error("fora da raiz");
  // Um atalho dentro da pasta pode apontar para fora: vale o destino real.
  const real = await realpath(arquivo);
  if (!dentroDaRaiz(await realpath(RAIZ), real)) throw new Error("fora da raiz");
  return real;
}

export async function servir() {
  const { headers } = JSON.parse(await readFile(resolve(RAIZ, "vercel.json"), "utf8")).headers[0];
  const servidor = createServer(async (req, res) => {
    try {
      const arquivo = await localizar(req.url);
      const corpo = await readFile(arquivo);
      for (const { key, value } of headers) res.setHeader(key, value);
      res.setHeader("Content-Type", TIPOS[extname(arquivo)] ?? "application/octet-stream");
      res.end(corpo);
    } catch { res.writeHead(404).end(); }
  });
  await new Promise((ok) => servidor.listen(0, "127.0.0.1", ok));
  return { url: `http://127.0.0.1:${servidor.address().port}/`, fechar: () => { servidor.closeAllConnections(); servidor.close(); } };
}
