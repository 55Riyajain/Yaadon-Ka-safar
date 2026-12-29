import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookHeart,
  BookOpen,
  CalendarClock,
  FolderPlus,
  GitFork,
  Home,
  Images,
  Lock,
  MessageCircleQuestion,
  Mic,
  PhoneCall,
  Settings,
  ShieldCheck,
} from 'lucide-react';
import { Navbar } from '../components/Navbar';
import { Footer } from '../components/Footer';
import { Button } from '../components/Button';
import { MemoryCard } from '../components/MemoryCard';
import { FAMILY_IMAGES } from '../data/familyMembers';
import { useLanguage } from '../i18n/LanguageContext';

const ALL_APP_FEATURES = [
  {
    key: 'dashboard',
    icon: Home,
    titleKey: 'nav.dashboard',
    desc: 'Overview of your family archive, recent memories, uploaded photos, upcoming events, and quick actions.',
    to: '/dashboard',
  },
  {
    key: 'record',
    icon: Mic,
    titleKey: 'nav.recordMemory',
    desc: 'Record live audio, upload clips, or write stories with transcripts, playback, save, and delete controls.',
    to: '/record',
  },
  {
    key: 'library',
    icon: BookOpen,
    titleKey: 'nav.library',
    desc: 'Search, filter, organize, edit, save, and delete all your spoken and written family memories.',
    to: '/library',
  },
  {
    key: 'gallery',
    icon: Images,
    titleKey: 'nav.gallery',
    desc: 'Preserve family photographs, albums, letters, and time capsules with stories and save/delete actions.',
    to: '/gallery',
  },
  {
    key: 'memoryBook',
    icon: BookHeart,
    titleKey: 'nav.memoryBook',
    desc: 'Curate selected stories and photographs into calm, printable heirloom keepsake volumes.',
    to: '/memory-book',
  },
  {
    key: 'members',
    icon: GitFork,
    titleKey: 'nav.members',
    desc: 'Map grandparents, parents, siblings, cousins, and children across generations in an interactive tree.',
    to: '/members',
  },
  {
    key: 'timeline',
    icon: CalendarClock,
    titleKey: 'nav.timeline',
    desc: 'Explore key family milestones, anniversaries, and recorded memories in chronological order.',
    to: '/timeline',
  },
  {
    key: 'connect',
    icon: PhoneCall,
    titleKey: 'nav.connect',
    desc: 'Track birthdays, call reminders, reunions, and gentle conversation prompts to stay close.',
    to: '/connect',
  },
  {
    key: 'askHistory',
    icon: MessageCircleQuestion,
    titleKey: 'nav.askHistory',
    desc: 'Ask questions about your family archive and save or manage grounded answers without inventing facts.',
    to: '/ask-history',
  },
  {
    key: 'createSpace',
    icon: FolderPlus,
    titleKey: 'nav.createSpace',
    desc: 'Set up separate private spaces for maternal, paternal, or extended family branches with saved drafts.',
    to: '/create-space',
  },
  {
    key: 'settings',
    icon: Settings,
    titleKey: 'nav.settings',
    desc: 'Manage your profile, family space privacy, cloud sync options, local data, and 11 app languages.',
    to: '/settings',
  },
];

const LIFE_CHAPTERS = [
  {
    key: 'kitchens',
    chapter: 'Kitchens & Recipes',
    title: 'Everyday rituals worth passing down',
    description:
      'Keep photographs of family meals, treasured utensils, and voice notes about how every recipe began.',
    image: FAMILY_IMAGES.grandmotherKitchen,
    alt: 'Family kitchen and recipe memories',
  },
  {
    key: 'courtyards',
    chapter: 'Childhood & Courtyards',
    title: 'Where every generation grew up',
    description:
      'Group early portraits, hometown streets, and school-day keepsakes so future grandchildren know your beginnings.',
    image: FAMILY_IMAGES.vintageCourtyard,
    alt: 'Childhood courtyard heritage photograph',
  },
  {
    key: 'letters',
    chapter: 'Heirloom Letters',
    title: 'Albums, certificates, and notes',
    description:
      'Preserve handwritten letters, milestone albums, and family documents beside their spoken stories.',
    image: FAMILY_IMAGES.weddingAlbum,
    alt: 'Family wedding album and heirloom letters',
  },
  {
    key: 'gatherings',
    chapter: 'Quiet Gatherings',
    title: 'Moments shared across distance',
    description:
      'Even relatives living cities or oceans apart can return to afternoon conversations and festival photographs.',
    image: FAMILY_IMAGES.monsoonChai,
    alt: 'Family gathering over afternoon tea',
  },
];

