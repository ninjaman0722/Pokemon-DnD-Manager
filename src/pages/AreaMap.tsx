// The player's Areas view (DOCS/encounters/DESIGN.md §6 phase 7): the locations the party has visited and, for each,
// 'Pokémon found here' = only the species the party has seen or caught there. Behind the campaign's player_area_map
// toggle (Campaign Settings, default off). Route: /trainer/:roomId/areas. It reads the player-readable
// campaigns/{id}/area_map docs (firebase/areaMap.ts), never the DM's encounter pools (firestore.rules).
import React, { useMemo } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import type { Campaign } from '../schema';
import { useFirebaseSync } from '../hooks/useFirebaseSync';
import { useFirebaseCollection } from '../hooks/useFirebaseCollection';
import { areaMapPath } from '../firebase/areaMap';
import { areasByRegion, foundHere, spriteUrlOf, type AreaMapDoc } from '../utils/encounters';
import { displayName } from '../utils/slug';
import { PageHeader, SectionHeader } from '../components/molecules/PageHeader';
import { BulbapediaCredit } from '../components/molecules/BulbapediaCredit';
import { Card } from '../components/atoms/Card';
import { Tag } from '../components/atoms/Tag';
import { Typography } from '../components/atoms/Typography';
import { Sprite } from '../components/atoms/PokemonSprite';

const AreaMap: React.FC = () => {
  const { roomId = '' } = useParams<{ roomId: string }>();
  const navigate = useNavigate();
  const { data: campaign, loading } = useFirebaseSync<Campaign>('campaigns', roomId);
  const on = (campaign as unknown as Record<string, unknown> | null)?.player_area_map === true;
  // The rules let a player read only visited docs, so the query must say so
  const { data: docs } = useFirebaseCollection<AreaMapDoc>(on ? areaMapPath(roomId) : `campaigns/${roomId || '___none___'}/___off___`,
    undefined, { field: 'visited', operator: '==', value: true });
  // Turned off mid-session: the listener's last docs must not linger (the rules now deny the read)
  const regions = useMemo(() => (on ? areasByRegion(docs) : []), [docs, on]);

  return (
    <main className="max-w-6xl mx-auto px-4 md:px-6 pt-6 pb-12 flex flex-col gap-4">
      <PageHeader title="Areas" description="Where your party has been, and the Pokémon you've seen or caught there."
        onBack={() => navigate(`/trainer/manager?campaignId=${roomId}`)} backLabel={`Back to ${campaign?.name || 'the campaign'}`} />
      {!loading && !on && (
        <Card variant="dashed" padding="md"><Typography component="p" className="text-body text-[var(--text-subtle)]">Your DM hasn't turned on the area map for this campaign.</Typography></Card>
      )}
      {on && !regions.length && (
        <Card variant="dashed" padding="md"><Typography component="p" className="text-body text-[var(--text-subtle)]">No areas visited yet.</Typography></Card>
      )}
      {regions.map(r => (
        <Card key={r.region} variant="panel" padding="md" className="min-w-0">
          <SectionHeader title={r.region} count={r.locations.length} divider />
          <div className="grid gap-2 md:grid-cols-2">
            {r.locations.map(l => {
              const found = foundHere(l);
              return (
                <Card key={l.id} variant="well" padding="sm" className="flex flex-col gap-2" role="region" aria-label={l.location_name}>
                  <Typography component="h3" className="text-body font-semibold text-[var(--text-core)]">{l.location_name}</Typography>
                  <Typography component="span" className="text-meta text-[var(--text-subtle)]">Pokémon found here</Typography>
                  {found.length ? (
                    <ul className="flex flex-wrap gap-2" aria-label={`Pokémon found in ${l.location_name}`}>
                      {found.map(f => (
                        <li key={f.speciesId} className="flex items-center gap-1 pr-2 rounded-control bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
                          <Sprite slot="icon" url={spriteUrlOf(f.speciesId) || ''} name={displayName(f.speciesId)} />
                          <Typography component="span" className="text-body text-[var(--text-core)]">{displayName(f.speciesId)}</Typography>
                          {f.caught && <Tag title="Your party caught one here">Caught</Tag>}
                        </li>
                      ))}
                    </ul>
                  ) : <Typography component="span" className="text-body text-[var(--text-subtle)]">None found yet.</Typography>}
                </Card>
              );
            })}
          </div>
        </Card>
      ))}
      <BulbapediaCredit className="mt-4" />
    </main>
  );
};

export default AreaMap;
