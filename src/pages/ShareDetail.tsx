import React from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Card } from '../components/atoms/Card';
import { Typography } from '../components/atoms/Typography';
import { Button } from '../components/atoms/Button';
import { ShareButton } from '../components/common/ShareButton';
import { PageHeader } from '../components/molecules/PageHeader';
import { displayName } from '../utils/slug';
import { CheckCircle2, MapPin, Sword, Shield, Activity } from 'lucide-react';

/** A label-role eyebrow with a small icon, then the value (SYSTEM.md §4). */
const Fact: React.FC<{ icon: React.ReactNode; label: string; children: React.ReactNode }> = ({ icon, label, children }) => (
  <Card variant="well" padding="md">
    <div className="flex items-center gap-2 mb-1 text-[var(--text-subtle)]">
      {icon}
      <Typography variant="label">{label}</Typography>
    </div>
    <Typography component="p" className="text-body font-semibold text-[var(--text-core)]">{children}</Typography>
  </Card>
);

const ShareDetail: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  // Determine a nice mock item name or campaign based on id
  const targetName = id ? displayName(id) : 'Secret encounter';

  return (
    <div className="w-full min-h-[85vh] flex items-center justify-center p-4 sm:p-6">
      <Card variant="panel" padding="lg" className="w-full max-w-2xl flex flex-col gap-6">
        {/* The redirect after sign-in worked */}
        <div role="status" className="flex items-start gap-3 p-card-sm rounded-control bg-[var(--bg-surface)] border border-[var(--color-success)]">
          <CheckCircle2 size={18} className="text-[var(--color-success)] shrink-0 mt-0.5" aria-hidden="true" />
          <Typography component="p" className="text-body text-[var(--text-core)]">
            <strong className="font-semibold">Signed back in.</strong> Your session was restored and this link opened where it pointed.
          </Typography>
        </div>

        <PageHeader
          className="!mb-0"
          onBack={() => navigate('/')}
          backLabel="Back to campaigns"
          title={targetName}
          description="Shared campaign file"
          actions={<ShareButton sharePath={`/share/${id}`} variant="button" size="md" />}
        />

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="flex flex-col gap-4">
            <Fact icon={<MapPin size={16} aria-hidden="true" />} label="Encounter venue">Cerulean Cave (Underground Chambers)</Fact>
            <Fact icon={<Activity size={16} aria-hidden="true" />} label="Difficulty rating">CR 18 Legendary Boss Fight</Fact>
          </div>

          <Card variant="well" padding="md" className="flex flex-col justify-between gap-4">
            <div>
              <Typography variant="label" className="block mb-2 text-[var(--text-subtle)]">Combat modifiers</Typography>
              <dl className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-4">
                  <dt><Typography component="span" className="flex items-center gap-1.5 text-body text-[var(--text-subtle)]"><Sword size={16} aria-hidden="true" /> Attacks</Typography></dt>
                  <dd><Typography component="span" className="text-body font-semibold tabular-nums text-[var(--text-core)]">+12 to hit</Typography></dd>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <dt><Typography component="span" className="flex items-center gap-1.5 text-body text-[var(--text-subtle)]"><Shield size={16} aria-hidden="true" /> Defense</Typography></dt>
                  <dd><Typography component="span" className="text-body font-semibold tabular-nums text-[var(--text-core)]">AC 21 (Mage Barrier)</Typography></dd>
                </div>
              </dl>
            </div>

            <Button variant="action" fullWidth>
              Initiate combat grid
            </Button>
          </Card>
        </div>
      </Card>
    </div>
  );
};

export default ShareDetail;
