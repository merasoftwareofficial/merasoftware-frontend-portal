import { useResource } from '../hooks/useResource';
import React, { useContext, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import {
  ArrowRight,
  FileText,
  LayoutDashboard,
  MessageSquare,
  PlusCircle,
  RefreshCw,
  Wallet,
  TriangleAlert,
  Layers3,
  Users2,
} from 'lucide-react';
import DashboardLayout from '../components/DashboardLayout';
import { AnimatedSection, getStaggerDelay } from '../components/PageMotion';
import SummaryApi from '../common';
import Context from '../context';
import { OrderList } from '../components/OrderListRow';
import GlassButton from '../components/GlassButton';
import Surface from '../components/Surface';
import displayINRCurrency from '../helpers/displayCurrency';
import { isProjectItem, isPlanItem, sortItemsLatestFirst } from '../helpers/orderType';
import { getRemainingDays, getOrderDisplayName, isActiveWorkItem, getOrderStateCode } from '../helpers/orderPresentation';
import { customerReturnState } from '../helpers/customerReturnNavigation';

const getItemLink = (order) =>
  isPlanItem(order) ? `/plan-details/${order._id}` : `/project-details/${order._id}`;

const MetricCard = ({ icon: Icon, label, value, helper, tone = 'neutral', to, state }) => {
  // The glow used to carry four colours — slate, blue, emerald, violet — and
  // three of them appeared nowhere else in the portal. It is decoration behind
  // a number, not a status, so it no longer tries to mean anything.
  //
  // A `highlight` prop used to paint one card green — but "you have no active
  // work" is not a success, and a green tile beside three plain ones read as a
  // status the others lacked. Emphasis now comes from the arrow affordance and
  // the card being a link, so all four look alike and only badges carry colour.
  // `neutral` used to read `bg-[rgb(var(--tint-rgb))]`, and --tint-rgb is
  // defined nowhere in the stylesheet — the neutral glow has been painting
  // nothing at all. --glow-neutral replaces it with a real value.
  //
  // The label is an eyebrow, not a heading. At text-base/semibold in
  // --text-primary it sat at the same weight as the value under it, so the four
  // tiles read as two competing lines each. It now matches the eyebrow shape
  // already used by Modal and WalletDetails (text-sm, bold, uppercase) but keeps
  // --text-secondary rather than --eyebrow-fg: four green labels would be colour
  // on something that is not a status.
  const glowMap = {
    neutral: 'bg-[var(--glow-neutral)]',
    emerald: 'bg-[var(--glow-accent)]',
  };

  const Wrapper = to ? Link : 'div';
  const wrapperProps = to ? { to, state } : {};

  return (
    <Surface
      as={Wrapper}
      tone="metric"
      sheen
      {...wrapperProps}
      className={[
        'group h-full p-3 transition-all duration-300 sm:p-5',
        // A link lifts on hover; a plain measurement does not.
        to ? 'hover:-translate-y-1' : '',
        'hover:bg-[var(--glass-bg-hover)]',
        to ? 'block' : '',
      ].join(' ')}
    >
      <div
        className={`pointer-events-none absolute -right-8 -top-8 h-32 w-32 rounded-full ${glowMap[tone] || glowMap.neutral} blur-3xl`}
        style={{ opacity: 'var(--glow-opacity)' }}
      />
      <div className="relative flex items-start justify-between gap-2 sm:gap-4">
        <div className="min-w-0">
          <p className="text-xs font-bold uppercase tracking-wide text-[var(--text-secondary)] sm:text-sm">{label}</p>
          <p className="mt-1 break-words text-lg font-bold text-[var(--text-primary)] sm:mt-2 sm:text-2xl">{value}</p>
          {helper ? <p className="mt-1 text-xs text-[var(--text-secondary)] sm:mt-2 sm:text-sm">{helper}</p> : null}
        </div>
        <div className={`hidden shrink-0 rounded-2xl border p-3 backdrop-blur-md border-[var(--glass-border-strong)] bg-[var(--glass-bg)] sm:block`}>
          {to ? <ArrowRight className="h-5 w-5 text-[var(--text-primary)] transition-transform group-hover:translate-x-0.5" /> : <Icon className="h-5 w-5 text-[var(--text-primary)]" />}
        </div>
      </div>
    </Surface>
  );
};

const CustomerDashboard = () => {
  const navigate = useNavigate();
  const user = useSelector((state) => state?.user?.user);
  const context = useContext(Context);

  const [orders, setOrders] = useState([]);
  const [referredLeadsCount, setReferredLeadsCount] = useState(0);

  const { refresh: fetchDashboardData, loading: ordersLoading, error: orderError } = useResource(user?._id ? SummaryApi.ordersList.url : null, next => setOrders(Array.isArray(next) ? next : []));
  const { error: referralError } = useResource(user?._id ? SummaryApi.myReferredLeads.url : null, next => setReferredLeadsCount(Array.isArray(next) ? next.length : 0));
  useEffect(() => { if (orderError || referralError) console.error(orderError || referralError); }, [orderError, referralError]);

  const dashboardItems = useMemo(
    () =>
      orders
        .filter((order) => isProjectItem(order) || isPlanItem(order))
        .sort(sortItemsLatestFirst)
        .slice(0, 5),
    [orders]
  );

  const activeProjects = useMemo(
    () =>
      orders
        .filter((order) => isProjectItem(order) && isActiveWorkItem(order))
        .sort(sortItemsLatestFirst),
    [orders]
  );

  const activePlans = useMemo(
    () =>
      orders
        .filter(
          (order) =>
            isPlanItem(order) &&
            isActiveWorkItem(order) &&
            // A plan also has to have validity left to be worth showing as active.
            getRemainingDays(order) > 0
        )
        .sort(sortItemsLatestFirst),
    [orders]
  );

  const activeWorkItemsCount = activeProjects.length + activePlans.length;

  const activeProject = useMemo(
    () => orders.find((order) => isProjectItem(order) && isActiveWorkItem(order)) || null,
    [orders]
  );

  const pendingApprovalCount = useMemo(
    () => orders.filter((order) => getOrderStateCode(order) === 'pending_approval').length,
    [orders]
  );

  const rejectedCount = useMemo(
    () => orders.filter((order) => getOrderStateCode(order) === 'rejected').length,
    [orders]
  );

  const openAlertsCount = pendingApprovalCount + rejectedCount;
  // OrderPage.js has separate "Pending" and "Rejected" tabs, no combined one —
  // when both kinds of alert exist, "All orders" is the closest single tab
  // that still shows everything the tile counted.
  const openAlertsTab =
    pendingApprovalCount > 0 && rejectedCount === 0
      ? 'pending'
      : rejectedCount > 0 && pendingApprovalCount === 0
        ? 'rejected'
        : 'all';

  const primaryWorkItem = activeProjects[0] || activePlans[0] || activeProject || null;
  const primaryAction = (() => {
    if (activeProjects.length === 1 && activePlans.length === 0) {
      return { label: 'Track Project', to: `/project-details/${activeProjects[0]._id}` };
    }

    if (activeProjects.length === 0 && activePlans.length === 1) {
      // The plan's own page (uploads, status, bills); /my-updates was the old mock page.
      return { label: 'Open My Plan', to: `/plan-details/${activePlans[0]._id}` };
    }

    if (activeProjects.length > 0 && activePlans.length > 0) {
      return { label: `${activeWorkItemsCount} Active Services`, to: '/projects-and-plans' };
    }

    if (activeProjects.length > 1) {
      return { label: `${activeProjects.length} Active Projects`, to: '/projects-and-plans' };
    }

    if (activePlans.length > 1) {
      return { label: `${activePlans.length} Active Plans`, to: '/projects-and-plans' };
    }

    return { label: 'Get a Service', to: '/start-new-project' };
  })();

  useEffect(() => {
    if (typeof context?.updateActiveProject === 'function') {
      context.updateActiveProject(activeProject);
    }
  }, [activeProject, context]);

  const openItem = (order) => {
    navigate(getItemLink(order), { state: customerReturnState('/dashboard') });
  };

  const firstName = (user?.name || '').trim().split(/\s+/)[0] || 'there';

  return (
      <DashboardLayout user={user} activeProject={activeProject}>
      <div
        className="relative min-h-[calc(100vh-4rem)] overflow-hidden px-4 py-6 sm:px-6 sm:py-10 lg:px-8 lg:py-14"
      >
        <div className="pointer-events-none absolute inset-0 bg-[var(--scrim)]" />

        <div className="relative mx-auto max-w-7xl">
          {(orderError || referralError || context?.walletError) && <p role="alert" className="mb-4 rounded-xl bg-[var(--glass-bg)] p-3 text-sm text-[var(--text-primary)]">Some information could not be refreshed and may be out of date. Please try again.</p>}
          {user?.isGuest ? (
            <div className="badge mx-auto mb-4 flex max-w-2xl items-center justify-center gap-2 badge-pending rounded-2xl px-3.5 py-2 text-center sm:mb-6 sm:px-4 sm:py-2.5">
              <span className="h-2 w-2 shrink-0 rounded-full bg-[var(--badge-pending-fg)]" />
              <p className="text-xs font-medium sm:text-sm">
                You're exploring a <span className="font-bold">Guest Demo Account</span> with ₹50,000 demo wallet money. Nothing here is real, and this account is cleared after 24 hours of inactivity.
              </p>
            </div>
          ) : null}

          <div className="sm:hidden">
            <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
              Hi, {firstName}
            </h1>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              {primaryWorkItem ? 'Pick up right where your work is.' : 'Start a new service or track your orders.'}
            </p>

            <Surface
              as={Link}
              to={primaryAction.to}
              state={customerReturnState('/dashboard')}
              tone="metric"
              sheen
              className="mt-4 block p-4 transition active:scale-[0.99]"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-bold uppercase tracking-wide text-[var(--text-secondary)]">
                    {primaryWorkItem ? (activeWorkItemsCount > 1 ? `${activeWorkItemsCount} active services` : 'Current active work') : 'Get started'}
                  </p>
                  <p className="mt-1 truncate text-lg font-bold text-[var(--text-primary)]">
                    {primaryWorkItem ? getOrderDisplayName(primaryWorkItem, 'Active work') : 'No active work yet'}
                  </p>
                </div>
                <span className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-accent-solid px-3.5 py-2 text-xs font-bold text-accent-on-solid">
                  {primaryAction.label}
                  <ArrowRight className="h-3.5 w-3.5" />
                </span>
              </div>
            </Surface>

            {openAlertsCount > 0 ? (
              <Link
                to="/order"
                state={{ ...customerReturnState('/dashboard'), initialTab: openAlertsTab }}
                className="mt-3 flex items-center justify-between gap-3 rounded-2xl border border-[var(--badge-pending-border)] bg-[var(--badge-pending-bg)] px-4 py-3 text-[var(--badge-pending-fg)]"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <TriangleAlert className="h-4 w-4 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-sm font-bold">{openAlertsCount} open alert{openAlertsCount === 1 ? '' : 's'}</p>
                    <p className="truncate text-xs opacity-90">Pending approvals or rejected payments</p>
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 shrink-0" />
              </Link>
            ) : null}

            <div className="mt-3 grid grid-cols-2 gap-2.5">
              <Link
                to="/user-invoices"
                state={customerReturnState('/dashboard')}
                className="flex min-h-[44px] items-center gap-2.5 rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-bg)] px-3.5 py-2.5 text-sm font-semibold text-[var(--text-primary)]"
              >
                <FileText className="h-4 w-4 shrink-0 text-[var(--accent-soft-fg)]" />
                <span>Invoices</span>
              </Link>
              <Link
                to="/wallet"
                state={customerReturnState('/dashboard')}
                className="flex min-h-[44px] items-center gap-2.5 rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-bg)] px-3.5 py-2.5 text-sm font-semibold text-[var(--text-primary)]"
              >
                <Wallet className="h-4 w-4 shrink-0 text-[var(--accent-soft-fg)]" />
                <span>Wallet</span>
              </Link>
              <Link
                to="/support"
                state={customerReturnState('/dashboard')}
                className="flex min-h-[44px] items-center gap-2.5 rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-bg)] px-3.5 py-2.5 text-sm font-semibold text-[var(--text-primary)]"
              >
                <MessageSquare className="h-4 w-4 shrink-0 text-[var(--accent-soft-fg)]" />
                <span>Support</span>
              </Link>
              <Link
                to="/my-referred-leads"
                state={customerReturnState('/dashboard')}
                className="flex min-h-[44px] items-center justify-between gap-2 rounded-2xl border border-[var(--glass-border)] bg-[var(--glass-bg)] px-3.5 py-2.5 text-sm font-semibold text-[var(--text-primary)]"
              >
                <span className="flex items-center gap-2">
                  <Users2 className="h-4 w-4 shrink-0 text-[var(--accent-soft-fg)]" />
                  <span>Referrals</span>
                </span>
                {referredLeadsCount > 0 ? <span className="text-xs text-[var(--text-secondary)]">{referredLeadsCount}</span> : null}
              </Link>
            </div>
          </div>

          <div className="hidden text-center sm:block">
            <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)] sm:text-3xl lg:text-4xl">
              Dashboard
            </h1>
            <p className="mx-auto mt-3 max-w-2xl text-base text-[var(--text-secondary)] sm:text-lg">
              Open the live project, check wallet balance, or start new work from here.
            </p>
          </div>

          <div className="mt-10 hidden grid-cols-2 gap-4 sm:grid xl:grid-cols-4">
            <AnimatedSection delay={getStaggerDelay(0)} className="h-full"><MetricCard
              icon={LayoutDashboard}
              label={primaryWorkItem ? 'Live project' : 'Services'}
              value={primaryWorkItem ? getOrderDisplayName(primaryWorkItem, 'Active work') : primaryAction.label}
              helper={primaryWorkItem ? activeWorkItemsCount > 1 ? `${activeWorkItemsCount} active items` : primaryAction.label : 'No active work running'}
              to={primaryAction.to} state={customerReturnState('/dashboard')}
            /></AnimatedSection>
            <AnimatedSection delay={getStaggerDelay(1)} className="h-full"><MetricCard icon={Wallet} label="Wallet balance" value={displayINRCurrency(context?.walletBalance || 0)} helper="Available wallet amount" tone="neutral" to="/wallet" state={customerReturnState('/dashboard')} /></AnimatedSection>
            <AnimatedSection delay={getStaggerDelay(2)} className="h-full"><MetricCard
              icon={TriangleAlert}
              label="Open alerts"
              value={String(pendingApprovalCount + rejectedCount)}
              helper="Pending approvals and rejected payments"
              tone="neutral"
              to={openAlertsCount > 0 ? '/order' : undefined}
              state={openAlertsCount > 0 ? { ...customerReturnState('/dashboard'), initialTab: openAlertsTab } : undefined}
            /></AnimatedSection>
            <AnimatedSection delay={getStaggerDelay(3)} className="h-full"><MetricCard icon={Users2} label="People connected" value={String(referredLeadsCount)} helper="Leads you referred" tone="neutral" to="/my-referred-leads" state={customerReturnState('/dashboard')} /></AnimatedSection>
          </div>

          <OrderList
            className="mt-6 sm:mt-10"
            title="Recent projects & plans"
            loading={ordersLoading && orders.length === 0}
            actions={(
              <>
                <GlassButton as={Link} to="/order" size="sm" className="hidden sm:inline-flex sm:px-4 sm:py-2.5">
                  View all orders
                  <ArrowRight className="h-4 w-4" />
                </GlassButton>
                <GlassButton onClick={fetchDashboardData} size="sm" className="sm:px-4 sm:py-2.5">
                  <RefreshCw className="h-4 w-4" />
                  <span className="hidden sm:inline">Refresh</span>
                </GlassButton>
              </>
            )}
            items={dashboardItems}
            onOpen={openItem}
            emptyIcon={Layers3}
            empty={(
              <>
                <h3 className="mt-4 text-lg font-semibold text-[var(--text-primary)]">No projects or plans yet</h3>
                <p className="mt-2 text-base text-[var(--text-secondary)]">
                  Your admin-created projects and purchased services will appear here.
                </p>
                <div className="mt-5">
                  <GlassButton as={Link} to="/start-new-project" variant="primary" size="lg">
                    <PlusCircle className="h-4 w-4" />
                    Get a Service
                  </GlassButton>
                </div>
              </>
            )}
          />
        </div>
      </div>
    </DashboardLayout>
  );
};

export default CustomerDashboard;
