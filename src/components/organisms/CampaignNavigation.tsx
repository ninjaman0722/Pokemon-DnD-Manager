import { Typography } from '../atoms/Typography';
import React, { useState } from 'react';
import { useLocation, Link } from 'react-router-dom';
import { Users, User, Beaker, Swords, Home, Sun, Moon, MoonStar, Palette, LogIn, LogOut, BookOpen, Map as MapIcon } from 'lucide-react';
import { Tooltip, IconButton, Menu, MenuItem, Divider } from '@mui/material';
import { useThemeStore } from '../../store/zustand/useThemeStore';
import type { ThemePreset } from '../../store/zustand/useThemeStore';
import { useAuthStore } from '../../store/zustand/useAuthStore';

const NavTab: React.FC<{ to: string; active: boolean; icon: React.ElementType; label: string }> = ({ to, active, icon: Icon, label }) => (
  <Link
    to={to}
    aria-label={label}
    title={label}
    className={`flex items-center justify-center gap-2 px-3 min-h-11 min-w-11 rounded-control text-body font-medium whitespace-nowrap transition-colors relative border ${active
      ? 'bg-[var(--bg-raised)] text-[var(--text-core)] [&>svg]:text-[var(--color-primary)] border-[var(--border-subtle)]'
      : 'text-[var(--text-subtle)] hover:bg-[var(--bg-raised)] hover:text-[var(--text-core)] border-transparent'}`}
  >
    <Icon size={16} className="shrink-0" />
    <Typography component="span" className="hidden lg:inline">{label}</Typography>
  </Link>
);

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
    { id: 'volcano', name: 'Cinnabar Volcano', colorClass: 'bg-ember-500' },
    { id: 'forest', name: 'Viridian Forest', colorClass: 'bg-[var(--color-success)]' },
    { id: 'lavender', name: 'Lavender Ghost', colorClass: 'bg-arcane-500' },
    { id: 'pokedex', name: 'Retro Pokédex', colorClass: 'bg-[var(--color-danger)]' },
  ];

  return (
    <div className="sticky top-0 z-50 bg-[var(--bg-panel)] border-b border-[var(--border-subtle)]">
      <div className="max-w-7xl mx-auto px-4">
        <div className="flex justify-between items-center h-16">
          {/* Logo / Home */}
          <div className="flex-shrink-0 flex items-center">
            <Link to="/" className="flex items-center min-h-11 min-w-11 text-[var(--text-core)] hover:text-[var(--color-primary)] transition-colors">
              <Home size={20} className="mr-2" />
              <Typography component="span" className="text-card hidden sm:block">PokeVTT</Typography>
            </Link>
          </div>

          {/* Navigation tabs (hidden on the home page). Below lg only the icons show, so the header fits a phone. */}
          {!isHome && (
            <nav className="flex gap-1 lg:gap-4 min-w-0 overflow-x-auto scrollbar-none">
              {isDM ? (
                <>
                  <NavTab to={`/dm/manager?campaignId=${currentCampaignId}`} active={path.startsWith('/dm/manager')} icon={Users} label="Trainers & Party" />
                  <NavTab to={`/dm/homebrew?campaignId=${currentCampaignId}`} active={path.startsWith('/dm/homebrew')} icon={Beaker} label="Homebrew Engine" />
                  {currentCampaignId && <NavTab to={`/dm/encounters?campaignId=${currentCampaignId}`} active={path.startsWith('/dm/encounters')} icon={MapIcon} label="Encounters" />}
                  {roomId && <NavTab to={`/dm/setup/${roomId}`} active={path.includes('/setup/')} icon={Swords} label="Battle Setup" />}
                  {roomId && <NavTab to={`/dm/battle/${roomId}`} active={path.includes('/battle/')} icon={Swords} label="Active Battle" />}
                  {currentCampaignId && <NavTab to={`/compendium?campaignId=${currentCampaignId}`} active={path.startsWith('/compendium')} icon={BookOpen} label="Compendium" />}
                </>
              ) : (
                <>
                  <NavTab to="/trainer/manager" active={path === '/trainer/manager'} icon={Users} label="My Character" />
                  {roomId && <NavTab to={`/trainer/${roomId}`} active={path === `/trainer/${roomId}`} icon={Swords} label="Battle Screen" />}
                  {roomId && <NavTab to={`/compendium?campaignId=${roomId}`} active={path.startsWith('/compendium')} icon={BookOpen} label="Compendium" />}
                  {roomId && <NavTab to={`/trainer/${roomId}/areas`} active={path === `/trainer/${roomId}/areas`} icon={MapIcon} label="Areas" />}
                </>
              )}
            </nav>
          )}

          {/* Right Section: Theme Selector Controls */}
          <div className="flex items-center gap-2 sm:gap-4">

            {/* Unified Appearance Menu Button */}
            <div className="flex items-center">
              <Tooltip title="Appearance Settings" arrow>
                <IconButton
                  onClick={handleOpenMenu}
                  size="small"
                  className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--color-primary)] transition-colors w-11 h-11 flex items-center justify-center rounded-control"
                  aria-label="Appearance settings"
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
                      borderRadius: 'var(--radius-card)',
                      boxShadow: 'var(--shadow-pop)',
                      minWidth: '220px',
                      marginTop: '8px',
                    }
                  }
                }}
              >
                {/* Section 1: Mode Toggle */}
                <div className="px-4 py-3 outline-none">
                  <Typography component="div" className="text-label uppercase text-[var(--text-subtle)] mb-2">Background mode</Typography>
                  <div className="flex bg-[var(--bg-surface)] rounded-control p-1 gap-1 border border-[var(--border-subtle)] w-full">
                    <Tooltip title="Light" arrow placement="top">
                      <button aria-label="Light mode"
                        onClick={() => setMode('light')}
                        className={`flex-1 flex justify-center min-h-9 pointer-coarse:min-h-11 items-center rounded-chip transition-colors ${mode === 'light' ? 'bg-[var(--bg-raised)] text-[var(--color-primary)] border border-[var(--border-subtle)]' : 'text-[var(--text-subtle)] hover:text-[var(--text-core)]'}`}
                      >
                        <Sun size={16} />
                      </button>
                    </Tooltip>
                    <Tooltip title="Dim" arrow placement="top">
                      <button aria-label="Dim mode"
                        onClick={() => setMode('dim')}
                        className={`flex-1 flex justify-center min-h-9 pointer-coarse:min-h-11 items-center rounded-chip transition-colors ${mode === 'dim' ? 'bg-[var(--bg-raised)] text-[var(--color-primary)] border border-[var(--border-subtle)]' : 'text-[var(--text-subtle)] hover:text-[var(--text-core)]'}`}
                      >
                        <Moon size={16} />
                      </button>
                    </Tooltip>
                    <Tooltip title="Deep" arrow placement="top">
                      <button aria-label="Deep dark mode"
                        onClick={() => setMode('deep')}
                        className={`flex-1 flex justify-center min-h-9 pointer-coarse:min-h-11 items-center rounded-chip transition-colors ${mode === 'deep' ? 'bg-[var(--bg-raised)] text-[var(--color-primary)] border border-[var(--border-subtle)]' : 'text-[var(--text-subtle)] hover:text-[var(--text-core)]'}`}
                      >
                        <MoonStar size={16} />
                      </button>
                    </Tooltip>
                  </div>
                </div>

                <Divider sx={{ borderColor: 'var(--border-subtle)', marginY: '4px' }} />

                {/* Section 2: Color Presets */}
                <div className="py-2">
                  <Typography component="div" className="px-4 text-label uppercase text-[var(--text-subtle)] mb-1">Accent colour</Typography>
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
                        borderRadius: 'var(--radius-control)',
                      }}
                      className="flex items-center gap-3 py-2 px-3 hover:bg-[var(--bg-raised)] transition-colors"
                    >
                      <Typography component="span" className={`w-3.5 h-3.5 rounded-full ${preset.colorClass} border border-[var(--border-subtle)]`} />
                      <Typography component="span" className="text-body">{preset.name}</Typography>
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
                  className="flex items-center justify-center gap-2 px-3 min-h-11 min-w-11 rounded-control border border-[var(--border-subtle)] hover:bg-[var(--bg-raised)] text-[var(--text-core)] transition-colors cursor-pointer font-medium text-body bg-[var(--bg-surface)]"
                  aria-label="User menu"
                >
                  <User size={16} className="text-[var(--color-primary)]" />
                  <Typography component="span" className="max-w-[7.5rem] truncate hidden sm:inline">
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
                        boxShadow: 'var(--elevation-pop)',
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
                <Link
                  to="/login"
                  aria-label="Log in"
                  className="w-11 h-11 flex items-center justify-center text-[var(--text-subtle)] hover:text-[var(--color-primary)] hover:bg-[var(--bg-raised)] transition-colors rounded-control border border-transparent hover:border-[var(--border-subtle)]"
                >
                  <LogIn size={20} className="text-[var(--color-primary)]" />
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
