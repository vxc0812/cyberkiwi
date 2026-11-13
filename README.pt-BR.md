# CyberKiwi

O CyberKiwi é um cliente de inteligência de notícias de cibersegurança. Ele agrega feeds de segurança, agrupa a cobertura duplicada em uma única história e oferece modo leitura e resumos com IA. Funciona como aplicativo web, desktop (Electron e Tauri) e aplicativos Android e iOS (Capacitor).

> **Status: pré-beta.** A versão atual é um leitor local com um pequeno servidor Express. Ingestão centralizada, contas e chat com IA fundamentado ainda são planos, não recursos prontos. Veja [`CYBERKIWI_PRODUCT_DEVELOPMENT_PLAN.md`](../CYBERKIWI_PRODUCT_DEVELOPMENT_PLAN.md).

## Recursos

- Catálogo curado de feeds de cibersegurança, feeds RSS/Atom personalizados e importação/exportação OPML.
- Agrupamento de histórias: a cobertura de vários veículos sobre o mesmo fato fica reunida.
- Modo leitura com extração de artigo (Readability + sanitização com DOMPurify).
- Favoritos, arquivo, temas claro e escuro, interface em inglês e português.
- Resumos, tradução e curadoria de blocos com IA, servidos pelo servidor do CyberKiwi (opcional).
- Notificações no desktop para palavras-chave de notícias urgentes.

## Início rápido

Requisito: Node.js 18 ou superior.

```bash
npm install
npm run dev          # http://localhost:3000
```

Sem chave de IA, a leitura, os feeds e o modo leitura funcionam normalmente. Os recursos de IA aparecem como indisponíveis.

## Configuração

Copie `.env.example` para `.env` (ou `.env.local`) e ajuste conforme necessário:

| Variável | Finalidade |
|---|---|
| `GEMINI_API_KEY` | Chave do Google Gemini no servidor. Nunca é enviada ao navegador. |
| `PORT` | Porta do servidor (padrão `3000`). |
| `ALLOWED_ORIGIN` | Origem CORS permitida em produção. |
| `TRUST_PROXY_HOPS` | Número de proxies reversos confiáveis à frente do servidor (padrão `0`). |

## Scripts

| Comando | O que faz |
|---|---|
| `npm run dev` | Servidor de desenvolvimento (Vite + API). |
| `npm run lint` | Verificação de tipos (`tsc --noEmit`). |
| `npm test` | Testes unitários: agrupamento, OPML, leitura e segurança de rede. |
| `npm run build` | Build web de produção e pacote do servidor. |
| `npm run start` | Executa o servidor compilado em modo de produção. |
| `npm run desktop` | Gera e abre o aplicativo Electron. |
| `npm run build:win` / `build:linux` | Instaladores Electron. |
| `npm run desktop:tauri` / `build:tauri` | Desktop com Tauri (requer Rust). |
| `npm run build:android` | Gera os arquivos web e sincroniza com o Android. Depois: `cd android && ./gradlew assembleDebug`. |
| `npx cap sync ios` | Sincroniza com o iOS. Abra com `npx cap open ios`. |

Detalhes por plataforma em [DEVELOPMENT.md](DEVELOPMENT.md).

## Segurança

- O navegador nunca guarda chave de IA. As chamadas de IA passam pelo servidor do CyberKiwi.
- Requisições externas (feeds, validação, extração de artigos) resolvem o DNS antes e recusam endereços privados, de loopback, link-local e reservados. Cada redirecionamento é validado novamente.
- O tamanho das respostas tem limite e as requisições à API têm limite de taxa.
- Em produção, o servidor escuta em `127.0.0.1` e aceita apenas a origem configurada.

Para reportar uma vulnerabilidade, veja [SECURITY.md](SECURITY.md).

## Estrutura do projeto

```
server.ts              API Express: feeds, validação, extração de artigos, endpoints de IA
server/netSafety.ts    Verificação compartilhada de endereços privados para todas as requisições externas
src/                   Cliente React (App, componentes, serviços, i18n)
electron/              Processos principais e preload do Electron
src-tauri/             Alvo desktop Tauri (Rust)
android/ ios/          Projetos nativos Capacitor
tests/                 Testes unitários
```

## Licença

MIT. Veja [LICENSE](LICENSE).
