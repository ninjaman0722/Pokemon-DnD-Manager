import React from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import Home from './pages/Home';
import TrainerManager from './pages/TrainerManager';
import HomebrewEngine from './pages/HomebrewEngine';
import BattleSetup from './pages/BattleSetup';
import DMBattlePage from './pages/DMBattlePage';
import TrainerBattlePage from './pages/TrainerBattlePage';
import Login from './pages/Login';
import JoinCampaign from './pages/JoinCampaign';
import Settings from './pages/Settings';
import Compendium from './pages/Compendium';
import CampaignRoster from './pages/CampaignRoster';
import Encounters from './pages/Encounters';
import AreaMap from './pages/AreaMap';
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

              {/* Campaign invite link (copied from Home); signed-out users log in and come back */}
              <Route
                path="/join/:campaignId"
                element={
                  <ProtectedRoute>
                    <JoinCampaign />
                  </ProtectedRoute>
                }
              />

              {/* Protected Private DM Campaigns & Battlers Routes */}
              <Route
                path="/dm/roster"
                element={
                  <ProtectedRoute>
                    <CampaignRoster />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/dm/encounters"
                element={
                  <ProtectedRoute>
                    <Encounters />
                  </ProtectedRoute>
                }
              />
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
                path="/trainer/:roomId/areas"
                element={
                  <ProtectedRoute>
                    <AreaMap />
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

