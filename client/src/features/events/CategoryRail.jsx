import PropTypes from 'prop-types';
import { useEffect, useId, useRef, useState } from 'react';

const categories = [
  { label: 'All plans', value: '', icon: '✦' },
  { label: 'Concerts', value: 'Music', icon: '♫' },
  { label: 'Comedy', value: 'Comedy', icon: '☺' },
  { label: 'Movies', value: 'Cinema', icon: '▣' },
  { label: 'Theatre', value: 'Theatre', icon: '✺' },
  { label: 'Nightlife', value: 'Nightlife', icon: '✧' },
  { label: 'Sports', value: 'Sports', icon: '◉' },
  { label: 'Festivals', value: 'Festivals', icon: '✺' },
  { label: 'Food & drink', value: 'Food & Drink', icon: '☕' },
  { label: 'Workshops', value: 'Workshops', icon: '✦' },
  { label: 'Exhibitions', value: 'Exhibitions', icon: '▧' },
  { label: 'Social', value: 'Social', icon: '♡' },
  { label: 'Experiences', value: 'Experiences', icon: '⌖' },
];

function keepVisible(rail, chip) {
  const bounds = rail.getBoundingClientRect();
  const item = chip.getBoundingClientRect();
  if (item.left < bounds.left + 4) rail.scrollLeft += item.left - bounds.left - 4;
  else if (item.right > bounds.right - 4) rail.scrollLeft += item.right - bounds.right + 4;
}

export function CategoryRail({ selected, onSelect }) {
  const railRef = useRef(null);
  const railId = useId();
  const [arrows, setArrows] = useState({ left: false, right: false });

  useEffect(() => {
    const rail = railRef.current;
    function updateArrows() {
      const left = rail.scrollLeft > 1;
      const right = rail.scrollWidth - rail.clientWidth - rail.scrollLeft > 1;
      setArrows((current) =>
        current.left === left && current.right === right ? current : { left, right },
      );
    }

    updateArrows();
    rail.addEventListener('scroll', updateArrows, { passive: true });
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(updateArrows) : null;
    observer?.observe(rail);
    for (const chip of rail.children) observer?.observe(chip);
    return () => {
      rail.removeEventListener('scroll', updateArrows);
      observer?.disconnect();
    };
  }, []);

  useEffect(() => {
    const rail = railRef.current;
    const chip = rail.querySelector('[aria-pressed="true"]');
    if (chip) keepVisible(rail, chip);
  }, [selected]);

  function scroll(direction) {
    const rail = railRef.current;
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    rail.scrollBy({
      left: direction * rail.clientWidth * 0.75,
      behavior: reduceMotion ? 'auto' : 'smooth',
    });
  }

  function handleChipKeys(event) {
    const chip = event.target.closest('button');
    if (!chip) return;
    const rail = railRef.current;
    const target = {
      ArrowLeft: chip.previousElementSibling,
      ArrowRight: chip.nextElementSibling,
      Home: rail.firstElementChild,
      End: rail.lastElementChild,
    }[event.key];
    if (!target) return;
    event.preventDefault();
    target.focus({ preventScroll: true });
    keepVisible(rail, target);
  }

  const hasOverflow = arrows.left || arrows.right;
  return (
    <nav aria-label="Event categories" className="category-navigation">
      <button
        aria-label="Scroll categories left"
        aria-controls={railId}
        className="category-scroll"
        disabled={!arrows.left}
        hidden={!hasOverflow}
        onClick={() => scroll(-1)}
        type="button"
      >
        <span aria-hidden="true">‹</span>
      </button>
      <div className="category-rail" id={railId} onKeyDown={handleChipKeys} ref={railRef}>
        {categories.map(({ label, value, icon }) => (
          <button
            aria-pressed={selected === value}
            className="category-chip"
            key={value}
            onClick={() => onSelect(value)}
            type="button"
          >
            <span aria-hidden="true">{icon}</span>
            {label}
          </button>
        ))}
      </div>
      <button
        aria-label="Scroll categories right"
        aria-controls={railId}
        className="category-scroll"
        disabled={!arrows.right}
        hidden={!hasOverflow}
        onClick={() => scroll(1)}
        type="button"
      >
        <span aria-hidden="true">›</span>
      </button>
    </nav>
  );
}

CategoryRail.propTypes = {
  selected: PropTypes.string.isRequired,
  onSelect: PropTypes.func.isRequired,
};
