import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { useResource } from './useResource';
import { invalidatePortalResources } from './usePortalUpdates';
import { cancelResourceReads, setResourceIdentity } from '../utils/resourceClient';
import { ADMIN_WORKSPACE_CACHE, CLIENT_CACHE, LEAD_CACHE, markAllStale, noteChanges, setFeedConnected } from '../utils/resourceCache';

global.IS_REACT_ACT_ENVIRONMENT = true;
let root, container, requests, identity = 0;
const UNCONFIRMED_POLICY = { domains: ['leads', 'users', 'communication'] };
function View() {
  const { data, loading, confirmed } = useResource('/list', undefined, { cache: UNCONFIRMED_POLICY });
  return <span>{loading ? 'loading' : `${data?.value}:${confirmed ? 'confirmed' : 'unconfirmed'}`}</span>;
}
beforeEach(() => {
  identity += 1;
  setResourceIdentity({ _id: `admin-${identity}`, role: 'admin' });
  setFeedConnected(true);
  requests = [];
  global.fetch = jest.fn((url, options) => new Promise(resolve => requests.push({ url, options, resolve })));
  container = document.createElement('div'); document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount());
  cancelResourceReads(); container.remove();
});
const reply = (request, value) => request.resolve({ ok: true, status: 200, json: async () => ({ success: true, data: { value } }) });
const show = () => act(async () => root.render(<View />));
const hide = () => act(async () => root.render(null));

test('unchanged data returns at once with no read', async () => {
  await show();
  await act(async () => reply(requests[0], 'one'));
  await hide(); await show();
  expect(container.textContent).toBe('one:confirmed');
  expect(requests).toHaveLength(1);
});
test('a relevant change shows the old data unconfirmed, then the new data', async () => {
  await show();
  await act(async () => reply(requests[0], 'one'));
  await hide();
  noteChanges([{ domain: 'communication' }]);
  await show();
  expect(container.textContent).toBe('one:unconfirmed');
  await act(async () => reply(requests[1], 'two'));
  expect(container.textContent).toBe('two:confirmed');
});
test('an unrelated change costs no read', async () => {
  await show();
  await act(async () => reply(requests[0], 'one'));
  await hide();
  noteChanges([{ domain: 'catalog' }]);
  await show();
  expect(requests).toHaveLength(1);
});
test('a change during a read leaves that answer stale', async () => {
  await show();
  noteChanges([{ domain: 'leads' }]);
  await act(async () => reply(requests[0], 'one'));
  await hide(); await show();
  expect(container.textContent).toBe('one:unconfirmed');
  await act(async () => reply(requests[1], 'two'));
});
test('with the feed down every return re-checks', async () => {
  await show();
  await act(async () => reply(requests[0], 'one'));
  await hide();
  setFeedConnected(false);
  await show();
  expect(requests).toHaveLength(2);
  await act(async () => reply(requests[1], 'two'));
});
test('a reconnect makes everything re-check', async () => {
  await show();
  await act(async () => reply(requests[0], 'one'));
  await hide();
  markAllStale();
  await show();
  expect(requests).toHaveLength(2);
  await act(async () => reply(requests[1], 'two'));
});
test('a deleted record drops the kept answer', async () => {
  await show();
  await act(async () => reply(requests[0], 'one'));
  await hide();
  markAllStale();
  await show();
  await act(async () => requests[1].resolve({ ok: false, status: 404, json: async () => ({ message: 'Lead not found' }) }));
  expect(container.textContent).toBe('undefined:unconfirmed');
});
test('an old answer past the limit is never shown', async () => {
  const realNow = Date.now;
  await show();
  await act(async () => reply(requests[0], 'one'));
  await hide();
  Date.now = () => realNow() + 31 * 60 * 1000;
  try {
    await show();
    expect(container.textContent).toBe('loading');
    await act(async () => reply(requests[1], 'two'));
  } finally { Date.now = realNow; }
});
test('another account never sees kept data, and nothing reaches browser storage', async () => {
  await show();
  await act(async () => reply(requests[0], 'SECRET'));
  expect(JSON.stringify({ ...localStorage, ...sessionStorage })).not.toContain('SECRET');
  await hide();
  await act(async () => setResourceIdentity({ _id: 'someone-else', role: 'admin' }));
  await show();
  expect(container.textContent).toBe('loading');
  await act(async () => reply(requests[requests.length - 1], 'theirs'));
  expect(container.textContent).toContain('theirs');
  await hide();
  await act(async () => setResourceIdentity({ _id: `admin-${identity}`, role: 'admin' }));
  await show();
  expect(container.textContent).toBe('loading');
  await act(async () => reply(requests[requests.length - 1], 'mine'));
});

 test('customer orders are reused across mounts and a relevant event invalidates them', async () => {
  setResourceIdentity({ _id: 'customer-one', role: 'customer' });
  setFeedConnected(true);
  function Customer() { const { data, loading } = useResource('/api/get-order'); return <span>{loading ? 'loading' : data?.value}</span>; }
  await act(async () => root.render(<Customer />));
  await act(async () => reply(requests[0], 'first'));
  await act(async () => root.render(null));
  setFeedConnected(true); // A portal shell subscriber keeps the real feed open across navigation.
  await act(async () => root.render(<Customer />));
  expect(container.textContent).toBe('first');
  expect(requests).toHaveLength(1);
  await act(async () => root.render(null));
  noteChanges([{ domain: 'catalog' }]);
  setFeedConnected(true);
  await act(async () => root.render(<Customer />));
  expect(requests).toHaveLength(2);
  await act(async () => reply(requests[1], 'updated'));
  expect(container.textContent).toBe('updated');
});

