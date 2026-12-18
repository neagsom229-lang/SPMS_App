// frontend/src/context/AuthContext.jsx
import React, { createContext, useState, useContext, useEffect, useCallback } from 'react';
import apiClient from '../api/client';
import { toast } from 'react-hot-toast';

const AuthContext = createContext();

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [tenant, setTenant] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [loginAttempts, setLoginAttempts] = useState(0);
  const [isLocked, setIsLocked] = useState(false);
  const [lockRemaining, setLockRemaining] = useState(0);

  // ===== RESTORE & COUNT DOWN THE CLIENT-SIDE LOGIN LOCKOUT =====
  // UX guard only; the server rate limiter is the real control. Without this,
  // a reload silently cleared the lock while loginLockUntil still said locked.
  useEffect(() => {
    const lockUntil = Number(localStorage.getItem('loginLockUntil') || 0);
    const storedAttempts = Number(localStorage.getItem('loginAttempts') || 0);
    if (storedAttempts > 0) setLoginAttempts(storedAttempts);
    if (lockUntil > Date.now()) {
      setIsLocked(true);
      setLockRemaining(lockUntil - Date.now());
    } else if (lockUntil) {
      localStorage.removeItem('loginLockUntil');
      localStorage.removeItem('loginAttempts');
    }
  }, []);

  useEffect(() => {
    if (!isLocked) return undefined;
    const tick = () => {
      const lockUntil = Number(localStorage.getItem('loginLockUntil') || 0);
      const remaining = lockUntil - Date.now();
      if (remaining > 0) {
        setLockRemaining(remaining);
      } else {
        setIsLocked(false);
        setLockRemaining(0);
        setLoginAttempts(0);
        localStorage.removeItem('loginAttempts');
        localStorage.removeItem('loginLockUntil');
      }
    };
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [isLocked]);

  // ===== LOAD USER FROM LOCAL STORAGE =====
  useEffect(() => {
    const loadUser = async () => {
      try {
        const token = localStorage.getItem('token');
        const userData = localStorage.getItem('user');
        const tenantData = localStorage.getItem('tenant');

        if (token && userData) {
          const parsedUser = JSON.parse(userData);
          apiClient.defaults.headers.common['Authorization'] = `Bearer ${token}`;

          try {
            const meRes = await apiClient.get('/auth/me');
            const freshUser = meRes.data?.user || parsedUser;
            const mergedUser = {
              ...parsedUser,
              ...freshUser,
              id: freshUser.id ?? parsedUser.id ?? parsedUser.user_id,
              user_id: freshUser.user_id ?? parsedUser.user_id ?? freshUser.id,
              isSuperAdmin: freshUser.isSuperAdmin ?? parsedUser.isSuperAdmin ?? false,
            };

            localStorage.setItem('user', JSON.stringify(mergedUser));
            setUser(mergedUser);
            setIsSuperAdmin(mergedUser.isSuperAdmin || false);

            if (tenantData) {
              setTenant(JSON.parse(tenantData));
            } else if (mergedUser.tenant) {
              setTenant(mergedUser.tenant);
              localStorage.setItem('tenant', JSON.stringify(mergedUser.tenant));
            }
          } catch (verifyError) {
            const status = verifyError.response?.status;
            if (status === 401 || status === 403) {
              localStorage.removeItem('token');
              localStorage.removeItem('user');
              localStorage.removeItem('tenant');
              delete apiClient.defaults.headers.common['Authorization'];
              setUser(null);
              setTenant(null);
              setIsSuperAdmin(false);
            } else {
              // Network/server transient issue: keep local session to avoid false logout.
              setUser(parsedUser);
              setIsSuperAdmin(parsedUser.isSuperAdmin || false);
              if (tenantData) setTenant(JSON.parse(tenantData));
              else if (parsedUser.tenant) setTenant(parsedUser.tenant);
            }
          }
        }
      } catch (error) {
        console.error('Error loading user:', error.response?.status, error.message);
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        localStorage.removeItem('tenant');
        delete apiClient.defaults.headers.common['Authorization'];
      } finally {
        setLoading(false);
      }
    };

    loadUser();
  }, []);

  // ===== REGISTER (Self-Registration) =====
  const register = useCallback(async (formData) => {
    try {
      
      const response = await apiClient.post('/auth/register-client', {
        businessName: formData.businessName,
        email: formData.email,
        password: formData.password,
        phone: formData.phone || '',
        address: formData.address || '',
        subdomain: formData.subdomain
      });


      const { token, user: userData, tenant: tenantData } = response.data;

      if (!token || !userData) {
        throw new Error('Invalid response from server');
      }

      localStorage.setItem('token', token);
      localStorage.setItem('user', JSON.stringify(userData));
      
      if (tenantData) {
        localStorage.setItem('tenant', JSON.stringify(tenantData));
        setTenant(tenantData);
      }
      
      apiClient.defaults.headers.common['Authorization'] = `Bearer ${token}`;
      
      setUser(userData);
      setIsSuperAdmin(false);
      
      toast.success(`🎉 ${tenantData?.name || 'Business'} registered successfully!`);
      toast(`🔑 Your username: ${userData.username}`, { icon: 'ℹ️' });
      
      return { success: true, user: userData, tenant: tenantData };
      
    } catch (error) {
      console.error('❌ Registration error:', error.response?.status, error.message);
      
      const errorMessage = error.response?.data?.error || error.response?.data?.details || error.message || 'Registration failed';
      toast.error(`❌ ${errorMessage}`);
      
      return { 
        success: false, 
        error: errorMessage,
        status: error.response?.status
      };
    }
  }, []);

  // ===== PERSIST SESSION (shared by password login, OTP verify, Google sign-in) =====
  const persistSession = useCallback((token, userData) => {
    localStorage.setItem('token', token);
    localStorage.setItem('user', JSON.stringify(userData));

    if (userData.tenant) {
      localStorage.setItem('tenant', JSON.stringify(userData.tenant));
      setTenant(userData.tenant);
    } else {
      localStorage.setItem('tenant', JSON.stringify({ id: null, isSuperAdmin: true }));
      setTenant(null);
    }

    apiClient.defaults.headers.common['Authorization'] = `Bearer ${token}`;

    setLoginAttempts(0);
    localStorage.removeItem('loginAttempts');
    localStorage.removeItem('loginLockUntil');
    setIsLocked(false);
    setLockRemaining(0);

    setUser(userData);
    setIsSuperAdmin(userData.isSuperAdmin || false);
  }, []);

  // ===== LOGIN =====
  const login = useCallback(async (username, password) => {
    if (isLocked) {
      toast.error(`⛔ Account locked. Please wait ${Math.ceil(lockRemaining / 60000)} minutes.`);
      return { success: false, error: 'Account locked' };
    }

    try {
      
      const response = await apiClient.post('/auth/login', {
        username,
        password
      }, {
        timeout: 60000
      });


      const { token, user: userData, otpRequired, challengeToken, phone, expiresIn, method } = response.data;

      if (otpRequired && challengeToken) {
        return { success: false, otpRequired: true, challengeToken, phone, expiresIn, method };
      }

      if (!token || !userData) {
        throw new Error('Invalid response from server');
      }

      persistSession(token, userData);

      toast.success(`👋 Welcome back, ${userData.fullname || userData.username}!`);
      
      return { success: true, user: userData };
      
    } catch (error) {
      console.error('❌ Login error:', error.response?.status, error.message);
      
      if (error.isTimeout || error.message?.includes('timeout')) {
        toast.error('⏱️ Server is waking up. Please wait a moment and try again.');
        return { 
          success: false, 
          error: 'Server is starting up. Please try again in a few seconds.',
          isTimeout: true
        };
      }
      
      const errorMessage = error.response?.data?.error || error.message || 'Login failed';
      
      const newAttempts = loginAttempts + 1;
      setLoginAttempts(newAttempts);
      localStorage.setItem('loginAttempts', String(newAttempts));
      
      if (newAttempts >= 5) {
        setIsLocked(true);
        const lockDuration = 15 * 60 * 1000;
        setLockRemaining(lockDuration);
        localStorage.setItem('loginLockUntil', String(Date.now() + lockDuration));
        toast.error('⛔ Too many failed attempts. Account locked for 15 minutes.');
      } else {
        toast.error(`❌ ${errorMessage}`);
      }
      
      return { 
        success: false, 
        error: errorMessage,
        status: error.response?.status
      };
    }
  }, [isLocked, loginAttempts, lockRemaining, persistSession]);

  // ===== VERIFY LOGIN OTP (2FA) =====
  const verifyLoginOtp = useCallback(async (challengeToken, otp) => {
    try {
      const response = await apiClient.post('/auth/login/verify-otp', { challengeToken, otp }, { timeout: 60000 });
      const { token, user: userData } = response.data;
      if (!token || !userData) throw new Error('Invalid response from server');

      persistSession(token, userData);
      toast.success(`👋 Welcome back, ${userData.fullname || userData.username}!`);
      return { success: true, user: userData };
    } catch (error) {
      const errorMessage = error.response?.data?.error || error.message || 'Verification failed';
      return { success: false, error: errorMessage };
    }
  }, [persistSession]);

  // ===== LOGIN WITH GOOGLE (Google Identity Services ID token) =====
  const loginWithGoogle = useCallback(async (credential) => {
    if (isLocked) {
      toast.error(`⛔ Account locked. Please wait ${Math.ceil(lockRemaining / 60000)} minutes.`);
      return { success: false, error: 'Account locked' };
    }

    try {
      const response = await apiClient.post('/auth/google', { credential }, { timeout: 60000 });
      const { token, user: userData } = response.data;

      if (!token || !userData) {
        throw new Error('Invalid response from server');
      }

      persistSession(token, userData);
      toast.success(`👋 Welcome back, ${userData.fullname || userData.username}!`);
      return { success: true, user: userData };
    } catch (error) {
      console.error('❌ Google login error:', error.response?.status, error.message);
      const errorMessage =
        error.response?.data?.message ||
        error.response?.data?.error ||
        error.message ||
        'Google sign-in failed';
      toast.error(`❌ ${errorMessage}`);
      return {
        success: false,
        error: errorMessage,
        status: error.response?.status,
      };
    }
  }, [isLocked, lockRemaining, persistSession]);

  // ===== LOGOUT =====
  const logout = useCallback(() => {
    
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    localStorage.removeItem('tenant');
    localStorage.removeItem('loginAttempts');
    localStorage.removeItem('loginLockUntil');
    
    delete apiClient.defaults.headers.common['Authorization'];
    
    setUser(null);
    setTenant(null);
    setIsSuperAdmin(false);
    setLoginAttempts(0);
    setIsLocked(false);
    setLockRemaining(0);
    
    toast.success('👋 Logged out successfully');
  }, []);

  const value = {
    user,
    setUser,
    tenant,
    setTenant,
    loading,
    login,
    loginWithGoogle,
    verifyLoginOtp,
    register,
    logout,
    isSuperAdmin,
    loginAttempts,
    isLocked,
    lockRemaining,
  };

  // Don't show loading screen if we already have user data
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-900">
        <div className="text-center">
          <div className="w-16 h-16 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto"></div>
          <p className="mt-4 text-gray-600 dark:text-gray-400">Loading...</p>
        </div>
      </div>
    );
  }

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};

export default AuthContext;