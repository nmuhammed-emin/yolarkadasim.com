const TURKEY_BOUNDS = [[35.7, 25.5], [42.2, 44.9]];
let leafletLoadPromise;

export function loadLeaflet() {
  if (window.L) return Promise.resolve(window.L);
  if (leafletLoadPromise) return leafletLoadPromise;

  leafletLoadPromise = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js";
    script.integrity = "sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=";
    script.crossOrigin = "anonymous";
    script.onload = () => window.L ? resolve(window.L) : reject(new Error("Map library did not initialize."));
    script.onerror = () => {
      leafletLoadPromise = null;
      reject(new Error("Map library could not be downloaded."));
    };
    document.head.append(script);
  });
  return leafletLoadPromise;
}

function tileOptions(options) {
  return {
    maxZoom: 17,
    keepBuffer: 1,
    updateWhenIdle: true,
    updateWhenZooming: false,
    detectRetina: false,
    ...options
  };
}

export function createTravelMap(element, { onTilesReady, onTilesError } = {}) {
  if (!window.L) throw new Error("Map library is unavailable.");

  const map = window.L.map(element, {
    preferCanvas: true,
    zoomSnap: 0.5,
    zoomDelta: 0.5,
    maxBounds: TURKEY_BOUNDS,
    maxBoundsViscosity: 0.85,
    worldCopyJump: false,
    fadeAnimation: false,
    zoomAnimation: false,
    markerZoomAnimation: false
  });
  map.fitBounds(TURKEY_BOUNDS, { padding: [12, 12], maxZoom: 5 });

  const street = window.L.layerGroup();
  const cartoStreet = window.L.tileLayer(
    "https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png",
    tileOptions({
      maxZoom: 19,
      attribution: "&copy; OpenStreetMap contributors &copy; CARTO"
    })
  );
  const osmFallback = window.L.tileLayer(
    "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
    tileOptions({
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
    })
  );
  let usingFallback = false;
  cartoStreet.once("load", () => onTilesReady?.());
  cartoStreet.on("tileerror", () => {
    if (usingFallback || !map.hasLayer(street)) return;
    usingFallback = true;
    street.clearLayers();
    street.addLayer(osmFallback);
  });
  osmFallback.once("load", () => onTilesReady?.());
  osmFallback.on("tileerror", () => onTilesError?.());
  street.addLayer(cartoStreet);

  const terrain = window.L.tileLayer(
    "https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png",
    tileOptions({
      maxZoom: 17,
      attribution: "Map data: &copy; OpenStreetMap contributors, SRTM | Map style: &copy; OpenTopoMap"
    })
  );
  const satellite = window.L.tileLayer(
    "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    tileOptions({ maxZoom: 19, attribution: "Tiles &copy; Esri" })
  );

  street.addTo(map);
  const marker = window.L.marker([39, 35.2]).addTo(map);
  const routeLayer = window.L.layerGroup().addTo(map);
  const radarPane = map.createPane("radarPane");
  radarPane.style.zIndex = "350";
  radarPane.style.pointerEvents = "none";

  return { map, layers: { street, terrain, satellite }, marker, routeLayer };
}
