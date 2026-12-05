import type { MediaItem } from '../types/media';
import { HorizontalShelf } from './HorizontalShelf';
import { MediaCard } from './MediaCard';

interface TopTenShelfProps {
  title: string;
  items: MediaItem[];
  onSelect: (item: MediaItem) => void;
}

export function TopTenShelf({ title, items, onSelect }: TopTenShelfProps) {
  if (items.length === 0) return null;

  return (
    <HorizontalShelf title={title}>
      {items.slice(0, 10).map((item, idx) => (
        <div
          key={`top10-${item.id}`}
          className="snap-start shrink-0 flex items-end gap-2 w-[184px] sm:w-[220px]"
        >
          <span
            aria-hidden="true"
            className="font-display text-5xl sm:text-6xl font-bold leading-none tracking-tighter text-white/15 select-none tabular-nums pb-7 shrink-0"
          >
            {idx + 1}
          </span>
          <div className="min-w-0 flex-1">
            <MediaCard item={item} onSelect={onSelect} />
          </div>
        </div>
      ))}
    </HorizontalShelf>
  );
}
