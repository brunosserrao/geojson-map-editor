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

Gere os pacotes na plataforma correspondente:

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

### Publicar instaladores via Git LFS

O plano Free do Bitbucket não permite usar os **Downloads** do repositório (a API responde 402 exigindo plano pago), então os instaladores são distribuídos pelo próprio repositório via **Git LFS**:

```sh
npm run publish:installers
```

O script comita os instaladores de `release/` (`.exe`, `.dmg`, `.AppImage` e `.deb`, rastreados por `.gitattributes`) e os envia à branch atual do `origin`, usando as credenciais git normais (não precisa de token). Passe caminhos específicos como argumentos (`npm run publish:installers "release/arquivo.dmg"`) para publicar apenas alguns arquivos. Requer [git-lfs](https://git-lfs.com/) instalado (`brew install git-lfs`).

**Cota:** o plano Free inclui 1 GB de armazenamento LFS — o suficiente para cerca de duas releases. Objetos de instaladores antigos continuam ocupando a cota mesmo após novos commits; para liberar espaço, apague os arquivos das versões antigas em **Repository settings → Git Large File Storage** do repositório no Bitbucket.

## Releases pelo Bitbucket

Use branches com nomes em minúsculas e hífens para que a pipeline escolha o incremento:

- `feature/<slug>` para mudanças que pedem incremento MINOR.
- `bugfix/<slug>` para correções que pedem incremento PATCH.
- `breaking/<slug>` para mudanças incompatíveis que pedem incremento MAJOR.
- `support/vN.x` para branches de manutenção de versões antigas (ex.: `support/v1.x`).
- `hotfix/<slug>` para correções pontuais em uma linha de suporte; pedem incremento PATCH.

Depois que um PR for aprovado e mesclado em `main`, a pipeline atualiza `package.json` e `package-lock.json`, cria um commit de release e publica a tag Git `vX.Y.Z`. Branches `release/vX.Y.Z` continuam aceitas para compatibilidade: nesse caso, a versão já deve estar atualizada no PR e a pipeline apenas cria a tag.

### Manutenção de versões antigas (hotfix)

Cada linha de versão major tem uma branch de suporte `support/vN.x`, criada a partir da última tag estável dessa linha (ex.: `support/v1.x` a partir de `v1.1.0`). O fluxo de correção em versão antiga é:

1. Criar `hotfix/<slug>` a partir de `support/vN.x`.
2. Abrir PR de `hotfix/<slug>` para `support/vN.x` (a pipeline valida nome e sintaxe).
3. Na `support/vN.x`, atualizar `package.json` e `package-lock.json` com o incremento PATCH e criar o commit de release.
4. Publicar a tag `vN.x.y` no commit de release. A pipeline aceita tags cujo commit está em `main` **ou** em qualquer `support/vN.x` e valida a versão. Os instaladores são publicados em **Downloads** localmente com `npm run publish:downloads`, após gerados.

A branch de suporte nunca recebe código de versões mais novas; as histórias de `main` e de `support/vN.x` permanecem divergentes. Para criar suporte a uma nova versão futura (3.x, 4.x...), basta criar `support/vN.x` a partir da tag estável correspondente — nenhuma mudança adicional na pipeline é necessária.

Configure no Bitbucket:

- aprovação obrigatória de PRs para `main`;
- merge strategy **merge commit**, para que a pipeline identifique a branch de origem;
- a variável de repositório segura `BITBUCKET_RELEASE_TOKEN`, com um repository access token que tenha permissão de escrita;
- permissão para esse token enviar o commit de release à `main` e criar tags `v*` (a pipeline precisa dessa exceção às restrições de push direto).

Os PRs continuam sujeitos à validação do nome da branch e da sintaxe. A tag dispara a validação de versão e de ancestralidade do commit; a pipeline não gera instaladores nem os publica. Para gerar instaladores, execute manualmente os comandos da seção **Gerar pacotes** no sistema operacional correspondente; os arquivos ficam em `release/` e são publicados via **Git LFS** com `npm run publish:installers` (seção **Publicar instaladores via Git LFS**).

Variáveis de repositório antigas com nome `BITBUCKET_DOWNLOADS_TOKEN` não são usadas e podem ser removidas — a publicação via LFS usa apenas as credenciais git locais. Os instaladores macOS não são assinados nem notarizados, então o macOS pode exibir avisos ao instalar.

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
