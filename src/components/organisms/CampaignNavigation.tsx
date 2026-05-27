import React, { useState } from 'react';
import { useLocation, Link } from 'react-router-dom';
import { Users, User, Beaker, Swords, Home, Sun, Moon, Palette, LogIn, LogOut, BookOpen } from 'lucide-react';
import { Tooltip, IconButton, Menu, MenuItem } from '@mui/material';
import { useThemeStore } from '../../stores/useThemeStore';
import type { ThemePreset } from '../../stores/useThemeStore';
import { useAuthStore } from '../../store/useAuthStore';

const CampaignNavigation: React.FC = () => {
  const location = useLocation();
  const path = location.pathname;
  const theme = useThemeStore((state) => state.theme);
  const mode = useThemeStore((state) => state.mode);
  const setTheme = useThemeStore((state) => state.setTheme);
  const toggleMode = useThemeStore((state) => state.toggleMode);
  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);
  const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null);
  const [userMenuAnchorEl, setUserMenuAnchorEl] = useState<null | HTMLElement>(null);

  // Persist navigation role context (DM vs Trainer) on shared pages like /compendium
  React.useEffect(() => {
    if (path.startsWith('/dm')) {
      localStorage.setItem('last_nav_type', 'dm');
    } else if (path.startsWith('/trainer')) {
      localStorage.setItem('last_nav_type', 'trainer');
    }
  }, [path]);

  const handleOpenMenu = (event: React.MouseEvent<HTMLButtonElement>) => {
    setAnchorEl(event.currentTarget);
  };

  const handleCloseMenu = () => {
    setAnchorEl(null);
  };

  const handleOpenUserMenu = (event: React.MouseEvent<HTMLButtonElement>) => {
    setUserMenuAnchorEl(event.currentTarget);
  };

  const handleCloseUserMenu = () => {
    setUserMenuAnchorEl(null);
  };

  const isHome = path === '/';
  const isDM = path.startsWith('/dm') || (path.startsWith('/compendium') && localStorage.getItem('last_nav_type') === 'dm');

  // Extract roomId if we are in setup, battle, or trainer page
  const roomIdMatch = path.match(/\/(?:setup|battle|trainer)\/([^/]+)/);
  const rawRoomId = roomIdMatch ? roomIdMatch[1] : null;
  const roomId = rawRoomId && rawRoomId !== 'manager' ? rawRoomId : null;
  const currentCampaignId = roomId || new URLSearchParams(location.search).get('campaignId') || '';

  const presets: { id: ThemePreset; name: string; colorClass: string }[] = [
    { id: 'nord', name: 'Polar Night', colorClass: 'bg-[#88c0d0]' },
    { id: 'volcano', name: 'Cinnabar Volcano', colorClass: 'bg-[#f97316]' },
    { id: 'forest', name: 'Viridian Forest', colorClass: 'bg-[#22c55e]' },
    { id: 'lavender', name: 'Lavender Ghost', colorClass: 'bg-[#a855f7]' },
    { id: 'pokedex', name: 'Retro Pokédex', colorClass: 'bg-[#ef4444]' },
  ];

  return (
    <div className="sticky top-0 z-50 backdrop-blur-md bg-[var(--bg-panel)]/80 border-b border-[var(--border-subtle)] shadow-lg transition-colors duration-300">
      <div className="max-w-7xl mx-auto px-4">
        <div className="flex justify-between items-center h-16">
          {/* Logo / Home */}
          <div className="flex-shrink-0 flex items-center">
            <Link to="/" className="flex items-center text-[var(--text-core)] hover:text-[var(--color-primary)] transition-colors">
              <Home size={20} className="mr-2" />
              <span className="font-bold text-lg hidden sm:block">PokeVTT</span>
            </Link>
          </div>

          {/* DM Navigation Tabs (Hidden on Home Page) */}
          {!isHome && (
            isDM ? (
              <div className="flex space-x-1 sm:space-x-4">
                <Link
                  to={`/dm/manager?campaignId=${currentCampaignId}`}
                  className={`flex items-center px-3 py-2 rounded-md text-sm font-medium transition-colors relative ${
                    path.startsWith('/dm/manager') 
                      ? 'bg-[var(--bg-raised)] text-[var(--color-primary)] shadow-inner border border-[var(--color-primary)]/20' 
                      : 'text-[var(--text-subtle)] hover:bg-[var(--bg-raised)] hover:text-[var(--text-core)] border border-transparent'
                  }`}
                >
                  <Users size={16} className="mr-2" />
                  Trainers & Party
                  {path.startsWith('/dm/manager') && (
                    <span className="absolute bottom-0 left-1/4 right-1/4 h-[2px] bg-[var(--color-secondary)] rounded-full shadow-[0_0_8px_var(--color-secondary)]" />
                  )}
                </Link>
                
                <Link
                  to={`/dm/homebrew?campaignId=${currentCampaignId}`}
                  className={`flex items-center px-3 py-2 rounded-md text-sm font-medium transition-colors relative ${
                    path.startsWith('/dm/homebrew') 
                      ? 'bg-[var(--bg-raised)] text-[var(--color-primary)] shadow-inner border border-[var(--color-primary)]/20' 
                      : 'text-[var(--text-subtle)] hover:bg-[var(--bg-raised)] hover:text-[var(--text-core)] border border-transparent'
                  }`}
                >
                  <Beaker size={16} className="mr-2" />
                  Homebrew Engine
                  {path.startsWith('/dm/homebrew') && (
                    <span className="absolute bottom-0 left-1/4 right-1/4 h-[2px] bg-[var(--color-secondary)] rounded-full shadow-[0_0_8px_var(--color-secondary)]" />
                  )}
                </Link>

                {roomId && (
                  <Link
                    to={`/dm/setup/${roomId}`}
                    className={`flex items-center px-3 py-2 rounded-md text-sm font-medium transition-colors relative ${
                      path.includes('/setup/') 
                        ? 'bg-[var(--bg-raised)] text-[var(--color-primary)] shadow-inner border border-[var(--color-primary)]/20' 
                        : 'text-[var(--text-subtle)] hover:bg-[var(--bg-raised)] hover:text-[var(--text-core)] border border-transparent'
                    }`}
                  >
                    <Swords size={16} className="mr-2" />
                    Battle Setup
                    {path.includes('/setup/') && (
                      <span className="absolute bottom-0 left-1/4 right-1/4 h-[2px] bg-[var(--color-secondary)] rounded-full shadow-[0_0_8px_var(--color-secondary)]" />
                    )}
                  </Link>
                )}

                {roomId && (
                  <Link
                    to={`/dm/battle/${roomId}`}
                    className={`flex items-center px-3 py-2 rounded-md text-sm font-medium transition-colors relative ${
                      path.includes('/battle/') 
                        ? 'bg-[var(--bg-raised)] text-[var(--color-primary)] shadow-inner border border-[var(--color-primary)]/30' 
                        : 'text-[var(--text-subtle)] hover:bg-[var(--bg-raised)] hover:text-[var(--text-core)] border border-transparent'
                    }`}
                  >
                    <Swords size={16} className="mr-2" />
                    Active Battle
                    {path.includes('/battle/') && (
                      <span className="absolute bottom-0 left-1/4 right-1/4 h-[2px] bg-[var(--color-secondary)] rounded-full shadow-[0_0_8px_var(--color-secondary)]" />
                    )}
                  </Link>
                )}

                {currentCampaignId && (
                  <Link
                    to={`/compendium?campaignId=${currentCampaignId}`}
                    className={`flex items-center px-3 py-2 rounded-md text-sm font-medium transition-colors relative ${
                      path.startsWith('/compendium') 
                        ? 'bg-[var(--bg-raised)] text-[var(--color-primary)] shadow-inner border border-[var(--color-primary)]/20' 
                        : 'text-[var(--text-subtle)] hover:bg-[var(--bg-raised)] hover:text-[var(--text-core)] border border-transparent'
                    }`}
                  >
                    <BookOpen size={16} className="mr-2" />
                    Compendium
                    {path.startsWith('/compendium') && (
                      <span className="absolute bottom-0 left-1/4 right-1/4 h-[2px] bg-[var(--color-secondary)] rounded-full shadow-[0_0_8px_var(--color-secondary)]" />
                    )}
                  </Link>
                )}
              </div>
            ) : (
              /* Trainer Navigation Tabs */
              <div className="flex space-x-2 sm:space-x-4">
                <Link
                  to="/trainer/manager"
                  className={`flex items-center px-3 py-2 rounded-md text-sm font-medium transition-colors relative ${
                    path === '/trainer/manager' 
                      ? 'bg-[var(--bg-raised)] text-[var(--color-primary)] shadow-inner border border-[var(--color-primary)]/20' 
                      : 'text-[var(--text-subtle)] hover:bg-[var(--bg-raised)] hover:text-[var(--text-core)] border border-transparent'
                  }`}
                >
                  <Users size={16} className="mr-2" />
                  My Character
                  {path === '/trainer/manager' && (
                    <span className="absolute bottom-0 left-1/4 right-1/4 h-[2px] bg-[var(--color-secondary)] rounded-full shadow-[0_0_8px_var(--color-secondary)]" />
                  )}
                </Link>

                {roomId && (
                  <>
                    <Link
                      to={`/trainer/${roomId}`}
                      className={`flex items-center px-3 py-2 rounded-md text-sm font-medium transition-colors relative ${
                        path === `/trainer/${roomId}` 
                          ? 'bg-[var(--bg-raised)] text-[var(--color-primary)] shadow-inner border border-[var(--color-primary)]/20' 
                          : 'text-[var(--text-subtle)] hover:bg-[var(--bg-raised)] hover:text-[var(--text-core)] border border-transparent'
                      }`}
                    >
                      <Swords size={16} className="mr-2" />
                      Battle Screen
                      {path === `/trainer/${roomId}` && (
                        <span className="absolute bottom-0 left-1/4 right-1/4 h-[2px] bg-[var(--color-secondary)] rounded-full shadow-[0_0_8px_var(--color-secondary)]" />
                      )}
                    </Link>

                    <Link
                      to={`/compendium?campaignId=${roomId}`}
                      className={`flex items-center px-3 py-2 rounded-md text-sm font-medium transition-colors relative ${
                        path.startsWith('/compendium') 
                          ? 'bg-[var(--bg-raised)] text-[var(--color-primary)] shadow-inner border border-[var(--color-primary)]/20' 
                          : 'text-[var(--text-subtle)] hover:bg-[var(--bg-raised)] hover:text-[var(--text-core)] border border-transparent'
                      }`}
                    >
                      <BookOpen size={16} className="mr-2" />
                      Compendium
                      {path.startsWith('/compendium') && (
                        <span className="absolute bottom-0 left-1/4 right-1/4 h-[2px] bg-[var(--color-secondary)] rounded-full shadow-[0_0_8px_var(--color-secondary)]" />
                      )}
                    </Link>
                  </>
                )}
              </div>
            )
          )}

          {/* Right Section: Theme Selector Controls */}
          <div className="flex items-center gap-2 sm:gap-4">
            {/* Desktop Theme Dots Row */}
            <div className="hidden sm:flex items-center gap-2.5 bg-[var(--bg-surface)] px-3.5 py-1.5 rounded-full border border-[var(--border-subtle)] transition-colors">
              {presets.map((preset) => (
                <Tooltip key={preset.id} title={preset.name} arrow>
                  <button
                    onClick={() => setTheme(preset.id)}
                    aria-label={`Switch to ${preset.name} theme`}
                    className={`w-4 h-4 rounded-full ${preset.colorClass} cursor-pointer transition-all duration-300 hover:scale-125 focus:outline-none ${
                      theme === preset.id
                        ? 'ring-2 ring-offset-2 ring-offset-[var(--bg-panel)] ring-[var(--color-primary)] scale-110 shadow-[0_0_8px_var(--color-primary)]'
                        : 'opacity-60 hover:opacity-100'
                    }`}
                  />
                </Tooltip>
              ))}
            </div>

            {/* Mobile Theme Menu Button */}
            <div className="sm:hidden">
              <Tooltip title="Switch Theme Preset" arrow>
                <IconButton
                  onClick={handleOpenMenu}
                  size="small"
                  className="text-[var(--text-subtle)] hover:text-[var(--text-core)] hover:bg-[var(--bg-raised)] transition-all p-2"
                  aria-label="theme-presets"
                >
                  <Palette size={20} className="text-[var(--text-subtle)] hover:text-[var(--text-core)]" />
                </IconButton>
              </Tooltip>
              
              <Menu
                anchorEl={anchorEl}
                open={Boolean(anchorEl)}
                onClose={handleCloseMenu}
                slotProps={{
                  paper: {
                    style: {
                      backgroundColor: 'var(--bg-panel)',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: '0.75rem',
                      boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.3)',
                    }
                  }
                }}
              >
                {presets.map((preset) => (
                  <MenuItem
                    key={preset.id}
                    onClick={() => {
                      setTheme(preset.id);
                      handleCloseMenu();
                    }}
                    style={{
                      fontFamily: 'var(--font-display)',
                      color: theme === preset.id ? 'var(--color-primary)' : 'var(--text-core)',
                      backgroundColor: theme === preset.id ? 'var(--bg-raised)' : 'transparent',
                      fontWeight: theme === preset.id ? 700 : 500,
                    }}
                    className="flex items-center gap-3 py-2 px-4 hover:bg-[var(--bg-raised)] transition-colors"
                  >
                    <span className={`w-3.5 h-3.5 rounded-full ${preset.colorClass} border border-black/10`} />
                    <span>{preset.name}</span>
                  </MenuItem>
                ))}
              </Menu>
            </div>

            {/* Light / Dark Mode Toggle */}
            <Tooltip title={mode === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'} arrow>
              <IconButton
                onClick={toggleMode}
                size="small"
                className="text-[var(--text-subtle)] hover:text-[var(--text-core)] hover:bg-[var(--bg-raised)] transition-all p-2 rounded-full border border-transparent hover:border-[var(--border-subtle)]"
                aria-label="theme-mode"
              >
                {mode === 'dark' ? (
                  <Sun size={20} className="text-yellow-400 transition-transform hover:rotate-45 duration-300" />
                ) : (
                  <Moon size={20} className="text-indigo-400 transition-transform hover:-rotate-12 duration-300" />
                )}
              </IconButton>
            </Tooltip>

            {/* Reactive Auth Access Button */}
            {user ? (
              <div className="relative flex items-center">
                <button
                  onClick={handleOpenUserMenu}
                  className="flex items-center gap-2 px-3 py-1.5 rounded-full border border-[var(--border-subtle)] hover:bg-[var(--bg-raised)] text-[var(--text-core)] transition-all cursor-pointer font-medium text-sm bg-[var(--bg-surface)] hover:border-[var(--color-primary)]/40"
                  aria-label="User menu"
                >
                  <User size={16} className="text-[var(--color-primary)]" />
                  <span className="max-w-[120px] truncate">
                    @{user.displayName || user.email?.split('@')[0]}
                  </span>
                </button>
                <Menu
                  anchorEl={userMenuAnchorEl}
                  open={Boolean(userMenuAnchorEl)}
                  onClose={handleCloseUserMenu}
                  slotProps={{
                    paper: {
                      style: {
                        backgroundColor: 'var(--bg-panel)',
                        border: '1px solid var(--border-subtle)',
                        borderRadius: '0.75rem',
                        boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.3)',
                        minWidth: '160px',
                        marginTop: '0.5rem',
                      }
                    }
                  }}
                >
                  <MenuItem
                    onClick={handleCloseUserMenu}
                    style={{
                      fontFamily: 'var(--font-display)',
                      color: 'var(--text-core)',
                      padding: 0,
                    }}
                    className="hover:bg-[var(--bg-raised)] transition-colors"
                  >
                    <Link to="/settings" className="w-full h-full block py-2 px-4 text-left text-inherit no-underline">
                      Account Settings
                    </Link>
                  </MenuItem>
                  <MenuItem
                    onClick={() => {
                      handleCloseUserMenu();
                      logout();
                    }}
                    style={{
                      fontFamily: 'var(--font-display)',
                      color: 'var(--color-hp-low)',
                    }}
                    className="hover:bg-[var(--bg-raised)] transition-colors py-2 px-4 flex items-center gap-2 border-t border-[var(--border-subtle)]/50"
                  >
                    <LogOut size={16} />
                    <span>Sign Out</span>
                  </MenuItem>
                </Menu>
              </div>
            ) : (
              <Tooltip title="Access Authenticator" arrow>
                <Link to="/login">
                  <IconButton
                    size="small"
                    className="text-[var(--text-subtle)] hover:text-[var(--color-brand)] hover:bg-[var(--bg-raised)] transition-all p-2 rounded-full border border-transparent hover:border-[var(--border-subtle)]"
                    aria-label="log-in"
                  >
                    <LogIn size={20} className="transition-transform hover:scale-105 duration-300 text-[var(--color-brand)]" />
                  </IconButton>
                </Link>
              </Tooltip>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default CampaignNavigation;
