import { Link } from 'react-router-dom';
import { ArrowRight, BookOpen, CalendarClock, Mic } from 'lucide-react';
import { Navbar } from '../components/Navbar';
import { Footer } from '../components/Footer';
import { Button } from '../components/Button';
import { MemoryCard } from '../components/MemoryCard';
import { FAMILY_IMAGES } from '../data/familyMembers';

export function LandingPage({ memories = [] }) {
  const featured = memories.slice(0, 3);

  return (
    <div className="min-h-screen bg-cream text-espresso">
      <Navbar variant="landing" />

      {/* Hero Section */}
      <section className="max-w-[1200px] mx-auto px-5 sm:px-8 pt-12 pb-16 sm:pt-16 sm:pb-20 lg:pt-20 lg:pb-24">
        <div className="grid lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          <div className="lg:col-span-5 flex flex-col justify-center">
            <p className="text-sm text-sienna font-medium mb-4">
              Family Memory Companion
            </p>
            <h1 className="font-serif text-[clamp(2.4rem,4.3vw,3.6rem)] leading-[1.09] tracking-[-0.02em] text-espresso font-medium">
              Every voice has a story. Every story deserves to live forever.
            </h1>
            <p className="mt-5 text-base sm:text-lg text-umber leading-relaxed max-w-[44ch]">
              Record grandparents’ stories in Hindi or English, save treasured photographs,
              read calm written transcripts, and walk through your family’s timeline together.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3.5">
              <Button to="/dashboard" variant="primary" size="lg">
                Open Family Space
                <ArrowRight className="w-4 h-4" />
              </Button>
              <Button to="/signup" variant="outline" size="lg">
                Create Free Archive
              </Button>
            </div>

            <div className="mt-10 pt-6 border-t border-sand-border grid grid-cols-3 gap-4">
              <div>
                <p className="font-serif text-2xl text-espresso tabular-nums">Voice</p>
                <p className="text-xs text-taupe mt-0.5">Record & replay</p>
              </div>
              <div>
                <p className="font-serif text-2xl text-espresso tabular-nums">Timeline</p>
                <p className="text-xs text-taupe mt-0.5">Chronological view</p>
              </div>
              <div>
                <p className="font-serif text-2xl text-espresso tabular-nums">HI / EN</p>
                <p className="text-xs text-taupe mt-0.5">Bilingual memories</p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 flex flex-col">
            <div className="relative rounded-3xl overflow-hidden card-heirloom flex-1 min-h-[320px] sm:min-h-[420px]">
              <img
                src={FAMILY_IMAGES.heroVeranda}
                alt="Multi-generational Indian family looking through a photo album on a sunlit veranda"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#241810]/85 via-[#241810]/40 to-transparent p-6 sm:p-8 pt-20">
                <p className="text-xs text-warm-white/80 mb-1">
                  Private Family Archive
                </p>
                <p className="font-serif text-xl sm:text-2xl text-warm-white leading-snug max-w-[34ch]">
                  Keep the voices, stories, and laughter of every generation together in one calm place.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section
        id="how-it-works"
        className="bg-parchment/75 border-y border-sand-border py-16 sm:py-20"
      >
        <div className="max-w-[1200px] mx-auto px-5 sm:px-8">
          <div className="max-w-2xl mb-12">
            <p className="text-sm text-sienna font-medium mb-2">How Yaadon Ka Safar works</p>
            <h2 className="font-serif text-3xl sm:text-4xl text-espresso font-medium leading-tight">
              A gentle place to record, preserve, and revisit.
            </h2>
          </div>

          <div className="grid md:grid-cols-3 gap-8">
            <div>
              <div className="h-11 w-11 rounded-xl bg-apricot text-sienna flex items-center justify-center mb-5">
                <Mic className="w-5 h-5" />
              </div>
              <h3 className="font-serif text-xl text-espresso mb-2">01. Record their voice</h3>
              <p className="text-sm text-umber leading-relaxed">
                Choose Hindi or English, tap the microphone button over afternoon tea, and
                capture stories with a clear audio preview before saving.
              </p>
            </div>

            <div>
              <div className="h-11 w-11 rounded-xl bg-apricot text-sienna flex items-center justify-center mb-5">
                <BookOpen className="w-5 h-5" />
              </div>
              <h3 className="font-serif text-xl text-espresso mb-2">02. Save written stories</h3>
              <p className="text-sm text-umber leading-relaxed">
                Keep transcripts, family photographs, recipes, and notes together in a searchable
                library organized by family member.
              </p>
            </div>

            <div>
              <div className="h-11 w-11 rounded-xl bg-apricot text-sienna flex items-center justify-center mb-5">
                <CalendarClock className="w-5 h-5" />
              </div>
              <h3 className="font-serif text-xl text-espresso mb-2">03. Revisit across decades</h3>
              <p className="text-sm text-umber leading-relaxed">
                Browse childhood journeys, courtyard summers, and milestones in chronological
                order on your family’s living timeline.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Saved Family Stories */}
      <section
        id="featured-memories"
        className="max-w-[1200px] mx-auto px-5 sm:px-8 py-16 sm:py-24"
      >
        <div className="flex flex-wrap items-end justify-between gap-4 mb-10">
          <div>
            <p className="text-sm text-sienna font-medium mb-2">Your Family Archive</p>
            <h2 className="font-serif text-3xl sm:text-4xl text-espresso font-medium">
              Saved Family Stories
            </h2>
          </div>
          <Link
            to="/library"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-chestnut hover:text-sienna transition-colors"
          >
            Browse full library
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        {featured.length > 0 ? (
          <div className="grid md:grid-cols-3 gap-6">
            {featured.map((memory) => (
              <MemoryCard key={memory.id} memory={memory} />
            ))}
          </div>
        ) : (
          <div className="card-heirloom rounded-3xl p-10 sm:p-12 text-center space-y-4">
            <h3 className="font-serif text-2xl text-espresso font-medium">
              Your family story library is ready
            </h3>
            <p className="text-sm text-umber max-w-md mx-auto leading-relaxed">
              Create your family space and record your first story or upload an audio memory to see it appear here.
            </p>
            <div className="pt-2 flex flex-wrap justify-center gap-3">
              <Button to="/create-space" variant="secondary" size="md">
                Create Family Space
              </Button>
              <Button to="/record" variant="primary" size="md">
                Record First Memory
              </Button>
            </div>
          </div>
        )}
      </section>

      {/* Gentle Closing Callout */}
      <section className="max-w-[1200px] mx-auto px-5 sm:px-8 pb-16 sm:pb-24">
        <div className="card-heirloom rounded-3xl p-7 sm:p-10 grid lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-4">
            <img
              src={FAMILY_IMAGES.grandfatherPortrait}
              alt="Warm portrait representing elders sharing stories across generations"
              referrerPolicy="no-referrer"
              className="aspect-square max-w-[260px] w-full mx-auto lg:mx-0 rounded-2xl object-cover border border-sand-border"
            />
          </div>
          <div className="lg:col-span-8 space-y-4">
            <p className="text-xs text-taupe">Preserve Voices & Stories</p>
            <h2 className="font-serif text-2xl sm:text-3xl text-espresso leading-snug">
              Every family has memories worth hearing again in the voices of those who lived them.
            </h2>
            <p className="text-sm text-umber">
              Connect your account to start recording, transcribing, and revisiting your private archive.
            </p>
            <div className="pt-2 flex flex-wrap gap-3">
              <Button to="/record" variant="primary" size="md">
                Record a Story Now
              </Button>
              <Button to="/ask-history" variant="outline" size="md">
                Ask Your Family History
              </Button>
            </div>
          </div>
        </div>
      </section>

      <Footer />
    </div>
  );
}

export default LandingPage;
