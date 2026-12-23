import React, { useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { LoginPage } from './pages/LoginPage';
import { DemandPlannerPage } from './pages/DemandPlannerPage';
import { DataReviewPage } from './pages/DataReviewPage';
import { MasterDataPage } from './pages/MasterDataPage';
import { LeadershipPage } from './pages/LeadershipPage';
import { DevGalleryPage } from './pages/DevGalleryPage';
import { NotFound } from './pages/NotFound';
import { RoleGuard } from './roles/RoleGuard';
import { useAuthStore } from './store/authStore';
import { ROUTES, roleHomeRoute } from './constants/routes';
import { useFeedbackStore } from './store/feedbackStore';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

const LandingRedirect: React.FC = () => {
  const user = useAuthStore((s) => s.user);
  return <Navigate to={roleHomeRoute(user?.role)} replace />;
};

export const App: React.FC = () => {
  useEffect(() => {
    void useFeedbackStore.getState().syncPending();
    const handlePageHide = () => {
      useFeedbackStore.getState().syncPendingBeacon();
    };
    window.addEventListener('pagehide', handlePageHide);
    return () => window.removeEventListener('pagehide', handlePageHide);
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Routes>
          <Route path={ROUTES.LOGIN} element={<LoginPage />} />
          <Route
            path={ROUTES.ROOT}
            element={
              <RoleGuard>
                <LandingRedirect />
              </RoleGuard>
            }
          />
          <Route
            path={ROUTES.DASHBOARD}
            element={
              <RoleGuard>
                <DemandPlannerPage />
              </RoleGuard>
            }
          />
          <Route
            path={ROUTES.SUMMARY}
            element={
              <RoleGuard>
                <DemandPlannerPage />
              </RoleGuard>
            }
          />
          <Route
            path={ROUTES.LEADERSHIP}
            element={
              <RoleGuard allowedRoles={['leadership']}>
                <LeadershipPage />
              </RoleGuard>
            }
          />
          <Route
            path={ROUTES.DATA_REVIEW}
            element={
              <RoleGuard allowedRoles={['demand_planner']}>
                <DataReviewPage />
              </RoleGuard>
            }
          />
          <Route
            path={ROUTES.MASTER_DATA}
            element={
              <RoleGuard allowedRoles={['demand_planner']}>
                <MasterDataPage />
              </RoleGuard>
            }
          />
          <Route path="/dev" element={<DevGalleryPage />} />
          <Route path={ROUTES.NOT_FOUND} element={<NotFound />} />
          <Route path="*" element={<Navigate to={ROUTES.NOT_FOUND} replace />} />
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
  );
};

export default App;
