import { useResource } from '../hooks/useResource';
import { ADMIN_CATALOG_CACHE } from '../utils/resourceCache';
import React from 'react';
import { useSearchParams } from 'react-router-dom';
import AdminPageHeader from '../components/admin/AdminPageHeader';
import Surface from '../components/Surface';
import GlassButton from '../components/GlassButton';
import { PlansManager } from '../components/admin/AdminPlansManager';
import SummaryApi from '../common';

export default function AdminPlansPage() {
  const [search] = useSearchParams();
  const { data: catalogue, error, refresh } = useResource(SummaryApi.adminPlanCatalogue.url, undefined, { cache: ADMIN_CATALOG_CACHE });

  return (
    <div className="relative min-h-[calc(100vh-4rem)] overflow-hidden px-4 py-5 sm:px-6 sm:py-8 lg:px-8">
      <div className="pointer-events-none absolute inset-0 bg-[var(--scrim)]" />

      <div className="relative mx-auto flex max-w-7xl flex-col gap-6 sm:gap-8">
        <AdminPageHeader
          title="Manage Plans"
          subtitle="Set up plans, categories and availability. Existing client purchases keep their original terms."
        />

        <Surface radius="panel" sheen className="overflow-hidden">
          <div className="relative p-4 sm:p-6">
            {error && (
              <div role="alert" className="space-y-3 rounded-2xl border border-[var(--danger-border)] bg-[var(--danger-bg)] p-4 text-sm text-[var(--danger-fg)]">
                <p>{error}</p>
                <GlassButton size="sm" onClick={() => refresh()}>Try again</GlassButton>
              </div>
            )}
            {catalogue ? (
              <PlansManager
                key={search.get('create') === '1' ? 'create' : 'list'}
                initial={catalogue}
                onReload={refresh}
                startCreating={search.get('create') === '1'}
              />
            ) : !error && (
              <p role="status" className="py-8 text-center text-sm text-[var(--text-muted)]">
                Loading plans and categories…
              </p>
            )}
          </div>
        </Surface>
      </div>
    </div>
  );
}
