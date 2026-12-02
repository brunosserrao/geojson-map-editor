# GeoJSON Editor

Aplicação local para visualizar, editar e exportar arquivos GeoJSON sobre o mapa OpenStreetMap.

## Executar no navegador

```sh
npm install
npm run start:web
```

Abra <http://localhost:3000>.

## Executar como aplicativo desktop

Instale Node.js 22.12 ou superior e as dependências:

```sh
npm install
npm start
```

O Electron abre a interface local em uma janela desktop. O mapa OpenStreetMap ainda precisa de conexão com a internet.

## Gerar pacotes

Gere os pacotes na plataforma correspondente:

```sh
npm run dist:win
npm run dist:win:x64
npm run dist:win:arm64
npm run dist:linux
npm run dist:mac
```

No Windows, `dist:win:x64` e `dist:win:arm64` geram instaladores NSIS para x64 e ARM64; o instalador permite escolher o diretório de instalação. `dist:win` continua sendo um atalho para x64. O Linux gera pacotes AppImage e deb; o macOS gera `.dmg` e `.zip`. Os arquivos são gravados em `release/`. Gere cada pacote no sistema operacional correspondente.

## Releases pelo Bitbucket

Use branches com nomes em minúsculas e hífens:

- `feature/<slug>` para mudanças que pedem incremento MINOR.
- `bugfix/<slug>` para correções que pedem incremento PATCH.
- `breaking/<slug>` para mudanças incompatíveis que pedem incremento MAJOR.

Esses prefixos classificam as mudanças; não altere a versão em cada PR de feature/correção. Ao preparar um release, considere todas as mudanças desde a última versão e use o maior incremento necessário. Crie uma branch `release/vX.Y.Z`, atualize `package.json` e `package-lock.json` juntos com `npm version X.Y.Z --no-git-tag-version`, e abra um PR para `main`.

A pipeline valida os PRs e os nomes de branch. Configure no Bitbucket a aprovação obrigatória e bloqueie pushes diretos para `main`. Restrinja também a criação de tags `v*` aos responsáveis por releases. Depois que o PR de release for aprovado e mesclado, crie e envie uma tag que corresponda à versão dos manifests:

```sh
git checkout main
git pull --ff-only
git tag vX.Y.Z
git push origin vX.Y.Z
```

O envio da tag dispara os builds e a publicação do DEB e do instalador Windows NSIS x64 em **Downloads** do Bitbucket. O pipeline valida que a tag `vX.Y.Z` corresponde às versões em `package.json` e `package-lock.json` e que o commit marcado já está em `main`. O build Linux/Windows usa o runner Linux com Wine de 64 e 32 bits, necessário para o NSIS gerar o desinstalador Windows. O macOS não é gerado pela pipeline; para criar os pacotes macOS manualmente, use `npm run dist:mac` em um Mac.

Em **Configurações do repositório → Pipelines → Variáveis do repositório**, configure `BITBUCKET_DOWNLOADS_TOKEN` com o valor de um repository access token que tenha o escopo `repository:write`, e mantenha **Protegido** marcado. Esse token só é usado para enviar arquivos a Downloads; não grave seu valor no código ou em arquivos do repositório. Os builds iniciais não são assinados nem notarizados, então os sistemas operacionais podem exibir avisos ao instalar.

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
