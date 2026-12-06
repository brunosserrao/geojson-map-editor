# GeoJSON Editor

Aplicação local para visualizar, editar e exportar arquivos GeoJSON sobre o mapa OpenStreetMap.

## Executar no navegador

```sh
npm install
npm start
```

Abra <http://localhost:4200>.

Para testar a versão compilada servida pelo Express, execute `npm run start:web` e abra <http://localhost:3000>.

O shell Angular fica no `AppComponent`, em `src/app/`; a interface e a inicialização do mapa ficam no `MapaComponent`, em `src/app/mapa/`.

## Executar como aplicativo desktop

Instale Node.js 22.12 ou superior e as dependências:

```sh
npm install
npm run start:electron
```

O Electron abre a interface local em uma janela desktop. O mapa OpenStreetMap ainda precisa de conexão com a internet.

## Idiomas

A interface está disponível em inglês, português de Angola, português do Brasil, português de Portugal e francês. Na primeira abertura, o idioma segue a configuração do sistema operacional; se não houver uma tradução correspondente, o inglês é usado. A seleção manual fica guardada neste dispositivo.

As traduções usam Transloco no aplicativo Angular. Para compilar a interface, execute `npm run build`; os comandos `npm run start:web` e `npm run start:electron` também compilam a interface, sem incluir rastreamento.

## Gerar pacotes

Os instaladores são gerados automaticamente pelo GitHub Actions a cada tag `vX.Y.Z` (macOS, Windows x64/ARM64 e Linux) e anexados à GitHub Release correspondente — veja a seção **Releases no GitHub**. Para gerar localmente, use os comandos na plataforma correspondente:

```sh
npm run dist:win
npm run dist:win:x64
npm run dist:win:arm64
npm run dist:linux
npm run dist:mac
```

No Windows, `dist:win:x64` e `dist:win:arm64` geram instaladores NSIS para x64 e ARM64; o nome do arquivo inclui a arquitetura (`x64` ou `arm64`) e o instalador permite escolher o diretório de instalação. `dist:win` continua sendo um atalho para x64. O Linux gera pacotes AppImage e deb; `dist:mac` gera apenas um `.dmg` para macOS. Os arquivos são gravados em `release/`. Gere cada pacote no sistema operacional correspondente.

Somente os builds usados para gerar instaladores incluem o Google Tag Manager (`GTM-N6T7DVJ8`). O rastreamento é carregado quando o aplicativo instalado é executado com acesso à internet; os builds web e de desenvolvimento não o carregam. As tags do Google Analytics devem estar configuradas nesse container do Tag Manager.

Os builds macOS são gerados sem assinatura nem notarização. O macOS poderá exibir avisos ou exigir autorização manual para abrir o aplicativo. Para distribuir o aplicativo com confiança ao Gatekeeper, será necessário usar um certificado **Developer ID Application** e notarizar o app.

## Releases no GitHub

As tags `v1.0.0`–`v2.0.0` foram publicadas antes da migração para o GitHub e não têm instaladores anexados; a partir de `v2.1.0` os binários são gerados e anexados automaticamente à Release correspondente.

Use branches com nomes em minúsculas e hífens para que o workflow escolha o incremento:

- `feature/<slug>` para mudanças que pedem incremento MINOR.
- `bugfix/<slug>` para correções que pedem incremento PATCH.
- `breaking/<slug>` para mudanças incompatíveis que pedem incremento MAJOR.
- `support/vN.x` para branches de manutenção de versões antigas (ex.: `support/v1.x`).
- `hotfix/<slug>` para correções pontuais em uma linha de suporte; pedem incremento PATCH.

Depois que um PR for aprovado e mesclado em `main` com **merge commit**, o workflow de release atualiza `package.json` e `package-lock.json`, cria um commit de release (publicado pela plataforma em um PR próprio `release/vX.Y.Z`) e publica a tag Git `vX.Y.Z`. A tag dispara o build multiplataforma, que compila os instaladores e os anexa à GitHub Release criada para a versão. Branches `release/vX.Y.Z` continuam aceitas para compatibilidade: nesse caso, a versão já deve estar atualizada no PR e o workflow apenas cria a tag.

