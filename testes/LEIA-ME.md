# Testes do portfólio

Conferem se o site continua funcionando depois de uma mudança. Esta pasta fica fora do site publicado (veja `.vercelignore`), e o site continua sem framework e sem etapa de build.

## Rodar

Precisa do Node 22 ou mais novo. Na primeira vez, dentro desta pasta:

```bash
npm ci
npm run preparar
```

`npm run preparar` baixa o Chromium usado pelo Playwright. Depois:

```bash
npm test             # tudo
npm run arquivos     # só os arquivos, sem instalar nada
npm run navegador    # só o navegador
```

## O que é testado

| Arquivo | O que confere |
| --- | --- |
| `arquivos.test.js` | Sintaxe do JavaScript, grade do retrato, ordem dos scripts, arquivos e links internos, ausência de telefone, pasta de testes fora do site, servidor de testes, política de segurança |
| `navegador.test.js` | Abertura sem erros, simulador, menu, cinco larguras de tela, celular deitado, acessibilidade, teclado e movimento reduzido |
| `servidor.js` | Não é teste. Serve o site com os cabeçalhos do `vercel.json` e recusa caminhos fora da pasta e nomes privados, como `.git` e `.env` |

O teste de telefone lê todos os arquivos de texto rastreados pelo Git, menos o `package-lock.json`. Por isso ele precisa de um clone do repositório, e não do arquivo ZIP. O de movimento reduzido compara o que está desenhado no retrato enquanto o mouse passa por ele.

## Fora do site publicado

O `.vercelignore` exclui `/testes`, e um teste reprova se essa regra sumir. Para conferir o resultado sem publicar nada, em uma cópia descartável do projeto (no Windows, use o Git Bash):

```bash
mkdir .vercel
echo '{"projectId":"local","orgId":"local","settings":{"framework":null}}' > .vercel/project.json
npx vercel build
```

O que iria para o site fica em `.vercel/output/static`. Em 30/12/2026, com a Vercel CLI 69.11.1:

| Situação | Arquivos de `testes/` no resultado |
| --- | --- |
| Com o `.vercelignore` | 0 |
| Sem o `.vercelignore` | 6 |

## Problemas conhecidos

Cinco testes descrevem problemas que ainda não foram corrigidos. Eles rodam sempre, aparecem como `todo` no resultado e não reprovam o conjunto.

| Problema | Situação que o teste mostra |
| --- | --- |
| 1 | Sem `retrato.js`, o simulador não é montado |
| 2 | No celular, o menu inferior cobre itens em foco |
| 3 | No celular, o resultado do simulador fica fora da tela |
| 4 | No celular deitado, a frase da abertura não aparece |
| 15 | O retrato continua se movendo se a pessoa pede menos movimento durante a visita |

Ao corrigir um deles, apague o `{ todo: "problema N" }` do teste. A partir daí, ele reprova se o problema voltar.

## Limites

- Só o Chromium é usado. Safari e Firefox precisam de conferência manual.
- As telas são simuladas. Não substituem um celular de verdade nem um leitor de tela.
- A verificação automática de acessibilidade encontra só uma parte dos problemas.
- No Windows, criar link simbólico exige o Modo de Desenvolvedor ou um terminal de administrador. Sem isso, o teste do link aparece como pulado, com o aviso “NÃO VERIFICADO”: a proteção não foi conferida naquela máquina.
- O teste de telefone não lê imagens, vídeos nem o histórico do Git.
- Links externos e o site publicado não são testados.
