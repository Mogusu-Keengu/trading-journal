import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { Authenticated, AuthLoading, Unauthenticated } from 'convex/react';
import { ConvexAuthProvider } from '@convex-dev/auth/react';
import App from './App.jsx';
import Login from './components/Login.jsx';
import SetupNeeded from './components/SetupNeeded.jsx';
import { JournalProvider } from './context/JournalContext.jsx';
import { convex } from './lib/convexClient.js';
import { convexApi } from './lib/api.js';
import './index.css';

const authApi = {
  refreshSession: convexApi.auth.refreshSession,
  signOut: convexApi.auth.signOut,
  isAuthenticated: convexApi.auth.isAuthenticated,
};

const Splash = () => <div className="grid h-full place-items-center text-sm text-zinc-500">Loading…</div>;

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    {!convex ? (
      <SetupNeeded />
    ) : (
      <BrowserRouter>
        <ConvexAuthProvider client={convex} api={authApi}>
          <AuthLoading><Splash /></AuthLoading>
          <Unauthenticated><Login /></Unauthenticated>
          <Authenticated>
            <JournalProvider>
              <App />
            </JournalProvider>
          </Authenticated>
        </ConvexAuthProvider>
      </BrowserRouter>
    )}
  </React.StrictMode>
);
