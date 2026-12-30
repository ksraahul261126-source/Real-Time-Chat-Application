import { createContext, useState, useEffect } from 'react';
import axios from 'axios';

// eslint-disable-next-line react-refresh/only-export-components
export const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const [currentUser, setCurrentUser] = useState(null);
  const [token, setToken] = useState(localStorage.getItem('token') || null);
  const [loading, setLoading] = useState(true);

  // Set default axios header when token changes
  useEffect(() => {
    if (token) {
      axios.defaults.headers.common['Authorization'] = `Bearer ${token}`;
      localStorage.setItem('token', token);
      
      // In a real app, you might want to fetch user profile here if you only stored the token
      // For now, we will store the user in localStorage too for simplicity
      const storedUser = localStorage.getItem('user');
      if (storedUser && !currentUser) {
        setTimeout(() => setCurrentUser(JSON.parse(storedUser)), 0);
      }
    } else {
      delete axios.defaults.headers.common['Authorization'];
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      setCurrentUser(null);
    }
    setLoading(false);
  }, [token]);

  const login = (userToken, userData) => {
    localStorage.setItem('user', JSON.stringify(userData));
    setToken(userToken);
    setCurrentUser(userData);
  };

  const logout = () => {
    setToken(null);
    setCurrentUser(null);
  };

  return (
    <AuthContext.Provider value={{ currentUser, token, login, logout, loading }}>
      {!loading && children}
    </AuthContext.Provider>
  );
};