test('change during read must not mark that response confirmed', async () => {
  await show();
  noteChanges([{ domain: 'leads' }]);
  await act(async () => reply(requests[0], 'one'));
  expect(container.textContent).toBe('one:unconfirmed');
});


test('customer mutation invalidates a mounted ticket without a live feed', async () => {
  setResourceIdentity({ _id: 'customer-mutation', role: 'customer' });
  function Customer() { const { data } = useResource('/api/get-user-tickets?page=1'); return <span>{data?.value}</span>; }
  await act(async () => root.render(<Customer />));
  await act(async () => reply(requests[0], 'before'));
  await act(async () => { invalidatePortalResources(['tickets']); await new Promise(resolve => setTimeout(resolve, 250)); });
  expect(requests).toHaveLength(2);
  await act(async () => reply(requests[1], 'after'));
  expect(container.textContent).toBe('after');
});

test('authorization failure clears retained customer data', async () => {
  setResourceIdentity({ _id: 'customer-private', role: 'customer' });
  function Customer() { const { data, refresh } = useResource('/api/get-order'); return <button onClick={refresh}>{data?.value || 'empty'}</button>; }
  await act(async () => root.render(<Customer />));
  await act(async () => reply(requests[0], 'private'));
  await act(async () => container.querySelector('button').click());
  await act(async () => requests[1].resolve({ ok: false, status: 403, json: async () => ({ message: 'Denied' }) }));
  expect(container.textContent).toBe('empty');
});

test('customer order details block actions until a stale entry is checked', async () => {
  setResourceIdentity({ _id: 'customer-detail', role: 'customer' });
  function Detail() {
    const { data, loading, error } = useResource('/api/order-details/one');
    return <span>{loading ? 'checking' : error ? 'error' : data?.value}</span>;
  }
  await act(async () => root.render(<Detail />));
  await act(async () => reply(requests[0], 'old detail'));
  await act(async () => root.render(null));
  noteChanges([{ domain: 'invoices' }]); setFeedConnected(true);
  await act(async () => root.render(<Detail />));
  expect(container.textContent).toBe('checking');
  await act(async () => reply(requests[1], 'new detail'));
  expect(container.textContent).toBe('new detail');
  await act(async () => root.render(null));
  noteChanges([{ domain: 'orders' }]); setFeedConnected(true);
  await act(async () => root.render(<Detail />));
  await act(async () => requests[2].resolve({ ok: false, status: 503, json: async () => ({ message: 'Unavailable' }) }));
  expect(container.textContent).toBe('error');
  expect(container.textContent).not.toContain('new detail');
});

