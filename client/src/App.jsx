import { useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ConfirmProvider } from './context/ConfirmContext';
import { PwaProvider } from './context/PwaContext';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider } from './context/ToastContext';
import { SplashScreen } from './components/SplashScreen';
import { ProtectedRoute } from './routes/ProtectedRoute';
import { AppLayout } from './layouts/AppLayout';
import { AuthLayout } from './layouts/AuthLayout';

import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { DashboardPage } from './pages/DashboardPage';
import { TripsPage } from './pages/TripsPage';
import { CreateTripPage } from './pages/CreateTripPage';
import { TripDetailsPage } from './pages/TripDetailsPage';
import { TripMembersPage } from './pages/TripMembersPage';
import { ExpensesPage } from './pages/ExpensesPage';
import { ExpensesTripsPage } from './pages/ExpensesTripsPage';
import { AddExpensePage } from './pages/AddExpensePage';
import { EditExpensePage } from './pages/EditExpensePage';
import { ExpenseSplitPage } from './pages/ExpenseSplitPage';
import { SettlementsPage } from './pages/SettlementsPage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { SettingsPage } from './pages/SettingsPage';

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
              </BrowserRouter>
            </AuthProvider>
          </ConfirmProvider>
        </ToastProvider>
      </PwaProvider>
    </ThemeProvider>
  );
}
