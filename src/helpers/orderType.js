export const PROJECT_CATEGORIES = new Set([
  'standard_websites',
  'dynamic_websites',
  'cloud_software_development',
  'app_development',
  'web_applications',
  'mobile_apps',
]);

export const PLAN_CATEGORIES = new Set(['website_updates', 'service_plan']);

// WHAT KIND OF THING IS THIS ORDER — one rule, asked the same way by both questions:
//
//   the order's OWN flag decides, and the catalogue category is only a fallback.
//
// The order is the contract. Its flags are written when it is created and never change; the
// catalogue product behind it is a template that an admin can retire or delete, and five live
// service orders have already had theirs removed. So an order must always be able to describe
// itself — the same principle backend/helpers/uploadType.js applies, and the same reason
// getOrderDisplayName reads the order's frozen name before the catalogue's.
//
// isProjectItem already worked this way. isPlanItem did not: it asked ONLY the catalogue. So
// when a service plan's product was deleted, the order stopped being a plan without becoming a
// project — it answered "no" to both questions. Five live orders were in exactly that state:
// they vanished from the Plans filter, showed no plan summary, and PlanDetails.js's own guard
// bounced them to the project page because they were "not a plan".
//
// Both questions now begin with the order's own flag, so neither can be undone by a catalogue
// change. Verified against live data before changing: no order answers yes to both, and none is
// left answering no to both.
export const isProjectItem = (order) =>
  Boolean(order?.isWebsiteProject) || PROJECT_CATEGORIES.has(order?.projectSnapshot?.category?.toLowerCase()) || PROJECT_CATEGORIES.has(order?.productId?.category?.toLowerCase());

export const isPlanItem = (order) =>
  Boolean(order?.isServicePlan) || PLAN_CATEGORIES.has(order?.productId?.category?.toLowerCase());

export const getActiveComplimentaryUpgrade = (order) => (
  Array.isArray(order?.complimentaryUpgrades)
    ? order.complimentaryUpgrades.find((item) => item?.status === 'in_progress') || null
    : null
);

export const hasActiveComplimentaryUpgrade = (order) => Boolean(getActiveComplimentaryUpgrade(order));

// A finished item is a completed project or a closed plan. Same conditions used
// by ProjectsAndPlans.js's getStatusMeta, kept here so every list ranks it the
// same way (single source of truth).
export const isFinishedItem = (order) => {
  if (hasActiveComplimentaryUpgrade(order)) return false;
  if (isProjectItem(order)) {
    return order?.projectProgress >= 100 || order?.currentPhase === 'completed';
  }
  if (isPlanItem(order)) {
    return (
      order?.planStatus === 'closed' ||
      !order?.isActive ||
      (order?.productId?.isMonthlyRenewablePlan || order?.productId?.isMonthlyLimitedPlan
        ? (order?.totalYearlyDaysRemaining || 0) <= 0
        : (order?.updatesUsed || 0) >= (order?.productId?.updateCount || 0))
    );
  }
  return false;
};

// Rank active complimentary-upgrade projects first, then running items, then finished items;
// within the same rank, latest update first.
export const sortItemsLatestFirst = (a, b) => {
  const upgradeDiff = (hasActiveComplimentaryUpgrade(b) ? 1 : 0) - (hasActiveComplimentaryUpgrade(a) ? 1 : 0);
  if (upgradeDiff !== 0) return upgradeDiff;
  const rankDiff = (isFinishedItem(a) ? 1 : 0) - (isFinishedItem(b) ? 1 : 0);
  if (rankDiff !== 0) return rankDiff;
  return new Date(b?.updatedAt || b?.createdAt || 0) - new Date(a?.updatedAt || a?.createdAt || 0);
};
