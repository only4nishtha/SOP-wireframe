import React, { useEffect, useState } from 'react';
import { Lock } from 'lucide-react';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api';

interface AccessStatus {
  required: boolean;
  unlocked: boolean;
}

export const AccessCodeGate: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [status, setStatus] = useState<'loading' | 'locked' | 'unlocked'>('loading');
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const checkStatus = async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/access/status`, {
        credentials: 'same-origin',
      });
      if (!res.ok) throw new Error('Unable to verify access status');
      const data = (await res.json()) as AccessStatus;
      setStatus(!data.required || data.unlocked ? 'unlocked' : 'locked');
    } catch {
      setStatus('unlocked');
    }
  };

  useEffect(() => {
    void checkStatus();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch(`${API_BASE_URL}/access/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ code }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        setError(body.error || 'Invalid access code');
        return;
      }
      setStatus('unlocked');
    } catch {
      setError('Unable to verify access code. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  if (status === 'loading') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-bg-canvas text-text-secondary text-sm">
        Loading…
      </div>
    );
  }

  if (status === 'locked') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-bg-canvas px-4">
        <form
          onSubmit={handleSubmit}
          className="w-full max-w-sm rounded-card bg-surface border border-border shadow-sm p-6 space-y-4"
        >
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-primary-50 text-primary-700 flex items-center justify-center">
              <Lock className="w-4 h-4" />
            </div>
            <div>
              <h1 className="text-base font-semibold text-text-primary">Access code required</h1>
              <p className="text-xs text-text-secondary">Enter the workspace access code to continue.</p>
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="access-code-input" className="block text-xs font-medium text-text-secondary">
              Access code
            </label>
            <input
              id="access-code-input"
              type="password"
              autoFocus
              required
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="Enter access code"
              className="w-full px-3 py-2 text-sm rounded-card border border-border bg-surface text-text-primary focus:outline-none focus:ring-2 focus:ring-primary-500"
            />
          </div>

          {error && (
            <p role="alert" className="text-xs text-error">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting || !code}
            className="w-full py-2 px-4 rounded-card bg-primary-600 text-white text-sm font-medium hover:bg-primary-700 disabled:opacity-50 transition-colors cursor-pointer"
          >
            {submitting ? 'Verifying…' : 'Continue'}
          </button>
        </form>
      </div>
    );
  }

  return <>{children}</>;
};