const TREE_TIERS = [
  {
    label: 'Generation 1',
    roles: ['Dada & Dadi', 'Nana & Nani'],
  },
  {
    label: 'Generation 2',
    roles: ['Parents', 'Uncles & Aunts'],
  },
  {
    label: 'Generation 3',
    roles: ['You', 'Siblings', 'Cousins'],
  },
  {
    label: 'Generation 4',
    roles: ['Children', 'Grandchildren'],
  },
];

export function LandingPage({ memories = [], isAuthenticated = false }) {
  const { t } = useLanguage();
  const featured = isAuthenticated ? memories.slice(0, 3) : [];
  const primaryHref = isAuthenticated ? '/dashboard' : '/signup';

  return (
    <div className="min-h-screen bg-cream text-espresso">
      <Navbar variant="landing" isAuthenticated={isAuthenticated} />

      {/* Hero Section */}
      <section className="max-w-[1200px] mx-auto px-5 sm:px-8 pt-8 pb-12 sm:pt-10 sm:pb-16 lg:pt-14 lg:pb-20">
        <div className="grid md:grid-cols-12 gap-8 lg:gap-12 items-center">
          <div className="md:col-span-6 lg:col-span-5 flex flex-col justify-center">
            <p className="text-sm text-sienna font-medium mb-3 tracking-wide">
              {t('landing.eyebrow')}
            </p>
            <h1 className="font-serif text-[clamp(2rem,3.6vw,3.3rem)] leading-[1.08] tracking-[-0.02em] text-espresso font-medium">
              {t('landing.heroTitle')}
            </h1>
            <p className="mt-4 text-sm sm:text-base lg:text-lg text-umber leading-relaxed max-w-[44ch]">
              {t('landing.heroSub')}
            </p>

            <div className="mt-6 sm:mt-7 flex flex-wrap items-center gap-3">
              {isAuthenticated ? (
                <>
                  <Button to="/dashboard" variant="primary" size="lg">
                    {t('landing.openSpace')}
                    <ArrowRight className="w-4 h-4" />
                  </Button>
                  <Button to="/members" variant="outline" size="lg">
                    {t('nav.members')}
                  </Button>
                </>
              ) : (
                <>
                  <Button to="/signup" variant="primary" size="lg">
                    {t('landing.createFree')}
                    <ArrowRight className="w-4 h-4" />
                  </Button>
                  <Button to="/login" variant="outline" size="lg">
                    {t('landing.signIn')}
                  </Button>
                </>
              )}
            </div>

            {!isAuthenticated && (
              <p className="mt-3.5 inline-flex items-center gap-2 text-xs text-taupe">
                <Lock className="w-3.5 h-3.5 text-sienna shrink-0" />
                {t('landing.lockedNotice')}
              </p>
            )}

            <div className="mt-7 pt-5 border-t border-sand-border grid grid-cols-3 gap-4">
              <div>
                <p className="font-serif text-xl sm:text-2xl text-espresso">Tree</p>
                <p className="text-xs text-taupe mt-0.5">Across generations</p>
              </div>
              <div>
                <p className="font-serif text-xl sm:text-2xl text-espresso">Voices</p>
                <p className="text-xs text-taupe mt-0.5">11 Indian languages</p>
              </div>
              <div>
                <p className="font-serif text-xl sm:text-2xl text-espresso">Books</p>
                <p className="text-xs text-taupe mt-0.5">Printable keepsakes</p>
              </div>
            </div>
          </div>

          <div className="md:col-span-6 lg:col-span-7">
            <div className="relative rounded-xl overflow-hidden card-heirloom aspect-[4/3] sm:aspect-[16/11] bg-parchment">
              <img
                src={FAMILY_IMAGES.heroVeranda}
                alt="Multi-generational family sharing an heirloom photo album on a sunlit veranda"
                className="w-full h-full object-cover object-center"
              />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#231912]/80 via-[#231912]/25 to-transparent p-5 sm:p-7 pt-14">
                <p className="font-serif text-base sm:text-xl lg:text-2xl text-warm-white leading-snug max-w-[34ch]">
                  So a grandchild years from now can know who their grandparents were—and hear the stories that connect you all.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Platform Features Overview */}
      <section
        id="features"
        className="max-w-[1200px] mx-auto px-5 sm:px-8 pb-16 sm:pb-24"
      >
        <div className="flex flex-wrap items-end justify-between gap-4 mb-10">
          <div className="max-w-xl">
            <p className="text-sm text-sienna font-medium mb-2">One Calm Heritage Platform</p>
            <h2 className="font-serif text-3xl sm:text-4xl text-espresso font-medium leading-tight">
              Everything your family needs to remember and stay connected.
            </h2>
          </div>
          <Link
            to={isAuthenticated ? '/memory-book' : '/signup'}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-chestnut hover:text-sienna transition-colors"
          >
            {isAuthenticated ? 'Open Memory Book' : 'Create free space'}
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {ALL_APP_FEATURES.map(({ key, icon: Icon, titleKey, desc, to }) => (
            <Link
              key={key}
              to={isAuthenticated ? to : '/signup'}
              className={`group rounded-xl border border-beige-border bg-warm-white card-heirloom-hover p-5 flex flex-col gap-3 ${
                key === 'settings' ? 'sm:col-span-2 lg:col-span-2 lg:flex-row lg:items-center lg:justify-between' : ''
              }`}
            >
              <div className={key === 'settings' ? 'flex items-start lg:items-center gap-3.5' : 'flex flex-col gap-3'}>
                <div className="h-9 w-9 rounded-lg bg-apricot border border-apricot-deep/60 text-sienna flex items-center justify-center shrink-0">
                  <Icon className="w-4 h-4" strokeWidth={1.85} />
                </div>
                <div className="space-y-1">
                  <h3 className="font-serif text-lg text-espresso font-medium group-hover:text-sienna transition-colors">
                    {t(titleKey)}
                  </h3>
                  <p className="text-sm text-umber leading-relaxed">
                    {desc}
                  </p>
                </div>
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-sienna mt-auto lg:mt-0 shrink-0">
                <span>{isAuthenticated ? t('dashboard.openBtn') : t('landing.createFree')}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* Call Family More & Family Tree Editorial Band */}
      <section
        id="call-family-more"
        className="bg-parchment/80 border-y border-sand-border py-16 sm:py-20"
      >
        <div className="max-w-[1200px] mx-auto px-5 sm:px-8 grid lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          {/* Left: Call Family More Philosophy */}
          <div className="lg:col-span-6 space-y-6">
            <p className="text-sm text-sienna font-medium flex items-center gap-2">
              <PhoneCall className="w-4 h-4" />
              Inspired by “Call Family More”
            </p>
            <h2 className="font-serif text-3xl sm:text-4xl text-espresso font-medium leading-tight">
              Not just photo storage—a gentle reason to pick up the phone.
            </h2>
            <p className="text-sm sm:text-base text-umber leading-relaxed max-w-[52ch]">
              Yaadon Ka Safar brings upcoming birthdays, anniversaries, reunion plans, and thoughtful conversation starters together so younger generations stay close to grandparents and relatives living far away.
            </p>
            <div className="grid sm:grid-cols-2 gap-4 pt-2">
              <div className="rounded-xl bg-warm-white border border-sand-border p-4 space-y-1">
                <p className="text-sm font-medium text-espresso flex items-center gap-1.5">
                  <CalendarClock className="w-4 h-4 text-sienna" />
                  On This Day
                </p>
                <p className="text-xs text-umber leading-relaxed">
                  Rediscover memories and photographs saved on the same date in earlier years.
                </p>
              </div>
              <div className="rounded-xl bg-warm-white border border-sand-border p-4 space-y-1">
                <p className="text-sm font-medium text-espresso flex items-center gap-1.5">
                  <BookHeart className="w-4 h-4 text-sienna" />
                  Memory Book
                </p>
                <p className="text-xs text-umber leading-relaxed">
                  Gather selected stories and photographs into a printable family keepsake volume.
                </p>
              </div>
            </div>
            <div className="pt-1">
              <Button to={isAuthenticated ? '/connect' : '/signup'} variant="secondary" size="md">
                {isAuthenticated ? 'Open Call Family More' : 'Start Connecting Family'}
                <ArrowRight className="w-4 h-4" />
              </Button>
            </div>
          </div>

          {/* Right: Clean Architectural Generation Map Illustration */}
          <div className="lg:col-span-6">
            <div className="card-heirloom rounded-xl p-6 sm:p-8 bg-warm-white space-y-4">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-sand-border/80">
                <p className="font-serif text-lg text-espresso font-medium">
                  Generational Family Tree
                </p>
                <span className="text-xs text-taupe">Connect every branch</span>
              </div>

              <div className="space-y-0">
                {TREE_TIERS.map((tier, idx) => (
                  <div key={tier.label} className="flex flex-col items-center">
                    {idx > 0 && (
                      <div className="w-px h-5 bg-sand-strong" aria-hidden="true" />
                    )}
                    <div className="w-full rounded-lg bg-cream border border-sand-border px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <span className="text-xs font-medium text-sienna shrink-0">
                        {tier.label}
                      </span>
                      <div className="flex flex-wrap gap-2">
                        {tier.roles.map((role) => (
                          <span
                            key={role}
                            className="text-xs px-3 py-1 rounded-lg bg-parchment text-espresso border border-sand-border/80"
                          >
                            {role}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Life Chapters Visual Strip */}
      <section
        id="life-chapters"
        className="max-w-[1200px] mx-auto px-5 sm:px-8 py-16 sm:py-24"
      >
        <div className="flex flex-wrap items-end justify-between gap-4 mb-10">
          <div className="max-w-xl">
            <p className="text-sm text-sienna font-medium mb-2">Life Chapters</p>
            <h2 className="font-serif text-3xl sm:text-4xl text-espresso font-medium leading-tight">
              A home for every chapter your family wants to remember.
            </h2>
          </div>
          <Link
            to={isAuthenticated ? '/gallery' : '/signup'}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-chestnut hover:text-sienna transition-colors"
          >
            {isAuthenticated ? 'Open photo gallery' : 'Start your archive'}
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {LIFE_CHAPTERS.map((item) => (
            <article
              key={item.key}
              className="group card-heirloom card-heirloom-hover rounded-xl overflow-hidden flex flex-col bg-warm-white"
            >
              <div className="aspect-[4/3] overflow-hidden bg-parchment">
                <img
                  src={item.image}
                  alt={item.alt}
                  className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                />
              </div>
              <div className="p-5 flex-1 flex flex-col">
                <p className="text-xs font-medium text-sienna mb-1.5">{item.chapter}</p>
                <h3 className="font-serif text-lg text-espresso leading-snug mb-2">
                  {item.title}
                </h3>
                <p className="text-sm text-umber leading-relaxed">{item.description}</p>
              </div>
            </article>
          ))}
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
              Three gentle steps to preserve generations.
            </h2>
          </div>

          <div className="grid md:grid-cols-3 gap-8">
            <div className="space-y-2.5">
              <div className="h-11 w-11 rounded-xl bg-apricot text-sienna flex items-center justify-center mb-4">
                <GitFork className="w-5 h-5" />
              </div>
              <h3 className="font-serif text-xl text-espresso">01. Build your family tree</h3>
              <p className="text-sm text-umber leading-relaxed">
                Add grandparents, parents, siblings, cousins, and children with photos, dates of birth, and relationship links—so birthdays and family connections stay organized.
              </p>
            </div>

            <div className="space-y-2.5">
              <div className="h-11 w-11 rounded-xl bg-apricot text-sienna flex items-center justify-center mb-4">
                <Mic className="w-5 h-5" />
              </div>
              <h3 className="font-serif text-xl text-espresso">02. Record voices & photo stories</h3>
              <p className="text-sm text-umber leading-relaxed">
                Save spoken stories in Hindi, English, or Indian languages with clear transcripts, translations, read-aloud narration, and linked photographs or scanned letters.
              </p>
            </div>

            <div className="space-y-2.5">
              <div className="h-11 w-11 rounded-xl bg-apricot text-sienna flex items-center justify-center mb-4">
                <BookHeart className="w-5 h-5" />
              </div>
              <h3 className="font-serif text-xl text-espresso">03. Ask history & keep calling</h3>
              <p className="text-sm text-umber leading-relaxed">
                Ask grounded questions about your family’s past, revisit On This Day moments, print keepsake Memory Books, and use gentle reminders to call relatives more often.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Signed-in user's own stories preview */}
      {isAuthenticated && featured.length > 0 && (
        <section className="max-w-[1200px] mx-auto px-5 sm:px-8 pt-16 sm:pt-20">
          <div className="flex flex-wrap items-end justify-between gap-4 mb-10">
            <div>
              <p className="text-sm text-sienna font-medium mb-2">Your Private Archive</p>
              <h2 className="font-serif text-3xl sm:text-4xl text-espresso font-medium">
                Recently Saved Memories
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
          <div className="grid md:grid-cols-3 gap-6">
            {featured.map((memory) => (
              <MemoryCard key={memory.id} memory={memory} />
            ))}
          </div>
        </section>
      )}

      {/* Privacy & Future Generations Closing Callout */}
      <section
        id="future-generations"
        className="max-w-[1200px] mx-auto px-5 sm:px-8 py-16 sm:py-24"
      >
        <div className="card-heirloom rounded-xl p-7 sm:p-10 lg:p-12 grid lg:grid-cols-12 gap-8 lg:gap-10 items-center bg-warm-white">
          <div className="lg:col-span-4">
            <div className="aspect-square max-w-[300px] w-full mx-auto lg:mx-0 rounded-xl overflow-hidden border border-sand-border bg-parchment">
              <img
                src={FAMILY_IMAGES.grandfatherPortrait}
                alt="Portrait preserving family heritage for future generations"
                className="w-full h-full object-cover"
              />
            </div>
          </div>

          <div className="lg:col-span-8 space-y-5">
            <div className="inline-flex items-center gap-2 text-xs font-medium text-sienna">
              <ShieldCheck className="w-4 h-4" />
              <span>Private & Honest by Design</span>
            </div>
            <h2 className="font-serif text-2xl sm:text-3xl lg:text-4xl text-espresso leading-snug">
              Built for your family alone—never inventing history.
            </h2>
            <p className="text-sm sm:text-base text-umber leading-relaxed max-w-[58ch]">
              Your family tree, recordings, photographs, and reminders stay private to your authorized space. When you ask about family history, answers draw strictly from saved memories and relationships—clearly telling you when a detail hasn’t been recorded yet.
            </p>
            <div className="pt-2 flex flex-wrap gap-3">
              <Button to={primaryHref} variant="primary" size="lg">
                {isAuthenticated ? 'Open Dashboard' : 'Create Family Account'}
                <ArrowRight className="w-4 h-4" />
              </Button>
              {!isAuthenticated && (
                <Button to="/login" variant="outline" size="lg">
                  Sign In
                </Button>
              )}
            </div>
          </div>
        </div>
      </section>

      <Footer isAuthenticated={isAuthenticated} />
    </div>
  );
}

export default LandingPage;
