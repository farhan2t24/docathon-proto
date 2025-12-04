import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { useState } from 'react';
import LoginPage from './pages/LoginPage';
import ProtectedRoute from './components/ProtectedRoute';
import PatientAdmission from './components/PatientAdmission';
import DoctorDashboard from './components/DoctorDashboard';
import NurseDashboard from './components/NurseDashboard';
import LabDashboard from './components/LabDashboard';
import PatientPortal from './components/PatientPortal';
import IPDPatient from './pages/IPDPatient';
import { useAuth } from './auth/AuthContext';

/**
 * Main dashboard layout component.
 * Displays navigation tabs and renders the selected dashboard/component.
 */
function DashboardLayout({ role }) {
  const [activeTab, setActiveTab] = useState('dashboard');
  const { logout } = useAuth();

  // Define tabs based on role
  const getRoleTabs = () => {
    if (role === 'patient') {
      return [
        { id: 'dashboard', label: 'Dashboard' },
        { id: 'portal', label: 'Patient Portal' },
      ];
    }
    if (role === 'doctor') {
      return [{ id: 'dashboard', label: 'Doctor Dashboard' }];
    }
    if (role === 'nurse') {
      return [{ id: 'dashboard', label: 'Nurse Dashboard' }];
    }
    if (role === 'labtechnician') {
      return [{ id: 'dashboard', label: 'Lab Dashboard' }];
    }
    return [];
  };

  const tabs = getRoleTabs();

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <header className="border-b bg-white">
        <div className="max-w-6xl mx-auto px-4 py-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-xl font-semibold text-slate-900">Hospital Flow Prototype</h1>
            <p className="text-sm text-slate-500">
              OPD admission, ML discharge prediction, and real-time care coordination.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <nav className="flex gap-2 flex-wrap">
              {tabs.map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-3 py-1.5 rounded-full text-sm border transition ${
                    activeTab === tab.id
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </nav>
            <button
              onClick={logout}
              className="px-3 py-1.5 rounded-full text-sm border bg-red-50 text-red-700 border-red-200 hover:bg-red-100 transition"
            >
              Logout
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl mx-auto px-4 py-6 w-full">
        {role === 'patient' && activeTab === 'dashboard' && <PatientAdmission />}
        {role === 'patient' && activeTab === 'portal' && <PatientPortal />}
        {role === 'doctor' && activeTab === 'dashboard' && <DoctorDashboard />}
        {role === 'nurse' && activeTab === 'dashboard' && <NurseDashboard />}
        {role === 'labtechnician' && activeTab === 'dashboard' && <LabDashboard />}
      </main>
    </div>
  );
}

/**
 * Dashboard routes wrapped with ProtectedRoute guards.
 */
function PatientDashboard() {
  const { user } = useAuth();
  return <DashboardLayout role={user.role} />;
}

function DoctorDashboardRoute() {
  const { user } = useAuth();
  return <DashboardLayout role={user.role} />;
}

function NurseDashboardRoute() {
  const { user } = useAuth();
  return <DashboardLayout role={user.role} />;
}

function LabDashboardRoute() {
  const { user } = useAuth();
  return <DashboardLayout role={user.role} />;
}

/**
 * Main App component with routing.
 */
function App() {
  return (
    <Router>
      <Routes>
        {/* Public route: Login/Landing page */}
        <Route path="/" element={<LoginPage />} />

        {/* Protected routes: Role-based dashboards */}
        <Route
          path="/patient/dashboard"
          element={
            <ProtectedRoute requiredRole="patient">
              <PatientDashboard />
            </ProtectedRoute>
          }
        />

        <Route
          path="/doctor/dashboard"
          element={
            <ProtectedRoute requiredRole="doctor">
              <DoctorDashboardRoute />
            </ProtectedRoute>
          }
        />

        <Route
          path="/doctor/ipd-patient/:id"
          element={
            <ProtectedRoute requiredRole="doctor">
              <IPDPatient />
            </ProtectedRoute>
          }
        />

        <Route
          path="/nurse/dashboard"
          element={
            <ProtectedRoute requiredRole="nurse">
              <NurseDashboardRoute />
            </ProtectedRoute>
          }
        />

        <Route
          path="/lab/dashboard"
          element={
            <ProtectedRoute requiredRole="labtechnician">
              <LabDashboardRoute />
            </ProtectedRoute>
          }
        />

        {/* Catch-all: redirect to home */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Router>
  );
}

export default App;

