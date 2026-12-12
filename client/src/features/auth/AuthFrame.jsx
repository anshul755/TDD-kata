import PropTypes from 'prop-types';
import { useState } from 'react';

const moods = {
  Live: { kicker: 'FRIDAY, AFTER HOURS', title: 'The city\nafter dark', detail: 'Live music, lights down low, one more song.', art: 'from-fuchsia-500 via-rose-500 to-orange-300' },
  Comedy: { kicker: 'TONIGHT, 8:30 PM', title: 'A night\nof big laughs', detail: 'Your front-row seat to the next big thing.', art: 'from-violet-600 via-indigo-500 to-sky-300' },
  Cinema: { kicker: 'NOW SHOWING', title: 'Make it\na movie night', detail: 'The good seats are waiting. Bring your people.', art: 'from-amber-400 via-orange-500 to-red-600' },
};

export function AuthFrame({ children, eyebrow, title, subtitle }) {
  const [mood, setMood] = useState('Live');
  const feature = moods[mood];

  return (
    <div className="mx-auto grid min-h-[calc(100vh-5rem)] max-w-6xl gap-8 py-6 lg:grid-cols-[1.05fr_.95fr] lg:items-center lg:gap-14 lg:py-12">
      <section aria-label="Discover your next night out" className="relative isolate flex min-h-[410px] flex-col justify-between overflow-hidden rounded-[2rem] bg-slate-950 p-7 text-white sm:min-h-[480px] sm:p-10">
        <div className={`absolute inset-0 -z-20 bg-gradient-to-br ${feature.art} opacity-80 transition-colors duration-500`} />
        <div className="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_70%_20%,rgba(255,255,255,.25),transparent_45%),linear-gradient(180deg,rgba(10,10,20,.08),rgba(10,10,20,.86))]" />
        <div>
          <p className="text-xs font-bold uppercase tracking-[.25em] text-white/75">Make tonight count</p>
          <p className="mt-7 text-xs font-semibold tracking-[.2em] text-white/80">{feature.kicker}</p>
          <h2 className="mt-3 whitespace-pre-line text-5xl font-black leading-[.98] tracking-tight sm:text-6xl">{feature.title}</h2>
          <p className="mt-4 max-w-xs text-sm text-white/80">{feature.detail}</p>
        </div>
        <div>
          <div aria-label="Explore categories" className="flex flex-wrap gap-2" role="group">
            {Object.keys(moods).map((item) => (
              <button aria-pressed={mood === item} className={`rounded-full border px-4 py-2 text-sm font-semibold transition ${mood === item ? 'border-white bg-white text-slate-950' : 'border-white/40 bg-white/10 text-white hover:bg-white/20'}`} key={item} onClick={() => setMood(item)} type="button">
                {item}
              </button>
            ))}
          </div>
          <p className="mt-5 text-xs text-white/65">Good plans are closer than you think.</p>
        </div>
      </section>
      <section className="mx-auto w-full max-w-md px-1 py-3 sm:px-0">
        <p className="text-xs font-bold uppercase tracking-[.22em] text-fuchsia-700">{eyebrow}</p>
        <h1 className="mt-3 text-3xl font-black tracking-tight text-slate-950 sm:text-4xl">{title}</h1>
        <p className="mt-2 text-sm leading-6 text-slate-600">{subtitle}</p>
        <div className="mt-7">{children}</div>
      </section>
    </div>
  );
}

AuthFrame.propTypes = {
  children: PropTypes.node.isRequired,
  eyebrow: PropTypes.string.isRequired,
  title: PropTypes.string.isRequired,
  subtitle: PropTypes.string.isRequired,
};
