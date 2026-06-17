import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider, useAuth } from './context/AuthContext';

import LandingPage from './pages/LandingPage';
import Onboarding from './pages/Onboarding';
import Dashboard from './pages/Dashboard';
import ForestProfile from './pages/ForestProfile';
import WrappedReportViewer from './pages/WrappedReportViewer';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      staleTime: 5 * 60 * 1000, // 5 minutes
      retry: 1,
    },
  },
});

const ProtectedRoute = ({ children }) => {
  const { user, isLoading } = useAuth();
  
  if (isLoading) return <div className="min-h-screen flex items-center justify-center" role="status" aria-live="polite">Loading...</div>;
  if (!user) return <Navigate to="/" />;
  
  return children;
};

const PublicOnlyRoute = ({ children }) => {
  const { user, isLoading } = useAuth();
  
  if (isLoading) return <div className="min-h-screen flex items-center justify-center" role="status" aria-live="polite">Loading...</div>;
  if (user) return <Navigate to="/dashboard" />;
  
  return children;
};

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <Router>
          <Routes>
            <Route 
              path="/" 
              element={
                <PublicOnlyRoute>
                  <LandingPage />
                </PublicOnlyRoute>
              } 
            />
            <Route 
              path="/onboarding" 
              element={
                <PublicOnlyRoute>
                  <Onboarding />
                </PublicOnlyRoute>
              } 
            />
            <Route 
              path="/dashboard" 
              element={
                <ProtectedRoute>
                  <Dashboard />
                </ProtectedRoute>
              } 
            />
            <Route 
              path="/forest" 
              element={
                <ProtectedRoute>
                  <ForestProfile />
                </ProtectedRoute>
              } 
            />
            <Route 
              path="/report/:period" 
              element={
                <ProtectedRoute>
                  <WrappedReportViewer />
                </ProtectedRoute>
              } 
            />
            <Route path="*" element={<Navigate to="/" />} />
          </Routes>
        </Router>
      </AuthProvider>
    </QueryClientProvider>
  );
}

export default App;
