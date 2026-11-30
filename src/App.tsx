import React from 'react';
import { BrowserRouter, HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppProvider, useApp } from './context/AppContext';
import { isStaticPagesMode } from './services/api';
import { LandingPage } from './pages/LandingPage';
import { AuthPage } from './pages/AuthPage';
import { OnboardingPage } from './pages/OnboardingPage';
import { DashboardPage } from './pages/DashboardPage';
import { VoiceCenterPage } from './pages/VoiceCenterPage';
import { SalesPage } from './pages/SalesPage';
import { CreditLedgerPage } from './pages/CreditLedgerPage';
import { CustomersPage } from './pages/CustomersPage';
import { InventoryPage } from './pages/InventoryPage';
import { ReorderIntelPage } from './pages/ReorderIntelPage';
import { ExpensesPage } from './pages/ExpensesPage';
import { FinanceAnalyticsPage } from './pages/FinanceAnalyticsPage';
import { InvoicesPage } from './pages/InvoicesPage';
import { SuppliersPage } from './pages/SuppliersPage';
import { WhatsAppAssistantPage } from './pages/WhatsAppAssistantPage';
import { RestaurantPage } from './pages/RestaurantPage';
import { BoutiquePage } from './pages/BoutiquePage';
import { ReportsPage } from './pages/ReportsPage';
import { AgentsCenterPage } from './pages/AgentsCenterPage';
import { SingleAgentPage } from './pages/SingleAgentPage';
import { CopilotPage } from './pages/CopilotPage';
import { SettingsPage } from './pages/SettingsPage';
import { CustomerFeedbackPage } from './pages/CustomerFeedbackPage';
import { UpiScannerPage } from './pages/UpiScannerPage';

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, authLoading } = useApp();
  if (authLoading) {
    return (
      <div className="min-h-screen bg-[#090B18] text-[#9296AD] flex items-center justify-center text-sm">
        Initializing VyaparVani Workspace...
      </div>
    );
  }
  if (!user) {
    return <Navigate to="/auth" replace />;
  }
  return <>{children}</>;
}

function RootEntry() {
  const { user, authLoading } = useApp();
  if (authLoading) {
    return (
      <div className="min-h-screen bg-[#090B18] text-[#9296AD] flex items-center justify-center text-sm">
        Initializing VyaparVani Workspace...
      </div>
    );
  }
  return <Navigate to={user ? '/app' : '/auth'} replace />;
}

function AppRoutes() {
  const { user } = useApp();

  return (
    <Routes>
      <Route path="/" element={<RootEntry />} />
      <Route path="/overview" element={<LandingPage />} />
      <Route path="/auth" element={user ? <Navigate to="/app" replace /> : <AuthPage />} />
      <Route
        path="/onboarding"
        element={
          <ProtectedRoute>
            <OnboardingPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/app"
        element={
          <ProtectedRoute>
            <DashboardPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/app/voice"
        element={
          <ProtectedRoute>
            <VoiceCenterPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/app/agents"
        element={
          <ProtectedRoute>
            <AgentsCenterPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/app/agent"
        element={<Navigate to="/app/agent/vani" replace />}
      />
      <Route
        path="/app/agent/:agentId"
        element={
          <ProtectedRoute>
            <SingleAgentPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/app/copilot"
        element={
          <ProtectedRoute>
            <CopilotPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/app/sales"
        element={
          <ProtectedRoute>
            <SalesPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/app/credit"
        element={
          <ProtectedRoute>
            <CreditLedgerPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/app/customers"
        element={
          <ProtectedRoute>
            <CustomersPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/app/invoices"
        element={
          <ProtectedRoute>
            <InvoicesPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/app/expenses"
        element={
          <ProtectedRoute>
            <ExpensesPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/app/finance"
        element={
          <ProtectedRoute>
            <FinanceAnalyticsPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/app/upi"
        element={
          <ProtectedRoute>
            <UpiScannerPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/app/feedback"
        element={
          <ProtectedRoute>
            <CustomerFeedbackPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/app/inventory"
        element={
          <ProtectedRoute>
            <InventoryPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/app/reorder"
        element={
          <ProtectedRoute>
            <ReorderIntelPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/app/suppliers"
        element={
          <ProtectedRoute>
            <SuppliersPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/app/whatsapp"
        element={
          <ProtectedRoute>
            <WhatsAppAssistantPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/app/restaurant"
        element={
          <ProtectedRoute>
            <RestaurantPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/app/boutique"
        element={
          <ProtectedRoute>
            <BoutiquePage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/app/reports"
        element={
          <ProtectedRoute>
            <ReportsPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/app/settings"
        element={
          <ProtectedRoute>
            <SettingsPage />
          </ProtectedRoute>
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  const Router = isStaticPagesMode() ? HashRouter : BrowserRouter;
  return (
    <AppProvider>
      <Router>
        <AppRoutes />
      </Router>
    </AppProvider>
  );
}
