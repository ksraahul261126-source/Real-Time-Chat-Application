import React, { useContext } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import ChatLayout from './components/Layout/ChatLayout';
import LoginPage from './components/Auth/LoginPage';
import { AuthContext } from './context/AuthContext';
import ErrorBoundary from './components/ErrorBoundary';
import './index.css';

function App() {
  const { currentUser } = useContext(AuthContext);
  return (
    <ErrorBoundary>
      <div className="app-container">
        <Routes>
          <Route
            path="/login"
            element={!currentUser ? <LoginPage /> : <Navigate to="/" />}
          />
          <Route
            path="/"
            element={currentUser ? <ChatLayout /> : <Navigate to="/login" />}
          />
        </Routes>
      </div>
    </ErrorBoundary>
  );
}
export default App;
