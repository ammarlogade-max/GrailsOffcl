import { supabase } from "./supabase";

const VISITOR_KEY = "grails_visitor_id";

export function trackSpinEvent(eventName: string, metadata: Record<string, unknown> = {}) {
  let visitorId = "";
  try { visitorId = window.localStorage.getItem(VISITOR_KEY) || ""; } catch { /* analytics must never block the customer */ }
  void Promise.resolve(supabase.rpc("record_spin_event", { p_event_name: eventName, p_visitor_id: visitorId || null, p_metadata: metadata })).then(() => undefined).catch(() => undefined);
}

export type SpinLocation = {
  latitude: number;
  longitude: number;
  accuracyMeters: number;
};

export function captureSpinLocation(): Promise<SpinLocation> {
  if (!("geolocation" in navigator)) {
    return Promise.reject(new Error("Location services are not supported by this browser."));
  }

  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      (position) => resolve({
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
        accuracyMeters: position.coords.accuracy,
      }),
      (error) => {
        if (error.code === error.PERMISSION_DENIED) {
          reject(new Error("Location permission is required to use Spin & Win."));
        } else if (error.code === error.POSITION_UNAVAILABLE) {
          reject(new Error("Your location could not be determined. Please enable location and try again."));
        } else {
          reject(new Error("Your location request timed out. Please try again."));
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 0,
      },
    );
  });
}

export async function recordSpinLocation(
  spinId: string,
  location: SpinLocation,
) {
  const { error } = await supabase.rpc("record_spin_location", {
    p_spin_id: spinId,
    p_latitude: location.latitude,
    p_longitude: location.longitude,
    p_accuracy_meters: location.accuracyMeters,
  });
  if (error) throw error;
}
