export interface GeoJsonData {
  type: "FeatureCollection";
  features: Array<{
    type: "Feature";
    properties: Record<string, any>;
    geometry: {
      type: string;
      coordinates: any;
    };
  }>;
  crs?: {
    type: "name";
    properties: {
      name: string;
    };
  };
}