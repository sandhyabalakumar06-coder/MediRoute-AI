// backend/services/routeService.ts

export type RouteCoordinate = [number, number];

interface RouteResult {
  distanceKm: number;
  durationMinutes: number;
  routingMethod: "OSRM" | "HAVERSINE_FALLBACK";
  coordinates: RouteCoordinate[] | null;
}

function calculateHaversineDistance(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const earthRadius = 6371;

  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;

  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) ** 2;

  return (
    earthRadius *
    2 *
    Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
  );
}

export async function getRoadRoute(
  startLat: number,
  startLon: number,
  endLat: number,
  endLon: number
): Promise<RouteResult> {
  const fallbackDistance = calculateHaversineDistance(
    startLat,
    startLon,
    endLat,
    endLon
  );

  try {
    const coordinates =
      `${startLon},${startLat};${endLon},${endLat}`;

    const url =
      `https://router.project-osrm.org/route/v1/driving/${coordinates}?overview=full&geometries=geojson`;

    const response = await fetch(url, {
      signal: AbortSignal.timeout(5000),
    });

    if (!response.ok) {
      throw new Error("OSRM routing request failed");
    }

    const data = await response.json();

    if (
      data.code !== "Ok" ||
      !data.routes ||
      data.routes.length === 0
    ) {
      throw new Error("No road route found");
    }

    const route = data.routes[0];

    const routeCoordinates =
      route.geometry?.coordinates;

    if (
      !Array.isArray(routeCoordinates) ||
      routeCoordinates.length < 2
    ) {
      throw new Error("Road route geometry unavailable");
    }

    return {
      distanceKm: Number(
        (route.distance / 1000).toFixed(2)
      ),

      durationMinutes: Math.ceil(
        route.duration / 60
      ),

      routingMethod: "OSRM",

      coordinates: routeCoordinates as RouteCoordinate[],
    };
  } catch (error) {
    console.error(
      "Road routing unavailable. Using fallback distance:",
      error
    );

    return {
      distanceKm: Number(
        fallbackDistance.toFixed(2)
      ),

      durationMinutes: 0,

      routingMethod: "HAVERSINE_FALLBACK",

      coordinates: null,
    };
  }
}