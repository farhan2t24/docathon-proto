import React, { createContext, useContext, useEffect, useState } from 'react';

/**
 * ⚠️ PROTOTYPE-ONLY AUTH CONTEXT
 * 
 * This is a prototype authentication system for development/demo purposes ONLY.
 * It is NOT secure and should NEVER be used in production.
 * 
 * Features:
 * - No server-side validation or authentication
 * - Credentials stored in localStorage without encryption
 * - No JWTs, no password hashing, no registration
 * - Role-based routing only
 * 
 * To be replaced with real authentication before deployment.
 */

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  // Initialize user from localStorage on mount
  useEffect(() => {
    try {
      const storedUser = localStorage.getItem('prototype_user');
      if (storedUser) {
        setUser(JSON.parse(storedUser));
      }
    } catch (err) {
      console.error('Failed to load user from localStorage:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  const login = ({ email, role, name }) => {
    /**
     * ⚠️ PROTOTYPE ONLY
     * In production, this would validate credentials against a server.
     * Currently, it accepts any email/role/name combination and stores locally.
     */
    if (!email || !role) {
      console.error('Email and role are required');
      return false;
    }

    const userData = {
      email,
      role,
      name: name || email.split('@')[0], // Default to email prefix if no name provided
    };

    try {
      localStorage.setItem('prototype_user', JSON.stringify(userData));
      setUser(userData);
      return true;
    } catch (err) {
      console.error('Failed to save user to localStorage:', err);
      return false;
    }
  };

  const logout = () => {
    try {
      localStorage.removeItem('prototype_user');
      setUser(null);
    } catch (err) {
      console.error('Failed to logout:', err);
    }
  };

  return (
    <AuthContext.Provider value={{ user, login, logout, loading }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
