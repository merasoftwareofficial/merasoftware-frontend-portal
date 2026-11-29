import React from 'react';
import Spinner from './Spinner';

// Delegates to the portal's single Spinner mark (Spinner.js) so legacy callers
// inherit the same themed, accessible loader instead of the clipped triangle CSS.
const TriangleMazeLoader = ({ label = 'Loading…' }) => (
  <div className="flex flex-col items-center justify-center gap-3 p-4 text-center">
    <Spinner size="page" />
    <span className="text-sm font-medium text-[var(--text-secondary)]" role="status">
      {label}
    </span>
  </div>
);

export default TriangleMazeLoader;
