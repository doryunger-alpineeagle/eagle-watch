import { configureStore } from "@reduxjs/toolkit";
import { persistStore, persistReducer } from "redux-persist";
import storage from "redux-persist/lib/storage";
import { combineReducers } from "redux";
import dataReducer from "./swarmStoreSlice";
import enumsReducer from "./gcsTypesSlice";
import appDataReducer from "./appDataSlice";
import layerManagementReducer from "./layerManagementSlice";
import mapMarkersReducer from "./mapMarkersSlice";
import mjpegReducer from "./mjpegSlice";
import videoTopicsReducer from "./videoTopicsSlice";
import featureFlagsReducer from "./featureFlagsSlice";
import agentStatusReducer from "./agentStatusSlice";
import alertsReducer from "./alertsSlice";
import agentManagementReducer from "./agentManagementSlice";

import { mapMarkersMiddleware } from "./middleware/mapMarkersMiddleware";

const shouldPersistSwarmData =
  process.env.REACT_APP_EAGLEGCS_VERSION?.toLowerCase().includes("local") ||
  process.env.REACT_APP_EAGLEGCS_VERSION?.toLowerCase().includes("debug");

const persistConfig = {
  key: "root",
  storage,
  whitelist: [
    "appData",
    "gcsTypes",
    "mapMarkers",
    ...(shouldPersistSwarmData ? ["swarmData"] : []),
  ],
  blacklist: ["mjpeg", "featureFlags"],
};

const rootReducer = combineReducers({
  swarmData: dataReducer,
  gcsTypes: enumsReducer,
  appData: appDataReducer,
  layerManagement: layerManagementReducer,
  mapMarkers: mapMarkersReducer,
  mjpeg: mjpegReducer,
  videoTopics: videoTopicsReducer,
  featureFlags: featureFlagsReducer,
  agentStatus: agentStatusReducer,
  alerts: alertsReducer,
  agentManagement: agentManagementReducer,
});

const persistedReducer = persistReducer(persistConfig, rootReducer);

export const store = configureStore({
  reducer: persistedReducer,
  devTools: process.env.NODE_ENV !== "production",
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware({
      serializableCheck:
        process.env.NODE_ENV === "development"
          ? false
          : {
              ignoredActions: ["persist/PERSIST", "persist/REHYDRATE"],
              ignoredPaths: [
                "swarmData.agentsData",
                "swarmData.swarmDetections",
                "mapMarkers.markers",
              ],
              warnAfter: 32,
            },
    }).concat(mapMarkersMiddleware),
});

export const persistor = persistStore(store);

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;

export default store;
