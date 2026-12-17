import { Injectable } from "@angular/core";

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

export interface StoredMap {
  id: string;
  name: string;
  data: GeoJsonData;
  createdAt: Date;
  updatedAt: Date;
}

@Injectable({
  providedIn: "root"
})
export class IndexedDbService {
  private readonly dbName = "geojson-map-editor";
  private readonly dbVersion = 1;
  private readonly storeName = "maps";
  private db: IDBDatabase | null = null;

  async init(): Promise<void> {
    return new Promise((resolve, reject) => {
      if (this.db) {
        resolve();
        return;
      }

      const request: IDBOpenDBRequest = indexedDB.open(this.dbName, this.dbVersion);

      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        this.db = request.result;
        resolve();
      };

      request.onupgradeneeded = (event: IDBVersionChangeEvent) => {
        const db: IDBDatabase = (event.target as IDBOpenDBRequest).result;

        if (!db.objectStoreNames.contains(this.storeName)) {
          const store: IDBObjectStore = db.createObjectStore(this.storeName, {
            keyPath: "id",
            autoIncrement: true
          });
          store.createIndex("name", "name", { unique: false });
          store.createIndex("updatedAt", "updatedAt", { unique: false });
        }
      };
    });
  }

  async saveMap(name: string, data: GeoJsonData): Promise<number> {
    await this.init();

    return new Promise((resolve, reject) => {
      if (!this.db) {
        reject(new Error("Database not initialized"));
        return;
      }

      const transaction: IDBTransaction = this.db.transaction([this.storeName], "readwrite");
      const store: IDBObjectStore = transaction.objectStore(this.storeName);

      const now: Date = new Date();
      const mapData: StoredMap = {
        id: Date.now().toString(),
        name,
        data,
        createdAt: now,
        updatedAt: now
      };

      const request: IDBRequest = store.add(mapData);
      request.onsuccess = () => resolve(request.result as number);
      request.onerror = () => reject(request.error);
    });
  }

  async saveMapWithLimit(name: string, data: GeoJsonData, limit: number = 10): Promise<void> {
    await this.init();

    return new Promise((resolve, reject) => {
      if (!this.db) {
        reject(new Error("Database not initialized"));
        return;
      }

      const transaction: IDBTransaction = this.db.transaction([this.storeName], "readwrite");
      const store: IDBObjectStore = transaction.objectStore(this.storeName);

      const now: Date = new Date();
      const mapData: StoredMap = {
        id: Date.now().toString(),
        name,
        data,
        createdAt: now,
        updatedAt: now
      };

      // Add the new map
      const addRequest: IDBRequest = store.add(mapData);

      addRequest.onsuccess = () => {
        // Count total maps
        const countRequest: IDBRequest<number> = store.count();

        countRequest.onsuccess = () => {
          const totalCount: number = countRequest.result;

          // If we exceed the limit, remove the oldest maps
          if (totalCount > limit) {
            const excess: number = totalCount - limit;
            const index: IDBIndex = store.index("updatedAt");
            const cursorRequest: IDBRequest<IDBCursorWithValue | null> = index.openCursor(null, "next");
            let deleted: number = 0;

            cursorRequest.onsuccess = (event: Event) => {
              const cursor: IDBCursorWithValue | null = (event.target as IDBRequest<IDBCursorWithValue | null>).result;
              if (cursor && deleted < excess) {
                const deleteRequest: IDBRequest = cursor.delete();
                deleteRequest.onsuccess = () => {
                  deleted++;
                  cursor.continue();
                };
                deleteRequest.onerror = () => reject(deleteRequest.error);
              } else if (deleted >= excess) {
                resolve();
              }
            };

            cursorRequest.onerror = () => reject(cursorRequest.error);
          } else {
            resolve();
          }
        };

        countRequest.onerror = () => reject(countRequest.error);
      };

      addRequest.onerror = () => reject(addRequest.error);
    });
  }

  async updateMap(id: string, name: string, data: GeoJsonData): Promise<void> {
    await this.init();

    return new Promise((resolve, reject) => {
      if (!this.db) {
        reject(new Error("Database not initialized"));
        return;
      }

      const transaction: IDBTransaction = this.db.transaction([this.storeName], "readwrite");
      const store: IDBObjectStore = transaction.objectStore(this.storeName);

      const getRequest: IDBRequest<StoredMap | undefined> = store.get(id);
      getRequest.onsuccess = () => {
        const existing: StoredMap | undefined = getRequest.result;
        if (!existing) {
          reject(new Error("Map not found"));
          return;
        }

        const updated: StoredMap = {
          ...existing,
          name,
          data,
          updatedAt: new Date()
        };

        const updateRequest: IDBRequest = store.put(updated);
        updateRequest.onsuccess = () => resolve();
        updateRequest.onerror = () => reject(updateRequest.error);
      };
      getRequest.onerror = () => reject(getRequest.error);
    });
  }

  async getMap(id: string): Promise<StoredMap | null> {
    await this.init();

    return new Promise((resolve, reject) => {
      if (!this.db) {
        reject(new Error("Database not initialized"));
        return;
      }

      const transaction: IDBTransaction = this.db.transaction([this.storeName], "readonly");
      const store: IDBObjectStore = transaction.objectStore(this.storeName);
      const request: IDBRequest<StoredMap | undefined> = store.get(id);

      request.onsuccess = () => resolve(request.result || null);
      request.onerror = () => reject(request.error);
    });
  }

  async getAllMaps(): Promise<StoredMap[]> {
    await this.init();

    return new Promise((resolve, reject) => {
      if (!this.db) {
        reject(new Error("Database not initialized"));
        return;
      }

      const transaction: IDBTransaction = this.db.transaction([this.storeName], "readonly");
      const store: IDBObjectStore = transaction.objectStore(this.storeName);
      const index: IDBIndex = store.index("updatedAt");
      const request: IDBRequest<IDBCursorWithValue | null> = index.openCursor(null, "prev");

      const maps: StoredMap[] = [];

      request.onsuccess = (event: Event) => {
        const cursor: IDBCursorWithValue | null = (event.target as IDBRequest<IDBCursorWithValue | null>).result;
        if (cursor) {
          maps.push(cursor.value as StoredMap);
          cursor.continue();
        } else {
          resolve(maps);
        }
      };
      request.onerror = () => reject(request.error);
    });
  }

  async getRecentMaps(limit: number = 10): Promise<StoredMap[]> {
    await this.init();

    return new Promise((resolve, reject) => {
      if (!this.db) {
        reject(new Error("Database not initialized"));
        return;
      }

      const transaction: IDBTransaction = this.db.transaction([this.storeName], "readonly");
      const store: IDBObjectStore = transaction.objectStore(this.storeName);
      const index: IDBIndex = store.index("updatedAt");
      const request: IDBRequest<IDBCursorWithValue | null> = index.openCursor(null, "prev");

      const maps: StoredMap[] = [];

      request.onsuccess = (event: Event) => {
        const cursor: IDBCursorWithValue | null = (event.target as IDBRequest<IDBCursorWithValue | null>).result;
        if (cursor && maps.length < limit) {
          maps.push(cursor.value as StoredMap);
          cursor.continue();
        } else {
          resolve(maps);
        }
      };
      request.onerror = () => reject(request.error);
    });
  }

  async deleteMap(id: string): Promise<void> {
    await this.init();

    return new Promise((resolve, reject) => {
      if (!this.db) {
        reject(new Error("Database not initialized"));
        return;
      }

      const transaction: IDBTransaction = this.db.transaction([this.storeName], "readwrite");
      const store: IDBObjectStore = transaction.objectStore(this.storeName);
      const request: IDBRequest = store.delete(id);

      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  }

  async clearAll(): Promise<void> {
    await this.init();

    return new Promise((resolve, reject) => {
      if (!this.db) {
        reject(new Error("Database not initialized"));
        return;
      }

      const transaction: IDBTransaction = this.db.transaction([this.storeName], "readwrite");
      const store: IDBObjectStore = transaction.objectStore(this.storeName);
      const request: IDBRequest = store.clear();

      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  }

  close(): void {
    if (this.db) {
      this.db.close();
      this.db = null;
    }
  }
}