test('background refresh on confirmedOnly order details keeps visible screen and survives transient 503', async () => {
  setResourceIdentity({ _id: 'customer-bg', role: 'customer' });
  function Detail() {
    const { data, loading, refreshing, refresh } = useResource('/api/order-details/bg-safe');
    return (
      <div>
        <span>{loading ? 'checking' : `${data?.value || 'empty'}${refreshing ? ':refreshing' : ''}`}</span>
        <button onClick={() => refresh()}>Refresh</button>
      </div>
    );
  }
  await act(async () => root.render(<Detail />));
  expect(container.textContent).toContain('checking');
  await act(async () => reply(requests[0], 'loaded'));
  expect(container.textContent).toContain('loaded');

  // Background refresh (focus / SSE / reconnect) must not unmount the screen into loading.
  await act(async () => container.querySelector('button').click());
  expect(container.textContent).toContain('loaded:refreshing');
  expect(container.textContent).not.toContain('checking');

  // Transient 503 during background refresh must preserve the already-loaded screen.
  await act(async () => requests[1].resolve({ ok: false, status: 503, json: async () => ({ message: 'Temporary error' }) }));
  expect(container.textContent).toContain('loaded');
  expect(container.textContent).not.toContain('checking');

  await act(async () => container.querySelector('button').click());
  await act(async () => reply(requests[2], 'updated'));
  expect(container.textContent).toContain('updated');
});

test('background refresh on already-confirmed LEAD_CACHE keeps confirmed true', async () => {
  function LeadView() {
    const { data, confirmed, refresh } = useResource('/api/admin/leads/lead-1', undefined, { cache: LEAD_CACHE, eventId: 'lead-1' });
    return (
      <div>
        <span>{`${data?.value || 'none'}:${confirmed ? 'confirmed' : 'unconfirmed'}`}</span>
        <button onClick={() => refresh(true)}>Refresh</button>
      </div>
    );
  }
  await act(async () => root.render(<LeadView />));
  await act(async () => reply(requests[0], 'lead-v1'));
  expect(container.querySelector('span').textContent).toBe('lead-v1:confirmed');

  // Background refresh (even if a communication event happens mid-flight) must not re-lock the screen.
  await act(async () => container.querySelector('button').click());
  expect(container.querySelector('span').textContent).toBe('lead-v1:confirmed');
  noteChanges([{ domain: 'communication' }]);
  await act(async () => reply(requests[1], 'lead-v2'));
  expect(container.querySelector('span').textContent).toBe('lead-v2:confirmed');
});

test('rapid route transition keeps live feed connected so cached order details open without loading', async () => {

  const OriginalEventSource = global.EventSource;
  const sources = [];
  class FakeEventSource {
    constructor(url) { this.url = url; this.closed = false; sources.push(this); }
    close() { this.closed = true; }
  }
  global.EventSource = FakeEventSource;
  try {
    setResourceIdentity({ _id: 'customer-nav', role: 'customer' });
    function Detail() {
      const { data, loading } = useResource('/api/order-details/nav-safe');
      return <span>{loading ? 'checking' : data?.value}</span>;
    }
    await act(async () => root.render(<Detail />));
    expect(sources).toHaveLength(1);
    // Initial SSE ready reconciles any pre-connect in-flight read; once the reconciled read finishes,
    // the cache entry is fresh while the feed remains connected.
    await act(async () => sources[0].onmessage({ data: JSON.stringify({ type: 'ready' }) }));
    await act(async () => reply(requests[0], 'cached-order'));
    await act(async () => new Promise(resolve => setTimeout(resolve, 250)));
    await act(async () => reply(requests[1], 'cached-order'));
    expect(container.textContent).toBe('cached-order');

    // Simulate navigating away and back within the grace window.
    await act(async () => root.render(null));
    await act(async () => root.render(<Detail />));
    expect(sources).toHaveLength(1);
    expect(sources[0].closed).toBe(false);
    expect(requests).toHaveLength(2);
    expect(container.textContent).toBe('cached-order');
  } finally {
    await act(async () => root.render(null));
    setResourceIdentity(null);
    global.EventSource = OriginalEventSource;
  }
});

