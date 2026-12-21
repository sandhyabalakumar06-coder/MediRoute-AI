"use client";

import { useEffect } from "react";
import {
MapContainer,
TileLayer,
Polyline,
CircleMarker,
Popup,
useMap,
} from "react-leaflet";

import "leaflet/dist/leaflet.css";

interface AmbulanceRouteMapProps {
ambulancePosition: [number, number];
destinationPosition: [number, number];
routeCoordinates: [number, number][] | null;
travelledCoordinates?: [number, number][];
}

function FitRouteBounds({
positions,
}: {
positions: [number, number][];
}) {
const map = useMap();

useEffect(() => {
if (positions.length > 0) {
map.fitBounds(positions, {
padding: [40, 40],
maxZoom: 16,
});
}
}, [map, positions]);

return null;
}

export default function AmbulanceRouteMap({
ambulancePosition,
destinationPosition,
routeCoordinates,
travelledCoordinates = [],
}: AmbulanceRouteMapProps) {
// OSRM coordinates: [longitude, latitude]
// Leaflet coordinates: [latitude, longitude]
const roadPositions: [number, number][] =
routeCoordinates?.map(([longitude, latitude]) => [
latitude,
longitude,
]) ?? [];

// Previously travelled GPS path.
// These coordinates are already in [latitude, longitude] format.
const travelledPositions = travelledCoordinates;

// Include all map positions when fitting bounds.
const allPositions: [number, number][] = [
...travelledPositions,
...roadPositions,
ambulancePosition,
destinationPosition,
];

return (
<div className="w-full overflow-hidden rounded-xl border border-gray-200">
<MapContainer
center={ambulancePosition}
zoom={14}
scrollWheelZoom={true}
style={{
height: "420px",
width: "100%",
}}
>
<TileLayer
       attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
       url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
     />

    <FitRouteBounds positions={allPositions} />

    {/* Green line: Previously travelled path */}
    {travelledPositions.length >= 2 && (
      <Polyline
        positions={travelledPositions}
        pathOptions={{
          color: "#16a34a",
          weight: 6,
          opacity: 0.9,
        }}
      />
    )}

    {/* Blue line: Remaining road route */}
    {roadPositions.length >= 2 && (
      <Polyline
        positions={roadPositions}
        pathOptions={{
          color: "#2563eb",
          weight: 6,
          opacity: 0.85,
        }}
      />
    )}

    {/* Ambulance's latest GPS position */}
    <CircleMarker
      center={ambulancePosition}
      radius={10}
      pathOptions={{
        color: "#ffffff",
        weight: 3,
        fillColor: "#2563eb",
        fillOpacity: 1,
      }}
    >
      <Popup>🚑 Ambulance Location</Popup>
    </CircleMarker>

    {/* Patient's emergency location */}
    <CircleMarker
      center={destinationPosition}
      radius={10}
      pathOptions={{
        color: "#ffffff",
        weight: 3,
        fillColor: "#dc2626",
        fillOpacity: 1,
      }}
    >
      <Popup>📍 Patient Emergency Location</Popup>
    </CircleMarker>
  </MapContainer>
</div>

);
}