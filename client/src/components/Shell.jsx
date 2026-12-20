import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useParams } from 'react-router-dom';
import { fmtClock } from '../lib.js';

function StageClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);
  return <span className="num text-xl tracking-wide">{fmtClock(now)}</span>;
}

const linkClass = ({ isActive }) =>
  `grid place-items-center border-b-2 px-3.5 font-medium ${
    isActive ? 'border-paper text-paper' : 'border-transparent text-dim hover:text-paper'
  }`;

// Top bar. `links` are the per-show pages and only appear on /shows/:id routes.
export default function Shell({ links = [] }) {
  const { id } = useParams();
  return (
    <div>
      <header className="flex h-[52px] items-center gap-6 border-b border-rule bg-panel px-4 sm:gap-8 sm:px-7">
        <Link to="/" className="font-display text-[22px] font-extrabold tracking-[0.14em]">
          SHOWOPS
        </Link>
        <nav className="flex h-full gap-1 overflow-x-auto">
          <NavLink to="/shows" end className={linkClass}>
            Shows
          </NavLink>
          {links.map((l) => (
            <NavLink key={l.label} to={l.to(id)} end={l.end} className={linkClass}>
              {l.label}
            </NavLink>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-5">
          <span className="eyebrow hidden sm:block">Stage clock</span>
          <StageClock />
        </div>
      </header>
      <main className="mx-auto max-w-[1480px] p-4 sm:p-7">
        <Outlet />
      </main>
    </div>
  );
}
