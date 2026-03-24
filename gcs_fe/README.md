# GCS FE

This is a React application that demonstrates how to communicate with a backend server using either WebSocket or REST API based on the configuration.


## Installation

The front end is part of the GCS app, and should be started along side the rest of the services, hence it should only be started with a docker-compose.yml file that located at the root folder of the project. 
Once the app is compiled and runnig, the frontend should be reached through http://localhost:3000

# GCS Frontend

## Map Configuration

This application supports both online (MapTiler) and offline map sources using MBTiles files. You can configure which source to use via environment variables.

### Configuring the Map Source

You can switch between online and offline map sources by setting the `OFFLINE_MAP` environment variable:

- When `OFFLINE_MAP` is `null` or not set, the application uses MapTiler's online satellite imagery.
- When `OFFLINE_MAP` is set to a file path, the application serves tiles directly from that MBTiles file.

Example usage:

```bash
# Use online MapTiler source
npm run start:online

# Use offline MBTiles file (absolute path)
OFFLINE_MAP=/path/to/your/map.mbtiles npm start

# Use bundled MBTiles file
npm run start:offline
```

### Offline Map Safety Checks

When using offline maps, several safety mechanisms are in place:

1. The application checks if the MBTiles file exists before attempting to use it
2. A status endpoint `/mbtiles-status` is available to check if the tile server is ready
3. The map component will wait for the tile server to be ready before loading the offline map
4. If any issues are detected with the tile server, the map will automatically fall back to the online MapTiler source

This ensures that the map will always be available, even if there are issues with the offline map source.

### MBTiles File Requirements

The MBTiles file should:
1. Be accessible at the path specified in the `OFFLINE_MAP` environment variable
2. Contain an XYZ-scheme tile structure
3. Have a standard MBTiles format with a `tiles` table containing `zoom_level`, `tile_column`, `tile_row`, and `tile_data` columns