test('stale customer list shows loading instead of flashing old data', async () => {
  setResourceIdentity({ _id: 'customer-no-flash', role: 'customer' });
  setFeedConnected(true);
  const seenCallbacks = [];
  function Orders() {
    const { data, loading } = useResource('/api/get-order', next => seenCallbacks.push(next?.value || null));
    return <span>{loading ? 'loading' : data?.value}</span>;
  }
  await act(async () => root.render(<Orders />));
  await act(async () => reply(requests[0], 'old-orders'));
  expect(container.textContent).toBe('old-orders');

  await act(async () => root.render(null));
  noteChanges([{ domain: 'orders' }]);
  setFeedConnected(true);
  seenCallbacks.length = 0;

  await act(async () => root.render(<Orders />));
  expect(container.textContent).toBe('loading');
  expect(seenCallbacks).toEqual([]);

  await act(async () => reply(requests[1], 'fresh-orders'));
  expect(container.textContent).toBe('fresh-orders');
  expect(seenCallbacks).toEqual(['fresh-orders']);
});

test('customer plan and package catalogues render immediately from cache and invalidate on catalog changes', async () => {
  const OriginalEventSource = global.EventSource;
  const sources = [];
  class FakeEventSource {
    constructor(url) { this.url = url; this.closed = false; sources.push(this); }
    close() { this.closed = true; }
  }
  global.EventSource = FakeEventSource;
  try {
    setResourceIdentity({ _id: 'customer-catalog', role: 'customer' });
    function CatalogueView({ url }) {
      const { data, loading } = useResource(url);
      return <span>{loading ? 'loading' : data?.value}</span>;
    }

    for (const url of ['/api/customer/service-plan-catalogue', '/api/package-starts/catalogue', '/api/customer/project-categories']) {
      requests.length = 0;
      await act(async () => root.render(<CatalogueView url={url} />));
      await act(async () => sources[sources.length - 1].onmessage({ data: JSON.stringify({ type: 'ready' }) }));
      await act(async () => reply(requests[0], 'v1'));
      await act(async () => new Promise(resolve => setTimeout(resolve, 250)));
      if (requests[1]) await act(async () => reply(requests[1], 'v1'));
      const initialCount = requests.length;
      expect(container.textContent).toBe('v1');

      await act(async () => root.render(null));
      await act(async () => root.render(<CatalogueView url={url} />));
      expect(container.textContent).toBe('v1');
      expect(requests).toHaveLength(initialCount);

      await act(async () => root.render(null));
      noteChanges([{ domain: 'catalog' }]);
      await act(async () => root.render(<CatalogueView url={url} />));
      expect(container.textContent).toBe('loading');
      await act(async () => reply(requests[initialCount], 'v2'));
      expect(container.textContent).toBe('v2');
      await act(async () => root.render(null));
    }
  } finally {
    await act(async () => root.render(null));
    setResourceIdentity(null);
    global.EventSource = OriginalEventSource;
  }
});

test('LEAD_CACHE, CLIENT_CACHE, ADMIN_WORKSPACE_CACHE and customer offer-reservations enforce confirmedOnly', async () => {
  expect(LEAD_CACHE.confirmedOnly).toBe(true);
  expect(CLIENT_CACHE.confirmedOnly).toBe(true);
  expect(ADMIN_WORKSPACE_CACHE.confirmedOnly).toBe(true);

  function AdminWorkspaceView() {
    const { data, loading } = useResource('/api/admin/user-workspace?customerId=c1', undefined, { cache: ADMIN_WORKSPACE_CACHE });
    return <span>{loading ? 'loading' : data?.value}</span>;
  }
  await act(async () => root.render(<AdminWorkspaceView />));
  await act(async () => reply(requests[0], 'ws-v1'));
  expect(container.textContent).toBe('ws-v1');

  await act(async () => root.render(null));
  setFeedConnected(true);
  await act(async () => root.render(<AdminWorkspaceView />));
  expect(container.textContent).toBe('ws-v1');
  expect(requests).toHaveLength(1);

  await act(async () => root.render(null));
  noteChanges([{ domain: 'invoices' }]);
  setFeedConnected(true);
  await act(async () => root.render(<AdminWorkspaceView />));
  expect(container.textContent).toBe('loading');
  await act(async () => reply(requests[1], 'ws-v2'));
  expect(container.textContent).toBe('ws-v2');
});
