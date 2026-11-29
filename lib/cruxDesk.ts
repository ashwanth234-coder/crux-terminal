/**
 * Opening Crux Desk from anywhere on a page (the landing page's Crux Desk door): the header's Crux Desk button listens
 * for this event. A link with ?desk (e.g. cruxprotocol.xyz/?desk) opens it once the page loads.
 */
export const OPEN_DESK_EVENT = "crux:open-desk";

export function openCruxDesk(): void {
  window.dispatchEvent(new Event(OPEN_DESK_EVENT));
}
