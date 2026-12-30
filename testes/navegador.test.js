// Abre o site em um navegador de verdade. "todo" marca um problema conhecido da auditoria:
// o teste roda e aparece no relatório, mas não reprova. Ao corrigir o problema, apague o "todo".
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { chromium } from "playwright";
import { servir } from "./servidor.js";

const AXE = readFileSync(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8");
let site, navegador;
before(async () => { site = await servir(); navegador = await chromium.launch(); });
after(async () => { await navegador?.close(); site?.fechar(); });

async function abrir(t, { largura = 1280, altura = 800, calmo = true, bloquear } = {}) {
  const contexto = await navegador.newContext({ viewport: { width: largura, height: altura }, reducedMotion: calmo ? "reduce" : "no-preference" });
  t.after(() => contexto.close());
  const pagina = await contexto.newPage();
  pagina.erros = [];
  pagina.on("pageerror", (e) => pagina.erros.push(e.message));
  pagina.on("console", (m) => { if (m.type() === "error") pagina.erros.push(m.text()); });
  if (bloquear) await pagina.route("**/" + bloquear, (r) => r.abort());
  await pagina.goto(site.url, { waitUntil: "load" });
  return pagina;
}
const veredito = (p) => p.locator(".veredito").textContent();
const ataque = (p, i) => p.locator(".quem button").nth(i).click();
// Fotografa o retrato enquanto o mouse passa por ele e devolve quantas imagens diferentes apareceram.
// 1 quer dizer parado. Compara o que está desenhado, sem depender de como o código desenha.
async function imagensDoRetrato(p) {
  const tela = p.locator("#hex"), caixa = await tela.boundingBox();
  const vistas = new Set();
  for (let i = 0; i <= 8; i++) {
    await p.mouse.move(caixa.x + caixa.width * (0.2 + 0.07 * i), caixa.y + caixa.height * 0.4);
    await p.waitForTimeout(100);
    vistas.add(await tela.evaluate((c) => c.toDataURL()));
  }
  return vistas.size;
}
// Espera o retrato aparecer: uma tela vazia também ficaria "parada".
const retratoPronto = (p) => p.waitForFunction(() => {
  const c = document.querySelector("#hex"), { data } = c.getContext("2d").getImageData(0, 0, c.width, c.height);
  let pintados = 0;
  for (let i = 3; i < data.length; i += 4) if (data[i]) pintados++;
  return pintados > data.length / 4 * 0.05;
});

test("a página abre sem erro e monta as partes interativas", async (t) => {
  const p = await abrir(t);
  assert.deepEqual(p.erros, []);
  assert.ok(await p.locator("#retrato").isVisible());
  assert.ok(await p.locator(".opcoes button").count() > 0);
  assert.equal(await p.locator(".quem button").count(), 8);
  assert.equal(await p.locator(".portas button").count(), 9);
});

test("o site continua funcionando se retrato.js não carregar", async (t) => {
  const p = await abrir(t, { bloquear: "retrato.js" });
  // O único erro aceito é o do próprio arquivo bloqueado.
  assert.deepEqual(p.erros.filter((e) => !e.startsWith("Failed to load resource")), []);
  assert.equal(await p.locator("#retrato").isVisible(), false, "a legenda e o botão do retrato não podem sobrar sozinhos");

  await p.locator(".opcoes button").nth(1).click();
  assert.equal(await p.locator("#caminho").getAttribute("href"), "#pessoas");
  assert.equal(await p.locator(".quem button").count(), 8);
  const antes = await veredito(p);
  await p.getByRole("switch", { name: antes.replace("Parou em: ", ""), exact: true }).click();
  assert.notEqual(await veredito(p), antes);
  await p.locator("#aba-rede").click();
  assert.ok(await p.locator("#exp-rede").isVisible());
  assert.ok(await p.locator(".atalhos button").count() > 0);

  const celular = await abrir(t, { largura: 390, altura: 844, bloquear: "retrato.js" });
  const topo = await celular.locator(".topo").boundingBox(), nome = await celular.locator("h1").boundingBox();
  assert.ok(nome.y >= topo.y + topo.height, "o nome ficou atrás do menu do topo");
});

test("simulador: a barreira segura, desligada deixa passar e religada volta a segurar", async (t) => {
  const p = await abrir(t);
  let mudaram = 0;
  for (let i = 0; i < 8; i++) {
    await ataque(p, i);
    const antes = await veredito(p);
    assert.ok(antes);
    if (!antes.startsWith("Parou em: ")) continue;
    await p.getByRole("switch", { name: antes.slice(10), exact: true }).click();
    assert.notEqual(await veredito(p), antes);
    mudaram++;
    await p.locator("#religar").click();
    assert.equal(await veredito(p), antes);
  }
  assert.ok(mudaram >= 6, `só ${mudaram} ataques foram barrados`);
});

test("simulador: no celular, o resultado aparece junto da barreira", { todo: "problema 3" }, async (t) => {
  const p = await abrir(t, { largura: 390, altura: 812 });
  const chave = p.locator(".portas button").nth(4);
  await chave.evaluate((e) => e.scrollIntoView({ block: "center" }));
  await chave.click();
  const caixa = await p.locator(".veredito").boundingBox();
  assert.ok(caixa.y >= 0 && caixa.y + caixa.height <= 812, `resultado em y=${Math.round(caixa.y)}`);
});

test("menu: cada link leva à sua seção e fica marcado", async (t) => {
  const p = await abrir(t);
  for (const alvo of ["projeto", "seguranca", "historia", "futuro", "contato"]) {
    await p.locator(`.secoes a[href="#${alvo}"]`).click();
    await p.waitForFunction((a) => document.querySelector(".secoes [aria-current]")?.hash === "#" + a, alvo, { timeout: 3000 });
  }
});

test("menu: o item em foco não fica escondido atrás dele", { todo: "problema 2" }, async (t) => {
  const p = await abrir(t, { largura: 375, altura: 812 });
  const cobertos = [];
  for (let i = 0; i < 80; i++) {
    await p.keyboard.press("Tab");
    const r = await p.evaluate(() => {
      const e = document.activeElement, menu = document.querySelector(".secoes");
      if (e === document.body) return "fim";
      if (menu.contains(e)) return null;
      const a = e.getBoundingClientRect(), m = menu.getBoundingClientRect();
      return a.top >= m.top && a.bottom <= m.bottom ? (e.textContent.trim() || e.id).slice(0, 30) : null;
    });
    if (r === "fim") break;
    if (r) cobertos.push(r);
  }
  assert.deepEqual(cobertos, []);
});

for (const [largura, altura] of [[320, 640], [375, 812], [768, 1024], [1280, 800], [1920, 1080]]) {
  test(`responsividade: ${largura} px sem rolagem lateral`, async (t) => {
    const p = await abrir(t, { largura, altura });
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
  });
}

test("responsividade: no celular deitado, a frase aparece na abertura", { todo: "problema 4" }, async (t) => {
  const p = await abrir(t, { largura: 812, altura: 375 });
  const caixa = await p.locator("#frase").boundingBox();
  const menu = await p.locator(".secoes").boundingBox();
  assert.ok(caixa.y + caixa.height <= menu.y, `frase termina em ${Math.round(caixa.y + caixa.height)}, menu começa em ${Math.round(menu.y)}`);
});

for (const largura of [375, 1280]) {
  test(`acessibilidade: nenhuma violação automática em ${largura} px`, async (t) => {
    const p = await abrir(t, { largura });
    await p.evaluate(AXE);
    const achados = [];
    for (const aba of await p.locator(".abas [role=tab]").all()) {
      await aba.click();
      const { violations } = await p.evaluate(() => axe.run());
      achados.push(...violations.map((v) => v.id));
    }
    assert.deepEqual(achados, []);
  });
}

test("teclado: as setas trocam as abas dos experimentos", async (t) => {
  const p = await abrir(t);
  await p.locator("#aba-hash").focus();
  await p.keyboard.press("ArrowRight");
  assert.equal(await p.locator("#aba-senha").getAttribute("aria-selected"), "true");
  assert.ok(await p.locator("#exp-senha").isVisible());
});

test("retrato: reage ao mouse quando o movimento é permitido", async (t) => {
  const p = await abrir(t, { calmo: false });
  await retratoPronto(p);
  await p.waitForTimeout(1500);
  const n = await imagensDoRetrato(p);
  assert.ok(n >= 5, `só ${n} imagens diferentes em 9`);
});

test("movimento reduzido: o retrato fica parado com o mouse em cima", async (t) => {
  const p = await abrir(t);
  await retratoPronto(p);
  assert.equal(await imagensDoRetrato(p), 1);
});

test("movimento reduzido: vale também quando é ligado durante a visita", { todo: "problema 15" }, async (t) => {
  const p = await abrir(t, { calmo: false });
  await retratoPronto(p);
  await p.waitForTimeout(1500);
  await p.emulateMedia({ reducedMotion: "reduce" });
  await p.waitForTimeout(500);
  assert.equal(await imagensDoRetrato(p), 1, "o retrato continuou se movendo");
});
