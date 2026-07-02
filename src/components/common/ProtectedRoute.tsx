import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { Skeleton, Box } from '@mui/material';
import { useAuthStore } from '../../store/zustand/useAuthStore';

interface ProtectedRouteProps {
  children: React.ReactNode;
}

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({ children }) => {
  const user = useAuthStore((state) => state.user);
  const isLoading = useAuthStore((state) => state.isLoading);
  const setRedirectPath = useAuthStore((state) => state.setRedirectPath);
  const location = useLocation();

  if (isLoading) {
    // Sleek theme-matched skeleton screen to prevent visual layout flashes during auth resolution
    return (
      <Box className="w-full min-h-[60vh] flex flex-col gap-6 p-6 md:p-12 max-w-6xl mx-auto">
        <Skeleton 
          variant="text" 
          width="40%" 
          height={60} 
          sx={{ bgcolor: 'var(--border-subtle)', borderRadius: '8px', opacity: 0.15 }} 
        />
        <Skeleton 
          variant="rounded" 
          width="100%" 
          height={240} 
          sx={{ bgcolor: 'var(--border-subtle)', borderRadius: '16px', opacity: 0.15 }} 
        />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <Skeleton 
            variant="rounded" 
            width="100%" 
            height={150} 
            sx={{ bgcolor: 'var(--border-subtle)', borderRadius: '16px', opacity: 0.15 }} 
          />
          <Skeleton 
            variant="rounded" 
            width="100%" 
            height={150} 
            sx={{ bgcolor: 'var(--border-subtle)', borderRadius: '16px', opacity: 0.15 }} 
          />
          <Skeleton 
            variant="rounded" 
            width="100%" 
            height={150} 
            sx={{ bgcolor: 'var(--border-subtle)', borderRadius: '16px', opacity: 0.15 }} 
          />
        </div>
      </Box>
    );
  }

  if (!user) {
    // Save intercept path (pathname + query search variables) to preserve context
    const fullPath = location.pathname + location.search;
    setRedirectPath(fullPath);
    
    // Redirect unauthenticated users to the Login view
    return <Navigate to="/login" replace />;
  }

  // User is authenticated, render the protected component view
  return <>{children}</>;
};

export default ProtectedRoute;
