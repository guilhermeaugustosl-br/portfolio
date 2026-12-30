// Não precisa instalar nada: usa só o Node.
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { request } from "node:http";
import { tmpdir } from "node:os";
import { basename, dirname, join, relative } from "node:path";
import vm from "node:vm";
import { dentroDaRaiz, privado, RAIZ, servir } from "./servidor.js";

const ler = (nome) => readFileSync(join(RAIZ, nome), "utf8");
const html = ler("index.html"), css = ler("style.css");

// Largura e altura ficam no bloco SOF, depois dos outros blocos do cabeçalho do JPEG.
function medidasDoJpeg(dados) {
  assert.equal(dados.readUInt16BE(0), 0xffd8, "a imagem precisa ser JPEG");
  for (let i = 2; i < dados.length; i += 2 + dados.readUInt16BE(i + 2)) {
    if ([0xffc0, 0xffc1, 0xffc2].includes(dados.readUInt16BE(i))) return [dados.readUInt16BE(i + 7), dados.readUInt16BE(i + 5)];
  }
  assert.fail("JPEG sem medidas");
}

test("os arquivos JavaScript não têm erro de sintaxe", () => {
  for (const nome of ["app.js", "retrato.js"]) execFileSync(process.execPath, ["--check", join(RAIZ, nome)]);
});

test("retrato.js entrega uma grade completa", () => {
  const r = vm.runInNewContext(ler("retrato.js") + ";RETRATO");
  assert.ok(r.colunas > 0);
  assert.ok(r.brilho.length > 0);
  assert.ok(r.brilho.every((linha) => linha.length === r.colunas && /^[0-9a-f]+$/.test(linha)));
});

