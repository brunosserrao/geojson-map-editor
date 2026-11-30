# GeoJSON Editor

Aplicação local para visualizar, editar e exportar arquivos GeoJSON sobre o mapa OpenStreetMap.

## Executar

```sh
npm install
npm start
```

Abra <http://localhost:3000>. É necessário ter conexão com a internet para carregar os mapas e as bibliotecas Leaflet/Proj4.

## Usar

1. Selecione um arquivo GeoJSON do tipo `FeatureCollection`.
2. Abra **Ações do polígono** no canto superior direito do mapa.
3. Use **Ativar movimento do polígono** para arrastar uma geometria sem deformá-la, ou **Ativar edição** para mover vértices. A área acompanha os vértices em tempo real.
4. Com a edição ativa, clique em um polígono para selecioná-lo e use **Excluir polígono selecionado** para removê-lo.
5. Se o arquivo não tiver polígonos, use **Desenhar polígono**, clique em pelo menos três pontos no mapa e abra novamente o menu de ações para concluir ou cancelar. A nova geometria será salva como `MultiPolygon`.
6. Exporte o arquivo para baixar uma cópia com as coordenadas atualizadas.

Use o botão de mira junto aos controles de zoom para reenquadrar os polígonos no mapa.

O mapa é exibido em WGS 84 (EPSG:4326). Arquivos com EPSG:4326, EPSG:3857 e UTM WGS 84 (EPSG:326xx/327xx), incluindo EPSG:32733, são convertidos para o mapa e exportados novamente no CRS original. Se o arquivo não declarar CRS, é considerado EPSG:4326.
