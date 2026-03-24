import fs from 'fs';
import path from 'path';
import sharp from 'sharp';
import sqlite3Init from 'sqlite3';
import { Buffer } from 'buffer';
import { PNG } from 'pngjs';
import { LRUCache } from 'lru-cache';
import { fileURLToPath } from 'url';

const sqlite3 = sqlite3Init.verbose();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

let tileServerInitialized = false;
let tileServerReady = false;
let mbtilesMap = new Map();
let defaultMBTilesPath = null;
let lastUsedMBTilesPath = null;

const tileCache = new LRUCache({ max: 1000 }); 
const croppedTileCache = new LRUCache({ max: 2000 }); 

export const isTileServerReady = () => tileServerReady;
export const isTileServerInitialized = () => tileServerInitialized;

const tileToLatLon = (z, x, y) => {
  const n = Math.pow(2, z);
  const lon = (x / n) * 360 - 180;
  const lat = Math.atan(Math.sinh(Math.PI * (1 - 2 * y / n))) * (180 / Math.PI);
  return { lat, lon };
};

const isPointInBbox = (point, bbox) => {
  return point.lon >= bbox[0] && point.lon <= bbox[2] &&
         point.lat >= bbox[1] && point.lat <= bbox[3];
};

const parseBbox = (bboxStr) => {
  try {
    if (typeof bboxStr !== 'string') return null;
    if (bboxStr.trim().startsWith('[')) {
      return JSON.parse(bboxStr);
    }
    return bboxStr.split(',').map(Number);
  } catch {
    return null;
  }
};

const getBboxFromMetadata = (db) => {
  return new Promise((resolve, reject) => {
    db.get("SELECT value FROM metadata WHERE name = 'bounds'", (err, row) => {
      if (err || !row) {
        reject(err || new Error('No bounds field found in metadata'));
        return;
      }
      resolve(parseBbox(row.value));
    });
  });
};

const updateMBTilesMetadata = (db, bbox) => {
  return new Promise((resolve, reject) => {
    const bboxStr = JSON.stringify(bbox);
    const updateSql = `UPDATE metadata SET value = ? WHERE name = 'bounds'`;
    db.run(updateSql, [bboxStr], function(err) {
      if (err) {
        reject(new Error(`Failed to update bounds field in metadata: ${err.message}`));
        return;
      }
      if (this.changes === 0) {
        const insertSql = `INSERT INTO metadata (name, value) VALUES ('bounds', ?)`;
        db.run(insertSql, [bboxStr], (err) => {
          if (err) {
            reject(new Error(`Failed to insert bounds field in metadata: ${err.message}`));
            return;
          }
          resolve();
        });
      } else {
        resolve();
      }
    });
  });
};

const getSentinelMinZoom = (db) => {
  return new Promise((resolve) => {
    db.get("SELECT value FROM metadata WHERE name = 'sentinel_minzoom'", (err, row) => {
      const val = row ? parseInt(row.value, 10) : NaN;
      resolve(isNaN(val) ? 10 : val);
    });
  });
};

const calculateBboxFromTiles = (db, minZoom) => {
  return new Promise((resolve, reject) => {
    const sql = `SELECT MIN(tile_column) as min_x, MAX(tile_column) as max_x, MIN(tile_row) as min_y, MAX(tile_row) as max_y, MIN(zoom_level) as min_z, MAX(zoom_level) as max_z FROM tiles WHERE zoom_level >= ?`;
    db.get(sql, [minZoom], (err, row) => {
      if (err || !row) {
        reject(err || new Error('No high-resolution tiles found in database'));
        return;
      }
      const minPoint = tileToLatLon(row.min_z, row.min_x, row.min_y);
      const maxPoint = tileToLatLon(row.max_z, row.max_x, row.max_y);
      let bbox = [minPoint.lon, maxPoint.lat, maxPoint.lon, minPoint.lat];
      if (bbox[1] >= bbox[3]) [bbox[1], bbox[3]] = [bbox[3], bbox[1]];
      resolve(bbox);
    });
  });
};

