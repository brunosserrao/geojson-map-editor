import { GeoJsonData } from "./geojson-data";

export interface StoredMap {
  id: string;
  name: string;
  data: GeoJsonData;
  createdAt: Date;
  updatedAt: Date;
}