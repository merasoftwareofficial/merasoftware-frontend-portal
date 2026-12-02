import React from "react";

/** Shown on a lead once the person subscribes for upcoming offers from the website. */
const OfferSubscribedBadge = ({ className = "px-3 py-1 text-xs" }) => (
  <span
    className={[
      "inline-flex whitespace-nowrap rounded-full border border-teal-200 bg-teal-50 font-semibold text-teal-800",
      className,
    ].join(" ")}
  >
    Offer Subscribed
  </span>
);

export default OfferSubscribedBadge;
