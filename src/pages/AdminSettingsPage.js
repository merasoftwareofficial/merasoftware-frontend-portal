import React from 'react';
import AdminPageHeader from '../components/admin/AdminPageHeader';
import BusinessSettings from '../components/admin/BusinessSettings';
import GlassButton from '../components/GlassButton';
import { WEBSITE_URL } from '../helpers/brand';

export default function AdminSettingsPage() {
  const base = process.env.REACT_APP_BACKEND_URL;
  return (
    <div className="relative min-h-[calc(100vh-4rem)] overflow-hidden px-4 py-5 sm:px-6 sm:py-8 lg:px-8">
      <div className="pointer-events-none absolute inset-0 bg-[var(--scrim)]" />

      <div className="relative mx-auto flex max-w-7xl flex-col gap-6 sm:gap-8">
        <AdminPageHeader
          title="Business details"
          subtitle="Manage invoice details and your team notification contacts."
          actions={(
            <GlassButton
              as="a"
              href={`${WEBSITE_URL}/admin/communication?panel=email-review&app=portal`}
              size="md"
            >
              Communication settings →
            </GlassButton>
          )}
        />

        <BusinessSettings
          contactEndpoint={`${base}/api/admin/my-settings`}
          invoiceEndpoint={`${base}/api/admin/invoice-settings`}
        />
      </div>
    </div>
  );
}
