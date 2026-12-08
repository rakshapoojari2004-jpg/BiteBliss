import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Sparkles } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import { fetchPublicCollections } from '../../services/storefrontService';
import { LoadingState } from '../../components/common/UI';

const SMART_COLLECTIONS = [
  {
    slug: 'signature-collection',
    name: 'Signature Collection',
    description: 'Featured patisserie creations curated by Bite & Bliss.',
  },
  {
    slug: 'bestsellers',
    name: 'Bestsellers',
    description: 'Customer favourites across cakes, brownies, cupcakes, and desserts.',
  },
  {
    slug: 'eggless-selection',
    name: 'Eggless Selection',
    description: 'Delightful creations offering eggless preparation options.',
  },
  {
    slug: 'celebration-custom-cakes',
    name: 'Celebration & Custom Cakes',
    description: 'Personalized cakes for birthdays, anniversaries, and special gatherings.',
  },
  {
    slug: 'seasonal-offers',
    name: 'Seasonal & Special Offers',
    description: 'Limited-time discounted desserts and festive specials.',
  },
];

export function CollectionsPage() {
  const { settings } = useStore();
  const [dbCollections, setDbCollections] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    document.title = `Collections — ${settings?.store_name || 'Bite & Bliss'}`;
    fetchPublicCollections()
      .then(setDbCollections)
      .catch(() => setDbCollections([]))
      .finally(() => setLoading(false));
  }, [settings?.store_name]);

  const items = dbCollections.length > 0 ? dbCollections : SMART_COLLECTIONS;

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-10 sm:py-14 space-y-10">
      <div className="max-w-2xl space-y-3">
        <p className="text-[11px] uppercase tracking-[0.2em] text-gold font-semibold flex items-center gap-2">
          <Sparkles className="w-3.5 h-3.5" aria-hidden="true" /> Single-Brand Atelier
        </p>
        <h1 className="font-serif text-4xl sm:text-5xl font-semibold text-ivory">Bite &amp; Bliss Collections</h1>
        <p className="text-sm sm:text-base text-cream leading-relaxed">
          Explore curated selections from our single-brand patisserie — tailored for celebrations, gifting, and everyday indulgence.
        </p>
      </div>

      {loading ? (
        <LoadingState message="Loading collections..." />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {items.map((col) => (
            <Link
              key={col.slug}
              to={`/collections/${col.slug}`}
              className="group rounded-2xl bg-charcoal border border-gold-border/80 hover:border-gold p-7 flex flex-col justify-between gap-6 transition-colors shadow-panel"
            >
              <div className="space-y-3">
                {col.image_url && (
                  <img
                    src={col.image_url}
                    alt={col.name}
                    loading="lazy"
                    className="w-full h-44 object-cover rounded-xl border border-gold-border/60 mb-3"
                  />
                )}
                <h2 className="font-serif text-3xl text-ivory group-hover:text-gold-light transition-colors">
                  {col.name}
                </h2>
                {col.description && <p className="text-sm text-cream leading-relaxed">{col.description}</p>}
              </div>
              <span className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-gold-light">
                Explore Collection <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
              </span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
