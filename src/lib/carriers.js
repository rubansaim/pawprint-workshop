const CARRIERS = {
  UPS: "https://www.ups.com/track?tracknum=",
  USPS: "https://tools.usps.com/go/TrackConfirmAction?tLabels=",
  FedEx: "https://www.fedex.com/fedextrack/?trknbr=",
  DHL: "https://www.dhl.com/global-en/home/tracking/tracking-express.html?submit=1&tracking-id=",
};

/** "fedex" -> "FedEx". Any other carrier is kept as typed; it just has no link. */
export const tidyCarrier = (name) =>
  Object.keys(CARRIERS).find((known) => known.toLowerCase() === name.toLowerCase()) ?? name;

export const trackingUrl = (carrier, number) =>
  carrier && number && CARRIERS[carrier] ? CARRIERS[carrier] + encodeURIComponent(number.replaceAll(" ", "")) : null;
