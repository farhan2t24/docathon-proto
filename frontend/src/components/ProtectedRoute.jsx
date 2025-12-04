import { Navigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';

/**
 * ProtectedRoute guards routes based on AuthContext user and role.
 * 
 * Usage:
 *   <ProtectedRoute requiredRole="patient">
 *     <PatientDashboard />
 *   </ProtectedRoute>
 * 
 * If user is not logged in or role doesn't match, redirects to /.
 */
export default function ProtectedRoute({ children, requiredRole }) {
  const { user, loading } = useAuth();

  // Show nothing while loading to avoid flash
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="text-slate-600">Loading...</div>
      </div>
    );
  }

  // If no user, redirect to login
  if (!user) {
    return <Navigate to="/" replace />;
  }

  // If role is required and doesn't match, redirect to login
  if (requiredRole && user.role !== requiredRole) {
    return <Navigate to="/" replace />;
  }

  // User is authenticated and role matches, render children
  return children;
}
