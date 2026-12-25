import { Suspense, lazy, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ConfirmProvider } from './context/ConfirmContext';
import { PwaProvider } from './context/PwaContext';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider } from './context/ToastContext';
import { SplashScreen } from './components/SplashScreen';
import { AppShellSkeleton } from './components/ui';
import { ProtectedRoute } from './routes/ProtectedRoute';
import { AppLayout } from './layouts/AppLayout';
import { AuthLayout } from './layouts/AuthLayout';

const LoginPage = lazy(() => import('./pages/LoginPage').then((m) => ({ default: m.LoginPage })));
const RegisterPage = lazy(() => import('./pages/RegisterPage').then((m) => ({ default: m.RegisterPage })));
const DashboardPage = lazy(() => import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage })));
const TripsPage = lazy(() => import('./pages/TripsPage').then((m) => ({ default: m.TripsPage })));
const CreateTripPage = lazy(() => import('./pages/CreateTripPage').then((m) => ({ default: m.CreateTripPage })));
const TripDetailsPage = lazy(() => import('./pages/TripDetailsPage').then((m) => ({ default: m.TripDetailsPage })));
const TripMembersPage = lazy(() => import('./pages/TripMembersPage').then((m) => ({ default: m.TripMembersPage })));
const ExpensesPage = lazy(() => import('./pages/ExpensesPage').then((m) => ({ default: m.ExpensesPage })));
const ExpensesTripsPage = lazy(() => import('./pages/ExpensesTripsPage').then((m) => ({ default: m.ExpensesTripsPage })));
const AddExpensePage = lazy(() => import('./pages/AddExpensePage').then((m) => ({ default: m.AddExpensePage })));
const EditExpensePage = lazy(() => import('./pages/EditExpensePage').then((m) => ({ default: m.EditExpensePage })));
const ExpenseSplitPage = lazy(() => import('./pages/ExpenseSplitPage').then((m) => ({ default: m.ExpenseSplitPage })));
const SettlementsPage = lazy(() => import('./pages/SettlementsPage').then((m) => ({ default: m.SettlementsPage })));
const AnalyticsPage = lazy(() => import('./pages/AnalyticsPage').then((m) => ({ default: m.AnalyticsPage })));
const SettingsPage = lazy(() => import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage })));

export default function App() {
  const [showSplash, setShowSplash] = useState(true);

  return (
    <ThemeProvider>
      <PwaProvider>
        <ToastProvider>
          <ConfirmProvider>
            <AuthProvider>
              {showSplash && <SplashScreen onDone={() => setShowSplash(false)} />}
              <BrowserRouter>
                <Suspense fallback={<AppShellSkeleton />}>
                  <Routes>
                    <Route element={<AuthLayout />}>
                      <Route path="/login" element={<LoginPage />} />
                      <Route path="/register" element={<RegisterPage />} />
                    </Route>

                    <Route element={<ProtectedRoute />}>
                      <Route element={<AppLayout />}>
                        <Route path="/" element={<DashboardPage />} />
                        <Route path="/trips" element={<TripsPage />} />
                        <Route path="/trips/new" element={<CreateTripPage />} />
                        <Route path="/expenses" element={<ExpensesTripsPage />} />
                        <Route path="/trips/:tripId" element={<TripDetailsPage />} />
                        <Route path="/trips/:tripId/members" element={<TripMembersPage />} />
                        <Route path="/trips/:tripId/expenses" element={<ExpensesPage />} />
                        <Route path="/trips/:tripId/expenses/new" element={<AddExpensePage />} />
                        <Route path="/trips/:tripId/expenses/:expenseId/edit" element={<EditExpensePage />} />
                        <Route path="/trips/:tripId/expenses/:expenseId/split" element={<ExpenseSplitPage />} />
                        <Route path="/trips/:tripId/settlements" element={<SettlementsPage />} />
                        <Route path="/trips/:tripId/analytics" element={<AnalyticsPage />} />
                        <Route path="/settings" element={<SettingsPage />} />
                      </Route>
                    </Route>

                    <Route path="*" element={<Navigate to="/" replace />} />
                  </Routes>
                </Suspense>
              </BrowserRouter>
            </AuthProvider>
          </ConfirmProvider>
        </ToastProvider>
      </PwaProvider>
    </ThemeProvider>
  );
}
