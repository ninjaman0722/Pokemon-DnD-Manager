import React from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import Home from './pages/Home';
import TrainerManager from './pages/TrainerManager';
import HomebrewEngine from './pages/HomebrewEngine';
import BattleSetup from './pages/BattleSetup';
import DMBattlePage from './pages/DMBattlePage';
import TrainerBattlePage from './pages/TrainerBattlePage';
import Login from './pages/Login';
import ShareDetail from './pages/ShareDetail';
import Settings from './pages/Settings';
import Compendium from './pages/Compendium';
import ProtectedRoute from './components/common/ProtectedRoute';
import CampaignNavigation from './components/organisms/CampaignNavigation';
import ErrorBoundary from './components/common/ErrorBoundary';
import { DialogHost } from './components/organisms/DialogHost';

const App: React.FC = () => {
  return (
    <Router>
      <div className="min-h-[100dvh] bg-[var(--bg-surface)] text-[var(--text-core)] font-sans flex flex-col transition-colors duration-300">
        <CampaignNavigation />
        <main className="flex-grow">
          <ErrorBoundary>
            <Routes>
              {/* Public Routes */}
              <Route path="/" element={<Home />} />
              <Route path="/login" element={<Login />} />
              <Route
                path="/settings"
                element={
                  <ProtectedRoute>
                    <Settings />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/compendium"
                element={
                  <ProtectedRoute>
                    <Compendium />
                  </ProtectedRoute>
                }
              />

              {/* Protected Share/Deep-link Test Route */}
              <Route
                path="/share/:id"
                element={
                  <ProtectedRoute>
                    <ShareDetail />
                  </ProtectedRoute>
                }
              />

              {/* Protected Private DM Campaigns & Battlers Routes */}
              <Route
                path="/dm/manager"
                element={
                  <ProtectedRoute>
                    <TrainerManager />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/dm/homebrew"
                element={
                  <ProtectedRoute>
                    <HomebrewEngine />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/dm/setup/:roomId"
                element={
                  <ProtectedRoute>
                    <BattleSetup />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/dm/battle/:roomId"
                element={
                  <ProtectedRoute>
                    <DMBattlePage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/trainer/manager"
                element={
                  <ProtectedRoute>
                    <TrainerBattlePage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/trainer/:roomId"
                element={
                  <ProtectedRoute>
                    <TrainerBattlePage />
                  </ProtectedRoute>
                }
              />
            </Routes>
          </ErrorBoundary>
        </main>
        <DialogHost />
      </div>
    </Router>
  );
};

export default App;

