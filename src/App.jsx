import React from 'react';
import { Route, Routes } from 'react-router-dom';
import Layout from './components/Layout.jsx';
import TradeDrawer from './components/TradeDrawer.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Trades from './pages/Trades.jsx';
import Journal from './pages/Journal.jsx';
import Reports from './pages/Reports.jsx';
import Accounts from './pages/Accounts.jsx';
import { useJournal } from './context/JournalContext.jsx';
import Sessions from './pages/Sessions.jsx';

export default function App() {
  const { loaded } = useJournal();
  if (!loaded) return <div className="grid h-full place-items-center text-sm text-zinc-500">Loading your journal…</div>;
  return (
    <Layout>
      <Routes>
        <Route path="/" element={<Dashboard />} />
        <Route path="/trades" element={<Trades />} />
        <Route path="/journal" element={<Journal />} />
        <Route path="/reports" element={<Reports />} />
        <Route path="/sessions" element={<Sessions />} />
        <Route path="/accounts" element={<Accounts />} />
        <Route path="*" element={<Dashboard />} />
      </Routes>
      <TradeDrawer />
    </Layout>
  );
}
