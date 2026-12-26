import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './auth.jsx';
import Layout from './components/Layout.jsx';
import { ToastProvider } from './components/Toast.jsx';
import Bookings from './pages/Bookings.jsx';
import Customers from './pages/Customers.jsx';
import ExtraHours from './pages/ExtraHours.jsx';
import Login from './pages/Login.jsx';
import Overview from './pages/Overview.jsx';
import PatientReports from './pages/PatientReports.jsx';
import Reports from './pages/Reports.jsx';
import Services from './pages/Services.jsx';
import Staff from './pages/Staff.jsx';
import StaffActivity from './pages/StaffActivity.jsx';
import Subscriptions from './pages/Subscriptions.jsx';
import Vendors from './pages/Vendors.jsx';
import Whatsapp from './pages/Whatsapp.jsx';

function AppRoutes() {
  const { profile, booting } = useAuth();

  if (booting) {
    return (
      <div className="loading" style={{ minHeight: '100vh' }}>
        <span className="spinner" /> Checking your session…
      </div>
    );
  }

  if (!profile) {
    return (
      <Routes>
        <Route path="*" element={<Login />} />
      </Routes>
    );
  }

  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Overview />} />
        <Route path="bookings" element={<Bookings />} />
        <Route path="services" element={<Services />} />
        <Route path="vendors" element={<Vendors />} />
        <Route path="staff" element={<Staff />} />
        <Route path="staff-activity" element={<StaffActivity />} />
        <Route path="customers" element={<Customers />} />
        <Route path="subscriptions" element={<Subscriptions />} />
        <Route path="extra-hours" element={<ExtraHours />} />
        <Route path="patient-reports" element={<PatientReports />} />
        <Route path="reports" element={<Reports />} />
        <Route path="whatsapp" element={<Whatsapp />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
      </AuthProvider>
    </ToastProvider>
  );
}
