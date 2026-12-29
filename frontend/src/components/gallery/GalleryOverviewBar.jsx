import { Clock, FolderHeart, Images, Users } from 'lucide-react';

export function GalleryOverviewBar({
  totalPhotos = 0,
  totalAlbums = 0,
  membersFeatured = 0,
  recentUploadsCount = 0,
  onFilterRecent,
  onOpenAlbums,
}) {
  const cards = [
    {
      label: 'Total Photographs',
      value: totalPhotos,
      subtitle: 'Photos & heirloom documents',
      icon: Images,
      accent: 'bg-lavender-soft text-lavender border-lavender-border',
      onClick: null,
    },
    {
      label: 'Total Albums',
      value: totalAlbums,
      subtitle: 'Curated family collections',
      icon: FolderHeart,
      accent: 'bg-beige text-chestnut border-beige-border',
      onClick: onOpenAlbums,
    },
    {
      label: 'Family Members Featured',
      value: membersFeatured,
      subtitle: 'Tagged across your gallery',
      icon: Users,
      accent: 'bg-lavender-soft text-lavender border-lavender-border',
      onClick: null,
    },
    {
      label: 'Recently Uploaded',
      value: recentUploadsCount,
      subtitle: 'Added in the last 30 days',
      icon: Clock,
      accent: 'bg-beige text-sienna border-beige-border',
      onClick: onFilterRecent,
    },
  ];

  return (
    <section
      aria-label="Gallery Overview"
      className="grid grid-cols-2 gap-3.5 lg:grid-cols-4"
    >
      {cards.map((card) => {
        const Icon = card.icon;
        const Wrapper = card.onClick ? 'button' : 'div';
        return (
          <Wrapper
            key={card.label}
            type={card.onClick ? 'button' : undefined}
            onClick={card.onClick || undefined}
            className={`rounded-2xl border border-beige-border bg-warm-white p-4 text-left shadow-[0_2px_12px_-6px_rgba(43,31,22,0.08)] transition ${
              card.onClick ? 'cursor-pointer hover:border-lavender-border hover:bg-ivory' : ''
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <p className="text-[11px] font-medium text-taupe">{card.label}</p>
              <span
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border ${card.accent}`}
              >
                <Icon className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-2 font-serif text-3xl font-semibold tracking-tight text-plum-ink">
              {card.value}
            </p>
            <p className="mt-0.5 text-[11px] text-taupe">{card.subtitle}</p>
          </Wrapper>
        );
      })}
    </section>
  );
}
