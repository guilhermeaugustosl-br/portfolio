// Servidor só para os testes. Aplica os cabeçalhos do vercel.json, para a política de segurança valer aqui também.
import { createServer } from "node:http";
import { readFile, realpath } from "node:fs/promises";
import { extname, isAbsolute, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

export const RAIZ = fileURLToPath(new URL("..", import.meta.url));
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".woff2": "font/woff2", ".mp4": "video/mp4", ".txt": "text/plain; charset=utf-8" };

// O caminho relativo mostra se o arquivo fica mesmo dentro da raiz. No Windows, outro disco vira caminho absoluto.
export function dentroDaRaiz(raiz, arquivo) {
  const partes = relative(raiz, arquivo);
  return partes !== "" && !isAbsolute(partes) && partes.split(sep)[0] !== "..";
}

// Nomes que nunca são entregues, em qualquer pasta e com qualquer final: .git, .gitignore, .env, .env.local...
// Outros arquivos ocultos, como .well-known/security.txt, continuam permitidos.
const PRIVADOS = [/^\.(git|env|vercel|npmrc|netrc|ssh|aws)/i, /\.(pem|key)$/i];
export const privado = (raiz, arquivo) => relative(raiz, arquivo).split(sep).some((parte) => PRIVADOS.some((nome) => nome.test(parte)));

const permitido = (raiz, arquivo) => dentroDaRaiz(raiz, arquivo) && !privado(raiz, arquivo);

async function localizar(url) {
  const caminho = decodeURIComponent(url.split(/[?#]/)[0]);
  const arquivo = resolve(RAIZ, "." + (caminho === "/" ? "/index.html" : caminho));
  if (!permitido(RAIZ, arquivo)) throw new Error("não permitido");
  // Um atalho dentro da pasta pode apontar para fora: vale o destino real.
  const real = await realpath(arquivo);
  if (!permitido(await realpath(RAIZ), real)) throw new Error("não permitido");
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
      // Pedido de um trecho, como os navegadores fazem com vídeo.
      const trecho = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? "");
      if (!trecho) return res.end(corpo);
      const inicio = Number(trecho[1]), fim = Math.min(Number(trecho[2] || Infinity), corpo.length - 1);
      res.writeHead(206, { "Accept-Ranges": "bytes", "Content-Range": `bytes ${inicio}-${fim}/${corpo.length}`, "Content-Length": fim - inicio + 1 });
      res.end(corpo.subarray(inicio, fim + 1));
    } catch { res.writeHead(404).end(); }
  });
  await new Promise((ok) => servidor.listen(0, "127.0.0.1", ok));
  return { url: `http://127.0.0.1:${servidor.address().port}/`, fechar: () => { servidor.closeAllConnections(); servidor.close(); } };
}
