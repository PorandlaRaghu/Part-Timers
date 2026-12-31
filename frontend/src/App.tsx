import { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './lib/auth';
import { LocationProvider } from './lib/location';
import { ThemeProvider } from './lib/theme';
import { Spinner } from './components/UI';
import { InstallAppPrompt } from './components/InstallAppPrompt';

// Lazy-loaded Customer Portal
const CustomerLoginPage = lazy(() =>
  import('./pages/customer/CustomerLoginPage').then((m) => ({ default: m.CustomerLoginPage }))
);
const CustomerRegisterPage = lazy(() =>
  import('./pages/customer/CustomerRegisterPage').then((m) => ({ default: m.CustomerRegisterPage }))
);
const CustomerDashboard = lazy(() =>
  import('./pages/customer/CustomerDashboard').then((m) => ({ default: m.CustomerDashboard }))
);
const RideBookingPage = lazy(() =>
  import('./pages/customer/RideBookingPage').then((m) => ({ default: m.RideBookingPage }))
);
const FoodDeliveryPage = lazy(() =>
  import('./pages/customer/FoodDeliveryPage').then((m) => ({ default: m.FoodDeliveryPage }))
);
const QuickDeliveryPage = lazy(() =>
  import('./pages/customer/QuickDeliveryPage').then((m) => ({ default: m.QuickDeliveryPage }))
);
const GroceryDeliveryPage = lazy(() =>
  import('./pages/customer/GroceryDeliveryPage').then((m) => ({ default: m.GroceryDeliveryPage }))
);
const ParcelDeliveryPage = lazy(() =>
  import('./pages/customer/ParcelDeliveryPage').then((m) => ({ default: m.ParcelDeliveryPage }))
);
const TrackingPage = lazy(() =>
  import('./pages/customer/TrackingPage').then((m) => ({ default: m.TrackingPage }))
);
const CustomerWalletPage = lazy(() =>
  import('./pages/customer/CustomerWalletPage').then((m) => ({ default: m.CustomerWalletPage }))
);
const CustomerInsurancePage = lazy(() =>
  import('./pages/customer/CustomerInsurancePage').then((m) => ({ default: m.CustomerInsurancePage }))
);

// Lazy-loaded Worker / Delivery Partner Portal
const WorkerLoginPage = lazy(() =>
  import('./pages/worker/WorkerLoginPage').then((m) => ({ default: m.WorkerLoginPage }))
);
const WorkerRegisterPage = lazy(() =>
  import('./pages/worker/WorkerRegisterPage').then((m) => ({ default: m.WorkerRegisterPage }))
);
const WorkerDashboard = lazy(() =>
  import('./pages/worker/WorkerDashboard').then((m) => ({ default: m.WorkerDashboard }))
);

function RouteFallback() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-3 bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400">
      <Spinner size="lg" />
      <p className="text-sm font-medium">Loading Part-Timers...</p>
    </div>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <LocationProvider>
          <BrowserRouter basename={import.meta.env.BASE_URL}>
          <Suspense fallback={<RouteFallback />}>
            <Routes>
              {/* Default route lands on Customer Homepage */}
              <Route path="/" element={<Navigate to="/customer" replace />} />

              {/* Customer Portal Routes */}
              <Route path="/customer" element={<CustomerDashboard />} />
              <Route path="/customer/login" element={<CustomerLoginPage />} />
              <Route path="/customer/register" element={<CustomerRegisterPage />} />
              <Route path="/customer/rides/:vehicle" element={<RideBookingPage />} />
              <Route path="/customer/food" element={<FoodDeliveryPage />} />
              <Route path="/customer/quick" element={<QuickDeliveryPage />} />
              <Route path="/customer/grocery" element={<GroceryDeliveryPage />} />
              <Route path="/customer/parcel" element={<ParcelDeliveryPage />} />
              <Route path="/customer/track/:bookingId" element={<TrackingPage />} />
              <Route path="/customer/wallet" element={<CustomerWalletPage />} />
              <Route path="/customer/insurance" element={<CustomerInsurancePage />} />

              {/* Worker / Partner Portal Routes */}
              <Route path="/worker" element={<WorkerDashboard />} />
              <Route path="/worker/login" element={<WorkerLoginPage />} />
              <Route path="/worker/register" element={<WorkerRegisterPage />} />
              <Route path="/worker/earnings" element={<WorkerDashboard />} />
              <Route path="/worker/insurance" element={<WorkerDashboard />} />
              <Route path="/worker/jobs" element={<WorkerDashboard />} />
              <Route path="/worker/active/:bookingId" element={<WorkerDashboard />} />

              {/* Fallback (Admin Portal lives independently in workon_ai/admin_portal/) */}
              <Route path="*" element={<Navigate to="/customer" replace />} />
            </Routes>
          </Suspense>
          <InstallAppPrompt />
        </BrowserRouter>
        </LocationProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}
