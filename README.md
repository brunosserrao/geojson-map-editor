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
npm run dist:linux
```

O Windows gera um executável portátil `.exe`, sem instalador; o Linux gera pacotes AppImage e deb. Os arquivos são gravados em `release/`. Para distribuir ambos os sistemas, execute cada comando em um runner Windows ou Linux, respectivamente.

## Usar

1. Selecione um arquivo GeoJSON do tipo `FeatureCollection`.
2. Abra **Ações do polígono** no canto superior direito do mapa.
3. Use **Ativar movimento do polígono** para arrastar uma geometria sem deformá-la, ou **Ativar edição** para mover vértices. A área acompanha os vértices em tempo real.
4. Com a edição ativa, clique em um polígono para selecioná-lo e use **Excluir polígono selecionado** para removê-lo.
5. Se o arquivo não tiver polígonos, use **Desenhar polígono**, clique em pelo menos três pontos no mapa e abra novamente o menu de ações para concluir ou cancelar. A nova geometria será salva como `MultiPolygon`.
6. Exporte o arquivo para baixar uma cópia com as coordenadas atualizadas.

Use o botão de mira junto aos controles de zoom para reenquadrar os polígonos no mapa.

O mapa é exibido em WGS 84 (EPSG:4326). Arquivos com EPSG:4326, EPSG:3857 e UTM WGS 84 (EPSG:326xx/327xx), incluindo EPSG:32733, são convertidos para o mapa e exportados novamente no CRS original. Se o arquivo não declarar CRS, é considerado EPSG:4326.
