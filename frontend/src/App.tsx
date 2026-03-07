import React, { Suspense, lazy } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "react-hot-toast";

import { queryClient } from "./lib/queryClient";
import { useAuthStore } from "./store/authStore";
import Layout from "./components/Layout/Layout";
import LoadingSpinner from "./components/ui/LoadingSpinner";

// Lazy-loaded pages
const OnboardingPage = lazy(() => import("./pages/OnboardingPage"));
const DiscoveryPage = lazy(() => import("./pages/DiscoveryPage"));
const OrgDetailPage = lazy(() => import("./pages/OrgDetailPage"));
const IssuesPage = lazy(() => import("./pages/IssuesPage"));
const IssueDetailPage = lazy(() => import("./pages/IssueDetailPage"));
const ProposalsPage = lazy(() => import("./pages/ProposalsPage"));
const ProposalEditorPage = lazy(() => import("./pages/ProposalEditorPage"));
const SentimentPage = lazy(() => import("./pages/SentimentPage"));
const DashboardPage = lazy(() => import("./pages/DashboardPage"));
const LoginPage = lazy(() => import("./pages/LoginPage"));
const RoadmapPage = lazy(() => import("./pages/RoadmapPage"));
const ContributionTrackerPage = lazy(() => import("./pages/ContributionTrackerPage"));

function RequireAuth({ children }: { children: React.ReactNode }) {
  const { isAuthenticated } = useAuthStore();
  return isAuthenticated ? <>{children}</> : <Navigate to="/login" replace />;
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <Suspense fallback={<LoadingSpinner fullScreen />}>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route
              element={
                <RequireAuth>
                  <Layout />
                </RequireAuth>
              }
            >
              <Route index element={<Navigate to="/dashboard" replace />} />
              <Route path="dashboard" element={<DashboardPage />} />
              <Route path="onboarding" element={<OnboardingPage />} />
              <Route path="discovery" element={<DiscoveryPage />} />
              <Route path="discovery/:orgId" element={<OrgDetailPage />} />
              <Route path="issues" element={<IssuesPage />} />
              <Route path="issues/:issueId" element={<IssueDetailPage />} />
              <Route path="proposals" element={<ProposalsPage />} />
              <Route path="proposals/new" element={<ProposalEditorPage />} />
              <Route path="proposals/:proposalId" element={<ProposalEditorPage />} />
              <Route path="sentiment" element={<SentimentPage />} />
              <Route path="roadmap" element={<RoadmapPage />} />
              <Route path="tracker" element={<ContributionTrackerPage />} />
            </Route>
          </Routes>
        </Suspense>
        <Toaster position="top-right" />
      </BrowserRouter>
    </QueryClientProvider>
  );
}
