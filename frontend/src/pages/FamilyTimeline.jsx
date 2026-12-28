import { useMemo, useState } from 'react';
import { Button } from '../components/Button';
import { TimelineItem } from '../components/TimelineItem';

export function FamilyTimeline({ memories }) {
  const [selectedDecade, setSelectedDecade] = useState('All');
  const [order, setOrder] = useState('asc');

  const getDecade = (year) => `${Math.floor(year / 10) * 10}s`;

  const decades = useMemo(() => {
    const list = Array.from(new Set(memories.map((m) => getDecade(m.year)))).sort();
    return ['All', ...list];
  }, [memories]);

  const grouped = useMemo(() => {
    const filtered =
      selectedDecade === 'All'
        ? memories
        : memories.filter((m) => getDecade(m.year) === selectedDecade);

    const sorted = [...filtered].sort((a, b) =>
      order === 'asc' ? a.year - b.year : b.year - a.year
    );

    const map = new Map();
    sorted.forEach((m) => {
      const dec = getDecade(m.year);
      if (!map.has(dec)) map.set(dec, []);
      map.get(dec).push(m);
    });
    return Array.from(map.entries());
  }, [memories, selectedDecade, order]);

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl sm:text-4xl text-espresso font-medium">
            Family Timeline
          </h1>
          <p className="text-sm sm:text-base text-umber mt-1.5 max-w-2xl">
            Walk through family events in chronological order across every decade.
          </p>
        </div>

        {memories.length > 0 && (
          <button
            type="button"
            onClick={() => setOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'))}
            className="px-4 py-2 rounded-xl bg-warm-white border border-sand-strong text-xs font-medium text-espresso hover:bg-parchment self-start sm:self-auto whitespace-nowrap cursor-pointer"
          >
            {order === 'asc' ? 'Oldest → Newest' : 'Newest → Oldest'}
          </button>
        )}
      </div>

      {memories.length === 0 ? (
        <div className="card-heirloom rounded-2xl py-16 px-6 text-center">
          <p className="font-serif text-2xl text-espresso">Your timeline starts here</p>
          <p className="text-sm text-umber mt-2 max-w-md mx-auto">
            Add your first dated memory and it will automatically be organized by decade.
          </p>
          <div className="mt-6 flex justify-center">
            <Button to="/record" variant="primary" size="md">
              Record First Memory
            </Button>
          </div>
        </div>
      ) : (
        <>
          {/* Decade Filter Strip */}
          <div className="flex flex-wrap items-center gap-1.5 pb-4 border-b border-sand-border">
            {decades.map((dec) => (
              <button
                key={dec}
                type="button"
                onClick={() => setSelectedDecade(dec)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-medium tabular-nums transition-colors cursor-pointer whitespace-nowrap ${
                  selectedDecade === dec
                    ? 'bg-sienna text-warm-white'
                    : 'bg-parchment text-umber hover:bg-linen hover:text-espresso'
                }`}
              >
                {dec === 'All' ? 'All Decades' : dec}
              </button>
            ))}
          </div>

          {/* Chronological Timeline */}
          <div className="space-y-12">
            {grouped.map(([decade, items]) => (
              <section key={decade} className="grid lg:grid-cols-12 gap-6 lg:gap-8">
                <div className="lg:col-span-3">
                  <div className="lg:sticky lg:top-24">
                    <p className="font-serif text-3xl sm:text-4xl text-chestnut tabular-nums font-medium">
                      {decade}
                    </p>
                    <p className="text-xs text-taupe mt-1 tabular-nums">
                      {items.length} {items.length === 1 ? 'memory' : 'memories'}
                    </p>
                  </div>
                </div>

                <div className="lg:col-span-9 relative pl-6 sm:pl-8 border-l border-sand-strong/80 space-y-6">
                  {items.map((memory) => (
                    <TimelineItem key={memory.id} memory={memory} />
                  ))}
                </div>
              </section>
            ))}
          </div>

          <div className="card-heirloom rounded-2xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="font-serif text-xl text-espresso font-medium">
                Have an older photo or milestone to add?
              </h2>
              <p className="text-sm text-umber mt-1">
                Record it once and it will appear automatically in its decade.
              </p>
            </div>
            <Button to="/record" variant="secondary" size="md">
              Add a Memory
            </Button>
          </div>
        </>
      )}
    </div>
  );
}

export default FamilyTimeline;
