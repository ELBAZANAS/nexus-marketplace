import { useRef, useState } from 'react';
import { ArrowRight, ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import type { Product } from '../types';

const slides = [
  {
    image: 'collection',
    label: 'The Nexus edit',
    heading: 'Everyday objects.',
    sub: 'Considered design.',
    pins: [
      [2, 62, 55],
      [24, 80, 35],
      [18, 87, 66],
    ],
  },
  {
    image: 'travel',
    label: 'Travel & carry',
    heading: 'Pack light.',
    sub: 'Go further.',
    pins: [
      [8, 63, 53],
      [17, 76, 32],
      [14, 84, 73],
    ],
  },
  {
    image: 'morning',
    label: 'At home',
    heading: 'Slow mornings.',
    sub: 'Better brews.',
    pins: [
      [5, 61, 52],
      [10, 84, 34],
      [18, 75, 71],
    ],
  },
];

export default function Showcase({
  products,
  open,
  browse,
}: {
  products: Product[];
  browse: (name: string, ids: string[]) => void;
  open: (p: Product) => void;
}) {
  const [index, setIndex] = useState(0);
  const touch = useRef(0);
  const slide = slides[index];
  const collection = slide.pins
    .map(([id]) => 'p-' + id)
    .filter((id) => products.some((p) => p.id === id && p.imageUrl === '/catalog/' + id + '.webp'));
  const move = (step: number) => setIndex((i) => (i + step + slides.length) % slides.length);

  return (
    <section
      className="collection"
      aria-label="Featured collections"
      aria-roledescription="carousel"
      onTouchStart={(e) => {
        touch.current = e.touches[0].clientX;
      }}
      onTouchEnd={(e) => {
        const d = e.changedTouches[0].clientX - touch.current;
        if (Math.abs(d) > 65) move(d > 0 ? -1 : 1);
      }}
    >
      <div className="scene" key={slide.image}>
        <img src={'/catalog/' + slide.image + '.webp'} alt="" fetchPriority="high" />
        {slide.pins.map(([id, x, y]) => {
          const p = products.find((p) => p.id === 'p-' + id && p.imageUrl === '/catalog/p-' + id + '.webp');
          return (
            p && (
              <button
                className="pin"
                key={id}
                onClick={() => open(p)}
                style={{ left: x + '%', top: y + '%' }}
                aria-label={'Explore ' + p.title}
              >
                <Plus size={16} />
                <span>
                  {p.title} · ${p.price.toFixed(2)}
                </span>
              </button>
            )
          );
        })}
      </div>
      <div className="scene-copy" key={index} aria-live="polite">
        <div className="eyebrow">
          <span />
          {slide.label}
        </div>
        <h1>
          {slide.heading}
          <br />
          <em>{slide.sub}</em>
        </h1>
        <button
          className="ink-button"
          onClick={() =>
            collection.length
              ? browse(slide.label, collection)
              : document.getElementById('collection')?.scrollIntoView({
                  behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
                })
          }
        >
          Shop collection <ArrowRight size={17} />
        </button>
      </div>
      <div className="scene-controls">
        <button aria-label="Previous collection" onClick={() => move(-1)}>
          <ChevronLeft size={17} />
        </button>
        <span>0{index + 1}</span>
        <div>
          <i style={{ transform: 'translateX(' + index * 100 + '%)' }} />
        </div>
        03
        <button aria-label="Next collection" onClick={() => move(1)}>
          <ChevronRight size={17} />
        </button>
      </div>
    </section>
  );
}
