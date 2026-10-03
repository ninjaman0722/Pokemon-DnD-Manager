import React from 'react';
import { useParams, Link } from 'react-router-dom';
import { Card } from '../components/atoms/Card';
import { Typography } from '../components/atoms/Typography';
import { Button } from '../components/atoms/Button';
import { ShareButton } from '../components/common/ShareButton';
import { ArrowLeft, Sparkles, MapPin, Sword, Shield, Activity } from 'lucide-react';

export const ShareDetail: React.FC = () => {
  const { id } = useParams<{ id: string }>();

  // Determine a nice mock item name or campaign based on id
  const targetName = id ? id.replace(/-/g, ' ').toUpperCase() : 'SECRET ENCOUNTER';

  return (
    <div className="w-full min-h-[85vh] flex items-center justify-center p-6 bg-[var(--bg-surface)] relative overflow-hidden select-none">
      {/* Dynamic Gradients */}
      <div className="absolute top-[-10%] left-[-10%] w-[18.75rem] h-[18.75rem] rounded-full bg-[var(--color-primary)]/10 blur-[90px] pointer-events-none" />
      <div className="absolute bottom-[-10%] right-[-10%] w-[18.75rem] h-[18.75rem] rounded-full bg-[var(--color-secondary)]/10 blur-[90px] pointer-events-none" />

      <Card variant="glass" 
        padding="lg" 
        className="w-full max-w-2xl z-10 border-[var(--border-subtle)]/50 transition-all duration-300 shadow-2xl hover:shadow-[var(--shadow-card)]" elevation={1}>
        {/* Magic Redirect Celebration Alert */}
        <div className="mb-6 p-4 rounded-xl bg-[var(--color-hp-high)]/10 border border-[var(--color-hp-high)]/20 flex items-center gap-3">
          <Sparkles className="w-5 h-5 text-[var(--color-hp-high)] flex-shrink-0 animate-bounce" />
          <div className="text-sm font-medium text-[var(--text-core)]">
            <Typography component="span" className="font-extrabold text-[var(--color-hp-high)]">Magic Redirect Successful!</Typography> Your authentication session was restored, deep linking you straight to your target.
          </div>
        </div>

        {/* Back Link */}
        <Link to="/" className="inline-flex items-center gap-2 text-sm font-bold text-[var(--text-core)] opacity-60 hover:opacity-100 hover:text-[var(--color-primary)] transition-all mb-6">
          <ArrowLeft className="w-4 h-4" />
          <Typography component="span" >Back to Headquarters</Typography>
        </Link>

        {/* Campaign Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 border-b border-[var(--border-subtle)]/40 pb-6 mb-6">
          <div>
            <Typography variant="label" color="brand" className="mb-1">
              Protected Campaign File
            </Typography>
            <Typography variant="h2" color="core" className="font-display">
              {targetName}
            </Typography>
          </div>
          <div className="flex items-center gap-3">
            <ShareButton sharePath={`/share/${id}`} variant="button" size="md" />
          </div>
        </div>

        {/* Campaign Specifications Content */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="flex flex-col gap-4">
            <div className="p-4 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)]/65">
              <div className="flex items-center gap-2 mb-2 text-xs font-bold text-[var(--text-core)] opacity-50 uppercase tracking-wider">
                <MapPin className="w-4 h-4 text-[var(--color-primary)]" />
                <Typography component="span" >Encounter Venue</Typography>
              </div>
              <Typography variant="body" color="core" className="font-bold">
                Cerulean Cave (Underground Chambers)
              </Typography>
            </div>

            <div className="p-4 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)]/65">
              <div className="flex items-center gap-2 mb-2 text-xs font-bold text-[var(--text-core)] opacity-50 uppercase tracking-wider">
                <Activity className="w-4 h-4 text-[var(--color-secondary)]" />
                <Typography component="span" >Difficulty Rating</Typography>
              </div>
              <Typography variant="body" color="core" className="font-bold">
                CR 18 Legendary Boss Fight
              </Typography>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)]/65 flex flex-col justify-between">
            <div>
              <div className="text-xs font-bold text-[var(--text-core)] opacity-50 uppercase tracking-wider mb-3"><Typography>Combat modifiers</Typography></div>
              <div className="flex flex-col gap-2.5">
                <div className="flex justify-between text-sm">
                  <Typography component="span" className="opacity-75 flex items-center gap-1.5"><Sword className="w-4 h-4 opacity-50" /> Attacks:</Typography>
                  <Typography component="span" className="font-bold text-[var(--color-hp-low)]">+12 to hit</Typography>
                </div>
                <div className="flex justify-between text-sm">
                  <Typography component="span" className="opacity-75 flex items-center gap-1.5"><Shield className="w-4 h-4 opacity-50" /> Defense:</Typography>
                  <Typography component="span" className="font-bold text-[var(--color-hp-med)]">AC 21 (Mage Barrier)</Typography>
                </div>
              </div>
            </div>
            
            <Button variant="ghost" fullWidth className="mt-4 !bg-[var(--bg-raised)] hover:!border-[var(--color-primary)]/40 border border-transparent">
              Initiate Combat Grid
            </Button>
          </div>
        </div>
      </Card>
    </div>
  );
};

export default ShareDetail;
