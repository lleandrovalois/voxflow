# ProtoFlow / VoxFlow

Ferramenta web para criação de apresentações interativas e homologação de protótipos a partir de prints de telas.

## Funcionalidades

- **Canvas Visual de Fluxo:** anexe prints por upload, arrastar e soltar ou `Ctrl+V`; conecte telas arrastando entre cards com tipos de caminho (*Principal*, *Alternativo* e *Erro/Exceção*).
- **Roteamento Inteligente de Ligações:** distribuição ordenada de portas, faixas dedicadas (lanes) para retornos/desvios, anti-colisão automática de rótulos, ponte visual nos cruzamentos e destaque ao passar o mouse.
- **Seleção Múltipla e Zoom Preciso:** caixa de seleção (marquee), `Shift+Clique`, arraste em grupo, alinhamento rápido e zoom de alta nitidez até 400%.
- **Editor de Tela (Hotspots & Pins):** desenhe áreas clicáveis (hotspots) sobre os prints sincronizadas automaticamente com o fluxo, e fixe pins numerados de comentários categorizados.
- **Modo Apresentação e Homologação ao Vivo:** navegação interativa pelos hotspots, alternância instantânea para o Mapa do Fluxo, controle de status por tela (*Aprovado*, *Em revisão*, *Ajuste solicitado*, *Pendente*) e geração de ata em Markdown.
- **Exportação em PDF Vetorial:** gera documento com capa executiva, tabela de status, mapa visual do fluxo 100% vetorial (suporte a folha A3 ampla) com prints em alta definição e páginas detalhadas por tela.
- **Persistência Local e Portabilidade:** múltiplos projetos salvos no IndexedDB do navegador, além de exportar/importar arquivos `.protoflow.json`.

## Como rodar localmente

```bash
npm install
npm run dev
```

Acesse `http://localhost:5173/`.

## Build de produção

```bash
npm run build
```
