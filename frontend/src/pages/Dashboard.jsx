import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  CalendarClock,
  MessageCircleQuestion,
  Mic,
  Users,
} from 'lucide-react';
import { Button } from '../components/Button';
import { MemoryCard } from '../components/MemoryCard';
import { formatDuration } from '../data/memories';

export function Dashboard({ user, activeSpace, memories, members, onToggleFavorite }) {
  const firstName = (user?.name || 'Friend').split(' ')[0];
  const recentMemories = memories.slice(0, 3);
  const featured = memories.find((m) => m.isFavorite && m.imageUrl) || memories[0];
  const totalMinutes = Math.round(
    memories.reduce((sum, m) => sum + (m.durationSec || 0), 0) / 60
  );
  const earliestYear = memories.length
    ? Math.min(...memories.map((m) => m.year))
    : activeSpace.foundedYear;

  return (
    <div className="space-y-8 sm:space-y-10">
      {/* Welcome & Quick Actions */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-sm text-taupe mb-1">{activeSpace.name}</p>
          <h1 className="font-serif text-3xl sm:text-4xl text-espresso font-medium">
            Welcome back, {firstName}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Button to="/ask-history" variant="outline" size="md">
            <MessageCircleQuestion className="w-4 h-4 text-sienna" />
            Ask Family History
          </Button>
          <Button to="/record" variant="secondary" size="md">
            <Mic className="w-4 h-4" />
            Record a Memory
          </Button>
        </div>
      </div>

      {/* 4-Column Summary Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Total Memories', value: memories.length, sub: 'Stories & letters' },
          { label: 'Family Members', value: members.length, sub: 'Across 3 generations' },
          { label: 'Voice Preserved', value: `${totalMinutes} min`, sub: 'Audio recordings' },
          { label: 'Timeline Span', value: `${earliestYear}–2024`, sub: 'Saved history' },
        ].map((item) => (
          <div key={item.label} className="card-heirloom rounded-2xl p-5">
            <p className="text-xs text-taupe mb-1">{item.label}</p>
            <p className="font-serif text-2xl sm:text-3xl text-espresso tabular-nums font-medium">
              {item.value}
            </p>
            <p className="text-xs text-umber/75 mt-1">{item.sub}</p>
          </div>
        ))}
      </div>

      {/* Featured Memory Spotlight */}
      {featured && (
        <section className="card-heirloom rounded-3xl overflow-hidden grid lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-5 min-h-[240px] bg-parchment">
            <Link to={`/memories/${featured.id}`} className="block w-full h-full overflow-hidden group">
              <img
                src={featured.imageUrl}
                alt={featured.title}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
              />
            </Link>
          </div>
          <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between gap-5">
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-taupe mb-2.5">
                <span className="text-sienna font-medium">Featured Story</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{featured.date}</span>
                <span aria-hidden="true">·</span>
                <span>{featured.language}</span>
              </div>
              <Link to={`/memories/${featured.id}`} className="group block">
                <h2 className="font-serif text-2xl sm:text-3xl text-espresso group-hover:text-sienna transition-colors leading-snug">
                  {featured.title}
                </h2>
              </Link>
              <p className="text-sm sm:text-base text-umber mt-3 leading-relaxed">
                {featured.description}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-sand-border/80">
              <span className="text-xs text-taupe tabular-nums">
                Told by {featured.memberName} · {formatDuration(featured.durationSec)}
              </span>
              <Link
                to={`/memories/${featured.id}`}
                className="inline-flex items-center gap-1.5 text-sm font-medium text-chestnut hover:text-sienna transition-colors"
              >
                Read story
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
        </section>
      )}

      {/* Recent Memories */}
      <section className="space-y-5">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="font-serif text-2xl text-espresso font-medium">Recent Memories</h2>
            <p className="text-sm text-taupe mt-0.5">
              Latest voices and stories added to {activeSpace.name}
            </p>
          </div>
          <Link
            to="/library"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-chestnut hover:text-sienna transition-colors whitespace-nowrap"
          >
            View all ({memories.length})
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        <div className="grid md:grid-cols-3 gap-6">
          {recentMemories.map((memory) => (
            <MemoryCard
              key={memory.id}
              memory={memory}
              onToggleFavorite={onToggleFavorite}
            />
          ))}
        </div>
      </section>

      {/* Quick Action Cards */}
      <section className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          {
            to: '/record',
            title: 'Record a Voice',
            desc: 'Save a new Hindi or English story',
            icon: Mic,
          },
          {
            to: '/library',
            title: 'Memory Library',
            desc: 'Search and filter every story',
            icon: BookOpen,
          },
          {
            to: '/timeline',
            title: 'Family Timeline',
            desc: 'Explore memories by decade',
            icon: CalendarClock,
          },
          {
            to: '/members',
            title: 'Family Members',
            desc: 'See relatives and their stories',
            icon: Users,
          },
        ].map(({ to, title, desc, icon: Icon }) => (
          <Link
            key={to}
            to={to}
            className="card-heirloom card-heirloom-hover rounded-2xl p-5 flex items-start gap-3.5"
          >
            <div className="h-10 w-10 rounded-xl bg-apricot text-sienna flex items-center justify-center shrink-0">
              <Icon className="w-4 h-4" />
            </div>
            <div>
              <p className="text-sm font-medium text-espresso">{title}</p>
              <p className="text-xs text-taupe mt-0.5">{desc}</p>
            </div>
          </Link>
        ))}
      </section>
    </div>
  );
}

export default Dashboard;