const initializeMBTilesMap = async (mbtilesDir) => {
  try {
    const files = fs.readdirSync(mbtilesDir);
    let firstMBTilesPath = null;
    for (const file of files) {
      if (file.endsWith('.mbtiles') && file.includes('xyz')) {
        const filePath = path.join(mbtilesDir, file);
        if (!firstMBTilesPath) firstMBTilesPath = filePath;
        const writeDb = new sqlite3.Database(filePath, sqlite3.OPEN_READWRITE);
        try {
          let bbox = null;
          try {
            bbox = await getBboxFromMetadata(writeDb);
          } catch (err) {
            console.log(`No bounds found in metadata for ${file}, calculating from tiles... Error: ${err.message}`);
          }

          if (!bbox) {
            try {
              const minZoom = await getSentinelMinZoom(writeDb);
              bbox = await calculateBboxFromTiles(writeDb, minZoom);
              if (bbox) {
                await updateMBTilesMetadata(writeDb, bbox);
                console.log(`Calculated and updated bounds for ${file}: ${bbox.join(',')}`);
              } else {
                console.log(`Could not calculate bounds for ${file}, using default bounds`);
                bbox = [-180, -85, 180, 85]; 
              }
            } catch (err) {
              console.log(`Error calculating bounds for ${file}: ${err.message}, using default bounds`);
              bbox = [-180, -85, 180, 85]; 
            }
          }

          const bboxKey = bbox.join(',');
          mbtilesMap.set(bboxKey, filePath);
        } catch (err) {
          console.log(`Error processing ${file}: ${err.message}`);
        } finally {
          writeDb.close();
        }
      }
    }
    if (firstMBTilesPath) {
      defaultMBTilesPath = firstMBTilesPath;
      lastUsedMBTilesPath = firstMBTilesPath;
      return true;
    }
    return false;
  } catch (err) {
    console.log(`Error initializing MBTiles map: ${err.message}`);
    return false;
  }
};

const findMBTilesForCoordinates = (z, x, y) => {
  const zInt = parseInt(z);
  if (zInt < 10) {
    return lastUsedMBTilesPath || defaultMBTilesPath;
  }
  const point = tileToLatLon(zInt, parseInt(x), parseInt(y));
  for (const [bboxStr, filePath] of mbtilesMap.entries()) {
    const bbox = bboxStr.split(',').map(Number);
    if (isPointInBbox(point, bbox)) {
      lastUsedMBTilesPath = filePath;
      return filePath;
    }
  }
  return null;
};

const process = globalThis.process;
const isOfflineMapsEnabled = async () => {
  if (typeof process === 'undefined' || !process.env || process.env.USE_OFFLINE_MAP !== 'true') {
    return false;
  }

  const MBTILES_DIR = getMBTilesDir();
  if (!MBTILES_DIR) {
    console.log('Offline maps enabled but no MBTILES_DIR specified');
    return false;
  }

  try {
    const files = fs.readdirSync(MBTILES_DIR);
    const hasMBTiles = files.some(file => file.endsWith('.mbtiles') && file.includes('xyz'));
    if (!hasMBTiles) {
      console.log('Offline maps enabled but no valid mbtiles files found in', MBTILES_DIR);
      return false;
    }
    return true;
  } catch (err) {
    console.log('Error checking MBTILES_DIR:', err.message);
    return false;
  }
};

const getMBTilesDir = () => {
  if (typeof process !== 'undefined' && !!process.env && process.env.USE_OFFLINE_MAP === 'true') {
    if (process.env.MBTILES_DIR) {
      return process.env.MBTILES_DIR;
    } else if (process.env.LOCAL_MBTILES_DIR) {
      return process.env.LOCAL_MBTILES_DIR;
    }
  }
  return null;
};

function isTransparentTile(tileData) {
  try {
    if (tileData.length < 8) return true;
    if (tileData[0] !== 0x89 || tileData[1] !== 0x50 || tileData[2] !== 0x4E || tileData[3] !== 0x47) return true;
    let offset = 8;
    let hasTransparency = false;
    let idatSize = 0;
    while (offset < tileData.length) {
      const chunkLength = tileData.readUInt32BE(offset);
      const chunkType = tileData.slice(offset + 4, offset + 8).toString();
      if (chunkType === 'tRNS') hasTransparency = true;
      else if (chunkType === 'IDAT') {
        idatSize = chunkLength;
        if (chunkLength < 20) return true;
      }
      offset += 12 + chunkLength;
    }
    return hasTransparency && idatSize < 50;
  } catch {
    return true;
  }
}

