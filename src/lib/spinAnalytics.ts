import { supabase } from "./supabase";

const VISITOR_KEY = "grails_visitor_id";

export function trackSpinEvent(eventName: string, metadata: Record<string, unknown> = {}) {
  let visitorId = "";
  try { visitorId = window.localStorage.getItem(VISITOR_KEY) || ""; } catch { /* analytics must never block the customer */ }
  void Promise.resolve(supabase.rpc("record_spin_event", { p_event_name: eventName, p_visitor_id: visitorId || null, p_metadata: metadata })).then(() => undefined).catch(() => undefined);
}
