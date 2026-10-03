import { Typography } from '../atoms/Typography';
import React, { useState } from 'react';
import { useLocation, Link } from 'react-router-dom';
import { Users, User, Beaker, Swords, Home, Sun, Moon, MoonStar, Palette, LogIn, LogOut, BookOpen } from 'lucide-react';
import { Tooltip, IconButton, Menu, MenuItem, Divider } from '@mui/material';
import { useThemeStore } from '../../store/zustand/useThemeStore';
import type { ThemePreset } from '../../store/zustand/useThemeStore';
import { useAuthStore } from '../../store/zustand/useAuthStore';

const CampaignNavigation: React.FC = () => {
  const location = useLocation();
  const path = location.pathname;
  const theme = useThemeStore((state) => state.theme);
  const mode = useThemeStore((state) => state.mode);
  const setTheme = useThemeStore((state) => state.setTheme);
  const setMode = useThemeStore((state) => state.setMode);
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

  if (path.startsWith('/trainer')) {
    return null;
  }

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
    { id: 'nord', name: 'Polar Night', colorClass: 'bg-[rgb(136,192,208)]' },
    { id: 'volcano', name: 'Cinnabar Volcano', colorClass: 'bg-orange-500' },
    { id: 'forest', name: 'Viridian Forest', colorClass: 'bg-[var(--color-success)]' },
    { id: 'lavender', name: 'Lavender Ghost', colorClass: 'bg-purple-500' },
    { id: 'pokedex', name: 'Retro Pokédex', colorClass: 'bg-[var(--color-danger)]' },
  ];

  return (
    <div className="sticky top-0 z-50 backdrop-blur-md bg-[var(--bg-panel)]/80 border-b border-[var(--border-subtle)] shadow-lg transition-colors duration-300">
      <div className="max-w-7xl mx-auto px-4">
        <div className="flex justify-between items-center h-16">
          {/* Logo / Home */}
          <div className="flex-shrink-0 flex items-center">
            <Link to="/" className="flex items-center text-[var(--text-core)] hover:text-[var(--color-primary)] transition-colors">
              <Home size={20} className="mr-2" />
              <Typography component="span" className="font-bold text-lg hidden sm:block">PokeVTT</Typography>
            </Link>
          </div>

          {/* DM Navigation Tabs (Hidden on Home Page) */}
          {!isHome && (
            isDM ? (
              <div className="flex space-x-1 sm:space-x-4">
                <Link
                  to={`/dm/manager?campaignId=${currentCampaignId}`}
                  className={`flex items-center px-3 py-2.5 min-h-[44px] rounded-md text-sm font-medium transition-colors relative ${path.startsWith('/dm/manager')
                    ? 'bg-[var(--bg-raised)] text-[var(--color-primary)] shadow-inner border border-[var(--color-primary)]/20'
                    : 'text-[var(--text-subtle)] hover:bg-[var(--bg-raised)] hover:text-[var(--text-core)] border border-transparent'
                    }`}
                >
                  <Users size={16} className="mr-2" />
                  Trainers & Party
                  {path.startsWith('/dm/manager') && (
                    <Typography component="span" className="absolute bottom-0 left-1/4 right-1/4 h-[2px] bg-[var(--color-secondary)] rounded-full shadow-[var(--shadow-card)]" />
                  )}
                </Link>

                <Link
                  to={`/dm/homebrew?campaignId=${currentCampaignId}`}
                  className={`flex items-center px-3 py-2.5 min-h-[44px] rounded-md text-sm font-medium transition-colors relative ${path.startsWith('/dm/homebrew')
                    ? 'bg-[var(--bg-raised)] text-[var(--color-primary)] shadow-inner border border-[var(--color-primary)]/20'
                    : 'text-[var(--text-subtle)] hover:bg-[var(--bg-raised)] hover:text-[var(--text-core)] border border-transparent'
                    }`}
                >
                  <Beaker size={16} className="mr-2" />
                  Homebrew Engine
                  {path.startsWith('/dm/homebrew') && (
                    <Typography component="span" className="absolute bottom-0 left-1/4 right-1/4 h-[2px] bg-[var(--color-secondary)] rounded-full shadow-[var(--shadow-card)]" />
                  )}
                </Link>

                {roomId && (
                  <Link
                    to={`/dm/setup/${roomId}`}
                    className={`flex items-center px-3 py-2.5 min-h-[44px] rounded-md text-sm font-medium transition-colors relative ${path.includes('/setup/')
                      ? 'bg-[var(--bg-raised)] text-[var(--color-primary)] shadow-inner border border-[var(--color-primary)]/20'
                      : 'text-[var(--text-subtle)] hover:bg-[var(--bg-raised)] hover:text-[var(--text-core)] border border-transparent'
                      }`}
                  >
                    <Swords size={16} className="mr-2" />
                    Battle Setup
                    {path.includes('/setup/') && (
                      <Typography component="span" className="absolute bottom-0 left-1/4 right-1/4 h-[2px] bg-[var(--color-secondary)] rounded-full shadow-[var(--shadow-card)]" />
                    )}
                  </Link>
                )}

                {roomId && (
                  <Link
                    to={`/dm/battle/${roomId}`}
                    className={`flex items-center px-3 py-2.5 min-h-[44px] rounded-md text-sm font-medium transition-colors relative ${path.includes('/battle/')
                      ? 'bg-[var(--bg-raised)] text-[var(--color-primary)] shadow-inner border border-[var(--color-primary)]/30'
                      : 'text-[var(--text-subtle)] hover:bg-[var(--bg-raised)] hover:text-[var(--text-core)] border border-transparent'
                      }`}
                  >
                    <Swords size={16} className="mr-2" />
                    Active Battle
                    {path.includes('/battle/') && (
                      <Typography component="span" className="absolute bottom-0 left-1/4 right-1/4 h-[2px] bg-[var(--color-secondary)] rounded-full shadow-[var(--shadow-card)]" />
                    )}
                  </Link>
                )}

                {currentCampaignId && (
                  <Link
                    to={`/compendium?campaignId=${currentCampaignId}`}
                    className={`flex items-center px-3 py-2.5 min-h-[44px] rounded-md text-sm font-medium transition-colors relative ${path.startsWith('/compendium')
                      ? 'bg-[var(--bg-raised)] text-[var(--color-primary)] shadow-inner border border-[var(--color-primary)]/20'
                      : 'text-[var(--text-subtle)] hover:bg-[var(--bg-raised)] hover:text-[var(--text-core)] border border-transparent'
                      }`}
                  >
                    <BookOpen size={16} className="mr-2" />
                    Compendium
                    {path.startsWith('/compendium') && (
                      <Typography component="span" className="absolute bottom-0 left-1/4 right-1/4 h-[2px] bg-[var(--color-secondary)] rounded-full shadow-[var(--shadow-card)]" />
                    )}
                  </Link>
                )}
              </div>
            ) : (
              /* Trainer Navigation Tabs */
              <div className="flex space-x-2 sm:space-x-4">
                <Link
                  to="/trainer/manager"
                  className={`flex items-center px-3 py-2.5 min-h-[44px] rounded-md text-sm font-medium transition-colors relative ${path === '/trainer/manager'
                    ? 'bg-[var(--bg-raised)] text-[var(--color-primary)] shadow-inner border border-[var(--color-primary)]/20'
                    : 'text-[var(--text-subtle)] hover:bg-[var(--bg-raised)] hover:text-[var(--text-core)] border border-transparent'
                    }`}
                >
                  <Users size={16} className="mr-2" />
                  My Character
                  {path === '/trainer/manager' && (
                    <Typography component="span" className="absolute bottom-0 left-1/4 right-1/4 h-[2px] bg-[var(--color-secondary)] rounded-full shadow-[var(--shadow-card)]" />
                  )}
                </Link>

                {roomId && (
                  <>
                    <Link
                      to={`/trainer/${roomId}`}
                      className={`flex items-center px-3 py-2.5 min-h-[44px] rounded-md text-sm font-medium transition-colors relative ${path === `/trainer/${roomId}`
                        ? 'bg-[var(--bg-raised)] text-[var(--color-primary)] shadow-inner border border-[var(--color-primary)]/20'
                        : 'text-[var(--text-subtle)] hover:bg-[var(--bg-raised)] hover:text-[var(--text-core)] border border-transparent'
                        }`}
                    >
                      <Swords size={16} className="mr-2" />
                      Battle Screen
                      {path === `/trainer/${roomId}` && (
                        <Typography component="span" className="absolute bottom-0 left-1/4 right-1/4 h-[2px] bg-[var(--color-secondary)] rounded-full shadow-[var(--shadow-card)]" />
                      )}
                    </Link>

                    <Link
                      to={`/compendium?campaignId=${roomId}`}
                      className={`flex items-center px-3 py-2.5 min-h-[44px] rounded-md text-sm font-medium transition-colors relative ${path.startsWith('/compendium')
                        ? 'bg-[var(--bg-raised)] text-[var(--color-primary)] shadow-inner border border-[var(--color-primary)]/20'
                        : 'text-[var(--text-subtle)] hover:bg-[var(--bg-raised)] hover:text-[var(--text-core)] border border-transparent'
                        }`}
                    >
                      <BookOpen size={16} className="mr-2" />
                      Compendium
                      {path.startsWith('/compendium') && (
                        <Typography component="span" className="absolute bottom-0 left-1/4 right-1/4 h-[2px] bg-[var(--color-secondary)] rounded-full shadow-[var(--shadow-card)]" />
                      )}
                    </Link>
                  </>
                )}
              </div>
            )
          )}

          {/* Right Section: Theme Selector Controls */}
          <div className="flex items-center gap-2 sm:gap-4">

            {/* Unified Appearance Menu Button */}
            <div className="flex items-center">
              <Tooltip title="Appearance Settings" arrow>
                <IconButton
                  onClick={handleOpenMenu}
                  size="small"
                  className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--color-primary)] transition-all w-10 h-10 flex items-center justify-center rounded-xl"
                  aria-label="appearance-settings"
                >
                  <Palette size={18} className="text-[var(--color-primary)]" />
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
                      boxShadow: 'var(--shadow-card)',
                      minWidth: '220px',
                      marginTop: '8px',
                    }
                  }
                }}
              >
                {/* Section 1: Mode Toggle */}
                <div className="px-4 py-3 outline-none">
                  <div className="text-[10px] font-bold text-[var(--text-subtle)] mb-2 uppercase tracking-wider"><Typography>Background Mode</Typography></div>
                  <div className="flex bg-[var(--bg-surface)] rounded-lg p-1 border border-[var(--border-subtle)] w-full">
                    <Tooltip title="Light" arrow placement="top">
                      <button
                        onClick={() => setMode('light')}
                        className={`flex-1 flex justify-center py-1.5 rounded-md transition-all ${mode === 'light' ? 'bg-[var(--bg-raised)] text-[var(--color-primary)] shadow-sm' : 'text-[var(--text-subtle)] hover:text-[var(--text-core)]'}`}
                      >
                        <Sun size={16} />
                      </button>
                    </Tooltip>
                    <Tooltip title="Dim" arrow placement="top">
                      <button
                        onClick={() => setMode('dim')}
                        className={`flex-1 flex justify-center py-1.5 rounded-md transition-all ${mode === 'dim' ? 'bg-[var(--bg-raised)] text-[var(--color-primary)] shadow-sm' : 'text-[var(--text-subtle)] hover:text-[var(--text-core)]'}`}
                      >
                        <Moon size={16} />
                      </button>
                    </Tooltip>
                    <Tooltip title="Deep" arrow placement="top">
                      <button
                        onClick={() => setMode('deep')}
                        className={`flex-1 flex justify-center py-1.5 rounded-md transition-all ${mode === 'deep' ? 'bg-[var(--bg-raised)] text-[var(--color-primary)] shadow-sm' : 'text-[var(--text-subtle)] hover:text-[var(--text-core)]'}`}
                      >
                        <MoonStar size={16} />
                      </button>
                    </Tooltip>
                  </div>
                </div>

                <Divider sx={{ borderColor: 'var(--border-subtle)', marginY: '4px' }} />

                {/* Section 2: Color Presets */}
                <div className="py-2">
                  <div className="px-4 text-[10px] font-bold text-[var(--text-subtle)] mb-1 uppercase tracking-wider"><Typography>Accent Color</Typography></div>
                  {presets.map((preset) => (
                    <MenuItem
                      key={preset.id}
                      onClick={() => setTheme(preset.id)} // Menu stays open to let the user preview!
                      style={{
                        fontFamily: 'var(--font-display)',
                        color: theme === preset.id ? 'var(--color-primary)' : 'var(--text-core)',
                        backgroundColor: theme === preset.id ? 'var(--bg-raised)' : 'transparent',
                        fontWeight: theme === preset.id ? 700 : 500,
                        margin: '0 8px',
                        borderRadius: '8px',
                      }}
                      className="flex items-center gap-3 py-2 px-3 hover:bg-[var(--bg-raised)] transition-colors"
                    >
                      <Typography component="span" className={`w-3.5 h-3.5 rounded-full ${preset.colorClass} border border-black/20 shadow-sm`} />
                      <Typography component="span" className="text-sm">{preset.name}</Typography>
                    </MenuItem>
                  ))}
                </div>
              </Menu>
            </div>

            {/* Reactive Auth Access Button */}
            {user ? (
              <div className="relative flex items-center">
                <button
                  onClick={handleOpenUserMenu}
                  className="flex items-center gap-2 px-3 py-1.5 rounded-full border border-[var(--border-subtle)] hover:bg-[var(--bg-raised)] text-[var(--text-core)] transition-all cursor-pointer font-medium text-sm bg-[var(--bg-surface)] hover:border-[var(--color-primary)]/40"
                  aria-label="User menu"
                >
                  <User size={16} className="text-[var(--color-primary)]" />
                  <Typography component="span" className="max-w-[7.5rem] truncate">
                    @{user.displayName || user.email?.split('@')[0]}
                  </Typography>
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
                    <Typography component="span" >Sign Out</Typography>
                  </MenuItem>
                </Menu>
              </div>
            ) : (
              <Tooltip title="Access Authenticator" arrow>
                <Link to="/login">
                  <IconButton
                    size="small"
                    className="text-[var(--text-subtle)] hover:text-[var(--color-primary)] hover:bg-[var(--bg-raised)] transition-all p-2 rounded-full border border-transparent hover:border-[var(--border-subtle)]"
                    aria-label="log-in"
                  >
                    <LogIn size={20} className="transition-transform hover:scale-105 duration-300 text-[var(--color-primary)]" />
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