function isSingleColorTile(tileData) {
  try {
    const png = PNG.sync.read(tileData);
    const { data } = png;
    const firstPixel = data.slice(0, 4);
    for (let i = 4; i < data.length; i += 4) {
      if (data.slice(i, i + 4).toString('hex') !== firstPixel.toString('hex')) {
        return false;
      }
    }
    return true;
  } catch {
    return false;
  }
}

export default async function mbtileMiddleware(app) {
  tileServerInitialized = true;
  tileServerReady = false;

  const offlineEnabled = await isOfflineMapsEnabled();
  if (!offlineEnabled) {
    console.log('Switching to MapTiler as offline mode is not properly configured');
    return null;
  }

  const MBTILES_DIR = getMBTilesDir();
  try {
    const initialized = await initializeMBTilesMap(MBTILES_DIR);
    if (!initialized) {
      console.log('Failed to initialize MBTiles map, switching to MapTiler');
      return null;
    }
    tileServerReady = true;
  } catch (err) {
    console.log('Error initializing tile server:', err.message);
    return null;
  }

  app.get('/mbtiles/:z/:x/:y.png', (req, res) => {
    if (!tileServerReady) {
      res.status(503).send('Tile server is initializing');
      return;
    }

    const { z, x, y } = req.params;
    const emptyTile = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z/CfBwADhgGkQn6Q2wAAAABJRU5ErkJggg==', 'base64');
    const sql = 'SELECT tile_data FROM tiles WHERE zoom_level = ? AND tile_column = ? AND tile_row = ?';
    const MIN_ZOOM = 5;
    const mbtilesPath = findMBTilesForCoordinates(z, x, y);

    let responseSent = false;

    const sendResponse = (data, contentType = 'image/png') => {
      if (responseSent) return;
      responseSent = true;
      res.set('Content-Type', contentType);
      res.set('Cache-Control', 'public, max-age=31536000');
      res.send(data);
    };

    const sendError = (status, message) => {
      if (responseSent) return;
      responseSent = true;
      res.status(status).send(message);
    };

    if (!mbtilesPath) {
      let zInt = parseInt(z);
      let xInt = parseInt(x);
      let yInt = parseInt(y);
      const origZ = zInt, origX = xInt, origY = yInt;
      
      while (zInt > MIN_ZOOM) {
        zInt -= 1;
        xInt = Math.floor(xInt / 2);
        yInt = Math.floor(yInt / 2);
        const parentMbtilesPath = findMBTilesForCoordinates(zInt, xInt, yInt);
        
        if (parentMbtilesPath) {
          const parentKey = `parent:${zInt}/${xInt}/${yInt}`;
          const cropKey = `crop:${origZ}/${origX}/${origY}|${zInt}/${xInt}/${yInt}`;
          const cachedCropped = croppedTileCache.get(cropKey);
          
          if (cachedCropped) {
            sendResponse(cachedCropped);
            return;
          }
          
          let parentTileBuffer = tileCache.get(parentKey);
          if (!parentTileBuffer) {
            const db = new sqlite3.Database(parentMbtilesPath, sqlite3.OPEN_READONLY);
            db.get(sql, [zInt, xInt, yInt], async (err, row) => {
              if (err || !row || !row.tile_data) {
                sendResponse(emptyTile);
                db.close();
                return;
              }
              
              parentTileBuffer = Buffer.from(row.tile_data);
              tileCache.set(parentKey, parentTileBuffer);
              
              let dz = origZ - zInt;
              let factor = Math.pow(2, dz);
              let childX = origX % factor;
              let childY = origY % factor;
              let tileSize = 256;
              let regionSize = tileSize / factor;
              let left = childX * regionSize;
              let top = childY * regionSize;
              
              try {
                const cropped = await sharp(parentTileBuffer)
                  .extract({ left: Math.round(left), top: Math.round(top), width: Math.round(regionSize), height: Math.round(regionSize) })
                  .resize(tileSize, tileSize)
                  .png()
                  .toBuffer();
                croppedTileCache.set(cropKey, cropped);
                sendResponse(cropped);
              } catch {
                sendResponse(emptyTile);
              }
              db.close();
            });
            return;
          } else {
            (async () => {
              let dz = origZ - zInt;
              let factor = Math.pow(2, dz);
              let childX = origX % factor;
              let childY = origY % factor;
              let tileSize = 256;
              let regionSize = tileSize / factor;
              let left = childX * regionSize;
              let top = childY * regionSize;
              
              try {
                const cropped = await sharp(parentTileBuffer)
                  .extract({ left: Math.round(left), top: Math.round(top), width: Math.round(regionSize), height: Math.round(regionSize) })
                  .resize(tileSize, tileSize)
                  .png()
                  .toBuffer();
                croppedTileCache.set(cropKey, cropped);
                sendResponse(cropped);
              } catch {
                sendResponse(emptyTile);
              }
            })();
            return;
          }
        }
      }
      
      sendResponse(emptyTile);
      return;
    }

    const db = new sqlite3.Database(mbtilesPath, sqlite3.OPEN_READONLY);
    
    function fetchTileRecursive(z, x, y) {
      if (responseSent) {
        db.close();
        return;
      }
      
      const zInt = parseInt(z);
      const xInt = parseInt(x);
      const yInt = parseInt(y);
      const tileKey = `tile:${zInt}/${xInt}/${yInt}`;
      const cachedTile = tileCache.get(tileKey);
      
      if (cachedTile) {
        sendResponse(cachedTile);
        db.close();
        return;
      }
      
      db.get(sql, [zInt, xInt, yInt], (err, row) => {
        if (responseSent) {
          db.close();
          return;
        }
        
        if (err) {
          sendError(500, 'Error fetching tile');
          db.close();
          return;
        }
        
        if (row && row.tile_data) {
          const tileBuffer = Buffer.from(row.tile_data);
          tileCache.set(tileKey, tileBuffer);
          const singleColor = isSingleColorTile(tileBuffer);
          
          if ((isTransparentTile(tileBuffer) || singleColor) && zInt > MIN_ZOOM) {
            fetchTileRecursive(zInt - 1, Math.floor(xInt / 2), Math.floor(yInt / 2));
          } else {
            sendResponse(tileBuffer);
            db.close();
          }
        } else if (zInt > MIN_ZOOM) {
          fetchTileRecursive(zInt - 1, Math.floor(xInt / 2), Math.floor(yInt / 2));
        } else {
          sendResponse(emptyTile);
          db.close();
        }
      });
    }
    
    fetchTileRecursive(z, x, y);
  });

  if (offlineEnabled) {
    app.get('/glyphs/:fontstack/:range.pbf', (req, res) => {
      const { fontstack, range } = req.params;
      const fontCandidates = decodeURIComponent(fontstack).split(',');
      let found = false;
      
      for (const font of fontCandidates) {
        if (!['Roboto Regular', 'Roboto Bold'].includes(font)) continue;
        const glyphPath = path.join(
          __dirname,
          'public',
          'glyphs',
          font,
          `${range}.pbf`
        );
        if (fs.existsSync(glyphPath)) {
          res.set('Content-Type', 'application/x-protobuf');
          res.set('Cache-Control', 'public, max-age=31536000');
          fs.createReadStream(glyphPath).pipe(res);
          found = true;
          break;
        }
      }
      
      if (!found) {
        console.warn(`Glyph not found for fontstack: ${fontstack}, range: ${range}`);
        res.status(404).send('Glyph not found');
      }
    });
  }

  const cleanup = () => {
    mbtilesMap.clear();
    tileServerReady = false;
  };
  
  if (typeof globalThis.process !== 'undefined') {
    globalThis.process.on('exit', cleanup);
    globalThis.process.on('SIGINT', () => {
      cleanup();
      globalThis.process.exit(0);
    });
  }
  
  return cleanup;
} 