### Manutenção de versões antigas (hotfix)

Cada linha de versão major tem uma branch de suporte `support/vN.x`, criada a partir da última tag estável dessa linha (ex.: `support/v1.x` a partir de `v1.1.0`). O fluxo de correção em versão antiga é:

1. Criar `hotfix/<slug>` a partir de `support/vN.x`.
2. Abrir PR de `hotfix/<slug>` para `support/vN.x` (o workflow valida nome e sintaxe).
3. Na `support/vN.x`, atualizar `package.json` e `package-lock.json` com o incremento PATCH e criar o commit de release.
4. Publicar a tag `vN.x.y` no commit de release. O workflow aceita tags cujo commit está em `main` **ou** em qualquer `support/vN.x` e valida a versão; os instaladores são compilados e anexados à GitHub Release automaticamente.

A branch de suporte nunca recebe código de versões mais novas; as histórias de `main` e de `support/vN.x` permanecem divergentes. Para criar suporte a uma nova versão futura (3.x, 4.x...), basta criar `support/vN.x` a partir da tag estável correspondente — nenhuma mudança adicional no workflow é necessária.

Configure no GitHub:

- **merge strategy apenas merge commit** (desative squash e rebase merging), para que o workflow identifique a branch de origem pelo assunto do merge;
- ruleset em `main` exigindo PR e o status check `validate` do workflow de validação, com merge apenas por merge commit.

O workflow de release publica o commit de bump pela própria plataforma — cria a branch `release/vX.Y.Z` com o bump, abre um PR, faz o merge e envia a tag — usando apenas o `GITHUB_TOKEN` embutido (nenhum secret é necessário). O gate da `main` é PR obrigatório + merge commit; o check `validate` roda nos PRs humanos, mas não é pré-requisito de merge: o GitHub exige aprovação manual para workflows disparados em PRs criados pelo próprio Actions app, o que travaria o PR do release.

Os PRs continuam sujeitos à validação do nome da branch e da sintaxe. Os instaladores macOS não são assinados nem notarizados, então o macOS pode exibir avisos ao instalar; a mesma nota vale para os binários gerados pelo Actions.

Histórico pré-migração: os commits anteriores à migração do Bitbucket referenciam arquivos Git LFS cujos objetos não foram migrados; checkouts desses commits antigos podem falhar ao baixar os binários. O uso normal (`main`, `support/vN.x` e tags novas) não é afetado.

## Usar

1. Selecione um arquivo GeoJSON do tipo `FeatureCollection`.
2. Abra **Ações do polígono** no canto superior direito do mapa.
3. Use **Ativar movimento do polígono** para arrastar uma geometria sem deformá-la, ou **Ativar edição** para mover vértices. A área acompanha os vértices em tempo real.
4. Com a edição ativa, clique em um polígono para selecioná-lo e use **Excluir polígono selecionado** para removê-lo.
5. Se o arquivo não tiver polígonos, use **Desenhar polígono**, clique em pelo menos três pontos no mapa e abra novamente o menu de ações para concluir ou cancelar. A nova geometria será salva como `MultiPolygon`.
6. Exporte o arquivo para baixar uma cópia com as coordenadas atualizadas.

Use o botão de mira junto aos controles de zoom para reenquadrar os polígonos no mapa.

O mapa é exibido em WGS 84 (EPSG:4326). Arquivos com EPSG:4326, EPSG:3857 e UTM WGS 84 (EPSG:326xx/327xx), incluindo EPSG:32733, são convertidos para o mapa e exportados novamente no CRS original. Se o arquivo não declarar CRS, é considerado EPSG:4326.

## Ícone do aplicativo

A imagem-fonte fica em `scripts/icon.png`. O comando `npm run icons` ajusta a imagem para preencher um canvas quadrado e gera os arquivos Windows (`.ico`), macOS (`.icns`) e PNGs em vários tamanhos para Linux em `build/icons/`. A geração é executada automaticamente ao iniciar o Electron ou antes de empacotar.