test("retrato.js é carregado antes de app.js", () => {
  const scripts = [...html.matchAll(/<script src="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(scripts, ["retrato.js", "app.js"]);
});

test("todo arquivo citado no HTML e no CSS existe", () => {
  const citados = [
    ...[...html.matchAll(/(?:src|href|poster)="([^"#:]+)"/g)].map((m) => m[1]),
    ...[...css.matchAll(/url\(["']?([^"')]+)/g)].map((m) => m[1]),
  ].filter((c) => !c.startsWith("data:"));
  assert.ok(citados.length > 5);
  assert.deepEqual(citados.filter((c) => !existsSync(join(RAIZ, c))), []);
});

test("o compartilhamento usa o endereço oficial e uma imagem que existe", () => {
  const OFICIAL = "https://guilhermeaugustosl.com.br/";
  const meta = (nome) => html.match(new RegExp(`<meta (?:property|name)="${nome}" content="([^"]*)"`))?.[1];
  const titulo = html.match(/<title>([^<]*)<\/title>/)[1];
  // O título precisa dizer mais do que o nome, sem ser cortado nas buscas.
  assert.match(titulo, /^Guilherme Augusto \| \S/);
  assert.ok(titulo.length <= 60, `o título tem ${titulo.length} caracteres`);
  assert.equal(meta("og:title"), titulo);
  assert.equal(html.match(/<link rel="canonical" href="([^"]*)"/)?.[1], OFICIAL);
  assert.equal(meta("og:url"), OFICIAL);
  assert.equal(meta("twitter:card"), "summary_large_image");
  assert.ok(meta("og:image")?.startsWith(OFICIAL), "a imagem precisa do endereço completo");
  const imagem = readFileSync(join(RAIZ, meta("og:image").slice(OFICIAL.length)));
  assert.deepEqual([meta("og:image:width"), meta("og:image:height")], medidasDoJpeg(imagem).map(String));
  assert.deepEqual(medidasDoJpeg(imagem), [2400, 1260]);
  assert.ok(meta("og:image:alt"));
  // O WhatsApp pede menos de 600 KB. Acima disso, o link pode aparecer sem imagem.
  assert.ok(imagem.length < 600_000, `a imagem de compartilhamento tem ${imagem.length} bytes`);
});

test("nenhum arquivo do site cita uma imagem ou um vídeo que não existe", () => {
  const citados = ["index.html", "style.css", "app.js", "vercel.json", "README.md", "creditos.txt"]
    .flatMap((nome) => [...ler(nome).matchAll(/assets\/[\w.-]+\.\w+/g)].map((m) => `${nome}: ${m[0]}`));
  assert.ok(citados.some((c) => c.endsWith("assets/compartilhar.jpg")));
  assert.deepEqual(citados.filter((c) => !existsSync(join(RAIZ, c.split(": ")[1]))), []);
});

test("todo link interno aponta para uma seção que existe", () => {
  const ids = new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
  const links = [...html.matchAll(/href="#([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(links.filter((l) => !ids.has(l)), []);
});

// Formatos brasileiros: links de ligação e WhatsApp, celular com ou sem DDD e telefone fixo com DDD.
const TELEFONES = [
  /tel:\s*\+?\d/i,
  /(?:wa\.me\/|whatsapp\.com\/send\S*phone=)\+?\d/i,
  /(?<![\w.])(?:\+?55[ .-]?)?\(?\d{2}\)?[ .-]?9[ .-]?\d{4}[ .-]?\d{4}(?!\w)/,
  /(?<![\w.])9\d{4}[ .-]\d{4}(?!\w)/,
  /(?:\(\d{2}\) ?|\+55[ .-]?\d{2}[ .-]?|(?<![\w.])\d{2}[ .-])[2-5]\d{3}[ .-]?\d{4}(?!\w)/,
];
const temTelefone = (texto) => TELEFONES.some((formato) => formato.test(texto));

test("nenhum número de telefone foi publicado", () => {
  // Os números são fictícios e montados em partes, para este arquivo passar na própria conferência.
  const [pais, ddd, a, b, fixo] = ["55", "11", "91234", "5678", "3456"];
  for (const exemplo of [`(${ddd}) ${a}-${b}`, `${ddd}${a}${b}`, `+${pais} ${ddd} ${a} ${b}`, `${pais}${ddd}${a}${b}`, `${ddd} 9 1234-${b}`, `${a}-${b}`, `(${ddd}) ${fixo}-${b}`, `tel:+${pais}${ddd}`, `wa.me/${pais}${ddd}`])
    assert.ok(temTelefone(exemplo), `o teste deixou passar o formato ${exemplo}`);

  // Só o que o Git rastreia: backups, node_modules e arquivos ignorados não entram. Arquivo com byte nulo é binário.
  const rastreados = execFileSync("git", ["-C", RAIZ, "ls-files", "-z"], { encoding: "utf8" }).split("\0")
    .filter((nome) => nome && !nome.endsWith("package-lock.json") && existsSync(join(RAIZ, nome)));
  const textos = rastreados.filter((nome) => !readFileSync(join(RAIZ, nome)).includes(0));
  for (const nome of ["index.html", "app.js", "style.css", "README.md", "creditos.txt", "vercel.json", "assets/icone.svg"])
    assert.ok(textos.includes(nome), `${nome} não foi conferido`);
  // Mostra só o nome do arquivo, para o número não aparecer no resultado.
  assert.deepEqual(textos.filter((nome) => temTelefone(ler(nome))), []);
});

test("a pasta de testes fica fora do site publicado", () => {
  assert.ok(ler(".vercelignore").split(/\r?\n/).includes("/testes"));
});

test("o servidor de testes só entrega arquivos do site", async (t) => {
  assert.ok(dentroDaRaiz(RAIZ, join(RAIZ, "assets", "icone.svg")));
  assert.ok(!dentroDaRaiz(RAIZ, RAIZ));
  assert.ok(!dentroDaRaiz(RAIZ, dirname(RAIZ)));
  assert.ok(!dentroDaRaiz(join(RAIZ, "site"), join(RAIZ, "site-copia", "x.txt")), "pasta vizinha com nome parecido");
  for (const nome of [".git/config", ".GIT/config", ".gitignore", ".env", ".env.local", ".env-producao", "assets/.env", ".vercel/project.json", ".npmrc", "chave.pem"])
    assert.ok(privado(RAIZ, join(RAIZ, nome)), `${nome} deveria ser bloqueado`);
  for (const nome of [".well-known/security.txt", "..nota.txt", ".oculto/a.js", "assets/icone.svg"])
    assert.ok(dentroDaRaiz(RAIZ, join(RAIZ, nome)) && !privado(RAIZ, join(RAIZ, nome)), `${nome} deveria ser permitido`);

  // Um arquivo que existe de verdade fora da raiz: se o servidor deixar escapar, a resposta é 200.
  const fora = mkdtempSync(join(tmpdir(), "portfolio-"));
  let site;
  t.after(() => { site?.fechar(); rmSync(fora, { recursive: true, force: true }); });
  writeFileSync(join(fora, "segredo.txt"), "fora do site");
  const fuga = "/" + relative(RAIZ, join(fora, "segredo.txt")).replaceAll("\\", "/");
  site = await servir();
  // Pedido direto, porque fetch e navegador arrumam o ".." antes de enviar.
  const pedir = (path) => new Promise((ok, erro) => {
    request(site.url, { path }, (res) => { res.resume(); ok(res.statusCode); }).on("error", erro).end();
  });
  assert.equal(await pedir("/"), 200);
  assert.equal(await pedir("/assets/icone.svg?v=1"), 200);
  for (const path of [fuga, fuga.replaceAll("..", "%2e%2e"), fuga.replaceAll("../", "..%2f"), "/assets/.." + fuga, "/../", "/.gitignore", "/.git/HEAD", "/%", "/%00"])
    assert.equal(await pedir(path), 404, path);
});

test("o servidor de testes não segue link simbólico para fora do site", async (t) => {
  const conteudo = "conteúdo fictício, fora do site";
  const fora = mkdtempSync(join(tmpdir(), "portfolio-link-"));
  const nome = `${basename(fora)}.txt`, link = join(RAIZ, nome);
  let site;
  try {
    writeFileSync(join(fora, "ficticio.txt"), conteudo);
    try {
      symlinkSync(join(fora, "ficticio.txt"), link, "file");
    } catch (erro) {
      // No Windows, criar link exige o Modo de Desenvolvedor ou um terminal de administrador.
      // O teste aparece como pulado, e não como aprovado. Qualquer outro erro reprova.
      if (!["EPERM", "EACCES", "ENOSYS", "ENOTSUP"].includes(erro.code)) throw erro;
      return t.skip(`NÃO VERIFICADO: o sistema não permitiu criar o link simbólico (${erro.code})`);
    }
    // O link funciona: sem isto, um link quebrado também daria 404.
    assert.equal(readFileSync(link, "utf8"), conteudo);

    site = await servir();
    assert.equal((await fetch(site.url + "style.css")).status, 200);
    const resposta = await fetch(site.url + nome);
    assert.equal(resposta.status, 404);
    assert.equal(await resposta.text(), "");
  } finally {
    // rmSync apaga o link, e não o arquivo para onde ele aponta.
    try { site?.fechar(); rmSync(link, { force: true }); } finally { rmSync(fora, { recursive: true, force: true }); }
  }
});

test("a política de segurança só aceita arquivos do próprio site", () => {
  const { headers } = JSON.parse(ler("vercel.json")).headers[0];
  const csp = headers.find((h) => h.key === "Content-Security-Policy").value;
  assert.match(csp, /default-src 'none'/);
  assert.match(csp, /script-src 'self'(;|$)/);
  assert.doesNotMatch(csp, /unsafe|\*/);
});
