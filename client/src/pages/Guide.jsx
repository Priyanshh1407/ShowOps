import { Link } from 'react-router-dom';

// Every screen: what it is for, what to try, and what you should see. Written so a tester can
// walk the whole app from top to bottom without reading any code.
const SCREENS = [
  {
    name: 'Shows',
    where: 'Top bar → Shows (also the start page)',
    purpose: 'Pick which show you are working on. Each card is one show.',
    steps: [
      ['Click Open dashboard on a card.', 'You land on that show’s dashboard.'],
      [
        'Click Go live on a planned show.',
        'Its tag turns to LIVE and the button becomes End show.',
      ],
      [
        'Click End show, then Confirm end on the dashboard (or End show on the card).',
        'The show is marked ended and its button becomes Restart show. Restarting puts it live again exactly where it was: same cue, same incidents.',
      ],
      [
        'Click New show, fill the form, save.',
        'A new planned card appears. An empty show is fine.',
      ],
      [
        'Open New show and submit it empty.',
        'The button stays disabled until name, venue and date are filled.',
      ],
    ],
  },
  {
    name: 'Dashboard',
    where: 'Show → Dashboard',
    purpose:
      'The live control view: where the show is now and what the open incidents will hit next.',
    steps: [
      [
        'Press Space or click Next cue; press ← or Back.',
        'The big cue number moves. Back is disabled at cue 0.',
      ],
      [
        'Look at Impact by cue (grey and empty until an incident is open).',
        'Red bars are cues that are blocked, amber are degraded, grey are untouched. Bar height is the share of that cue’s fixtures lost. The white tick marks the current cue.',
      ],
      [
        'Read Next affected cue.',
        'It counts down to the first cue an incident will damage (NOW when you are on it).',
      ],
      [
        'Press L, or click Log incident….',
        'A window opens to pick equipment and a failure mode, with a live preview of the damage.',
      ],
      ['Click an incident under Open incidents.', 'You go to that incident’s page.'],
    ],
  },
  {
    name: 'Log incident',
    where: 'Dashboard → Log incident… (or from Rig)',
    purpose: 'Say that something has failed. The server works out the blast radius for you.',
    steps: [
      [
        'Type DIM in the filter box and pick any dimmer that is not greyed out (try DIM-3), choose no output. Greyed items already have an open incident.',
        'For DIM-3 the preview shows about 13 items down, 1 cue blocked, 27 degraded, severity SEV2. Other dimmers give different numbers.',
      ],
      ['Pick a different failure mode.', 'The preview recalculates before you commit.'],
      [
        'Press Log incident.',
        'You go to the new incident. The chart on the dashboard now shows the damage.',
      ],
      [
        'Try to log the same item again.',
        'It is greyed out as already failed and cannot be picked, so two incidents can never be opened on the same item.',
      ],
    ],
  },
  {
    name: 'Incident',
    where: 'Click any incident',
    purpose: 'Handle one failure from first alarm to review.',
    steps: [
      [
        'Move it forward: Acknowledge, Mitigating, Mitigated.',
        'The status strip highlights the current step with its time. Illegal jumps are refused.',
      ],
      [
        'Tick the runbook steps.',
        'The counter goes 0/5, 1/5… Ticking a step twice does nothing extra.',
      ],
      [
        'Add a note.',
        'It appears in the timeline. Empty notes and notes over 2000 characters are refused.',
      ],
      [
        'Resolve it.',
        'Needs a mitigation note or a finished runbook; otherwise you get a clear error.',
      ],
      [
        'Open the blast radius panel.',
        'Blocked cues, degraded cues, time to first impact, and the plain-English reasons. These numbers are the frozen record of what the crew saw when it was logged.',
      ],
      [
        'Add a light under the failed item (Rig → Add equipment, Powered by the failed dimmer), then reopen the incident.',
        'A yellow note says the rig changed after the incident was logged, how many items are down right now, and which lights are now also affected. The frozen numbers do not change. The Rig, Stage and Dashboard use the right-now picture.',
      ],
    ],
  },
  {
    name: 'Stage plan',
    where: 'Show → Stage',
    purpose:
      'A top-down picture of the stage, showing where each light, rack and speaker physically is.',
    steps: [
      [
        'Click any symbol.',
        'Its cabling back to power lights up and a side panel opens with a what-if preview.',
      ],
      ['Click a zone in the list.', 'Everything in that zone is highlighted.'],
      [
        'Use the department buttons, Beams and Numbers.',
        'You filter by department and show or hide beam cones and unit numbers.',
      ],
      ['Use − and + (100–400%).', 'The plan zooms and scrolls. On a phone, scroll it sideways.'],
      [
        'Log an incident on a fixture’s power source.',
        'Affected lights turn amber and stop throwing beams. The failed one is red.',
      ],
    ],
  },
  {
    name: 'Rig plot',
    where: 'Show → Rig',
    purpose:
      'The wiring diagram: power, console, DMX, dimmers, fixtures. Also where you change the rig.',
    steps: [
      ['Click an item.', 'Side panel: what feeds it, its backup, a preview for each failure mode.'],
      [
        'Click a power source (a distro, a console, a DMX universe or a dimmer).',
        'Everything it powers, directly or further down the chain, gets a white ring and white lines; everything else dims. Click the background to clear it.',
      ],
      ['Scroll to zoom and drag the background to pan.', 'The diagram moves smoothly.'],
      [
        'Add equipment (also on the Stage page).',
        'Fill code, name, type, department. Pick what feeds it from the Powered by dropdown (a PAR can is powered by a dimmer such as DIM-3; use + another power source for a second feed). Pick a Zone from the dropdown (or New zone…) and its Plan x and y are filled in beside the other items there, so it lands on the stage plan. Change x and y to move it. Save: it is wired in at once and joins the blast radius.',
      ],
      [
        'Leave Zone empty and clear Plan x and y.',
        'The item is in the rig but not on the stage plan. It appears under Not placed on the Stage page: click it, Edit, and give it a position.',
      ],
      [
        'Select an item → Edit.',
        'Change a name, zone, position or what it feeds. The blast radius changes immediately.',
      ],
      [
        'Select an item → Remove → Confirm remove.',
        'It is unplugged from whatever feeds it, then deleted. If a cue, a backup role or an open incident still uses it, you get a message saying which, and nothing changes. Try it on PAR-5, which is in several cues.',
      ],
      [
        'Select a light → Swap in cues….',
        'Same swap window, starting at the cues question because the light is already chosen. Dimmers and distros do not have this button; only lights.',
      ],
      ['Make a loop (A feeds B, B feeds A) when editing.', 'Refused with a cycle error.'],
    ],
  },
  {
    name: 'Cue sheet',
    where: 'Show → Cues',
    purpose: 'The run of show: every cue, its fixtures, and its status under the open incidents.',
    steps: [
      [
        'Use the filter chips (all, blocked, degraded, safe).',
        'The list narrows; the counts on the chips match.',
      ],
      ['Search by label or number.', 'The table filters as you type.'],
      ['Add cue.', 'Pick fixtures; the cue appears in order. A duplicate cue number is refused.'],
      [
        'Swap fixture… (last-minute change of a light across cues).',
        'Three questions in order: which fixture, which cues (all ticked; use None to pick just a few), then swap in what. Choose a fixture already in the rig, or a new one: the power list starts with the old light’s own dimmer, tagged same as, then every other dimmer or distro with how much it already powers. The line at the bottom shows exactly what will change. Only the cues you ticked are touched, and a critical light stays critical.',
      ],
      [
        'Click a row to edit it. Delete is inside the edit window and asks you to confirm.',
        'The status column updates within 5 seconds.',
      ],
      [
        'Click a row, then tick or untick fixtures in the list (tick critical for ones the cue cannot run without), and Save.',
        'The cue’s fixture count and status change at once. A fixture you added on the Rig page is in this list too.',
      ],
    ],
  },
  {
    name: 'Post-show report',
    where: 'Show → Report',
    purpose: 'How the crew did: how fast incidents were acknowledged, mitigated and resolved.',
    steps: [
      [
        'Read MTTA, MTTM and MTTR.',
        'Average time to acknowledge, mitigate and resolve. A dash means no incident has got that far yet.',
      ],
      [
        'Open the report after a full seed.',
        'Each show already has five finished incidents from earlier in the day plus the one open incident, so MTTA, MTTM and MTTR have real values. The All incidents table has a Lasted column; the open one says so far.',
      ],
      ['Check By department and By severity.', 'Counts add up to the total shown in the header.'],
      ['Find Repeat offenders.', 'Equipment that failed more than once.'],
      [
        'Resolve an incident, then reload.',
        'MTTR appears. Open incidents never count towards MTTR.',
      ],
    ],
  },
];

// Plain-English meanings of every word on screen, grouped so a non-technician can read top to bottom.
const GLOSSARY = [
  {
    group: 'The show',
    terms: [
      [
        'Cue',
        'A numbered moment in the show when something changes: the lights shift, the video starts, a song begins. In a real show the stage manager calls them ("cue 12, go"). In ShowOps a cue has a number, a label, a start time, and the list of fixtures it uses.',
      ],
      ['Cue sheet', 'The full list of cues in order. The Cues page.'],
      [
        'Run of show',
        'The plan for the whole evening, minute by minute. The cue sheet is the lighting and video part of it.',
      ],
      ['T+18:00', 'Time since the show started: 18 minutes, 0 seconds in.'],
      [
        'Current cue',
        'The cue the show is on right now. The big number on the Dashboard. Space moves it forward.',
      ],
      [
        'Live, planned, ended',
        'A show is planned until it starts, live while it is running, and ended afterwards. Go live and End show on the Shows page.',
      ],
      [
        'Critical fixture',
        'A light a cue cannot work without, such as the one lighting the singer in a solo. Losing a critical fixture blocks the cue.',
      ],
    ],
  },
  {
    group: 'The kit',
    terms: [
      [
        'Rig',
        'All the lighting, video and sound equipment hung and set up for the show. The Rig page draws it as a wiring diagram.',
      ],
      [
        'Fixture',
        'One light (or the LED wall): the things the audience actually sees. Cues are made of fixtures.',
      ],
      ['Moving head (MH)', 'A light that can swivel, change colour and move during the show.'],
      ['PAR can (PAR)', 'A simple, bright, fixed light that washes an area in colour.'],
      ['LED wash (WSH)', 'A modern LED light that fills the stage with soft colour.'],
      ['Blinder (BLD)', 'A very bright light pointed at the audience, used for big moments.'],
      ['Strobe (STR)', 'A light that flashes rapidly.'],
      [
        'Cyc light (CYC)',
        'A light that washes the cyclorama: the big plain backdrop at the back of the stage.',
      ],
      ['LED wall', 'A large video screen made of LED panels.'],
      [
        'Dimmer pack (DIM)',
        'A box that supplies power to simple lights and controls how bright they are. If it fails, every light plugged into it goes out.',
      ],
      [
        'Power distro (PD)',
        'Power distribution: the big box that shares mains electricity out to the rest of the kit. If it fails, everything it feeds loses power.',
      ],
      [
        'DMX',
        'The cable and signal that carries the lighting desk’s instructions to each light. A DMX universe is one bundle of those instructions.',
      ],
      ['Lighting console (FOH-CON)', 'The desk where the lighting operator runs the show.'],
      [
        'Backup console (FOH-CON-B)',
        'A second desk kept ready, so if the main one freezes the show can switch over.',
      ],
      [
        'LED processor (LEDP)',
        'The unit that turns a video signal into something the LED wall can display.',
      ],
      ['Amp rack (AMP)', 'A rack of amplifiers that power the speakers.'],
      [
        'Backup',
        'A spare item that can take over from another. ShowOps suggests one only if the backup itself still has power.',
      ],
      [
        'Feeds / powered by',
        'How the rig is wired. A dimmer feeds the lights plugged into it; those lights are powered by that dimmer. ShowOps follows these links to work out what a failure takes down.',
      ],
    ],
  },
  {
    group: 'The venue',
    terms: [
      ['Stage plan', 'A top-down drawing of the stage. The Stage page. Not to scale.'],
      [
        'Truss',
        'A metal frame hung above the stage that lights are mounted on. Truss 1, Truss 2 and the front truss are rows of lights.',
      ],
      [
        'Stage left / stage right',
        'Left and right from the performer’s point of view, facing the audience. On the plan the audience is at the bottom, so stage right appears on the left of the drawing.',
      ],
      [
        'Upstage / downstage',
        'Upstage is the back of the stage, away from the audience. Downstage is the front, near the audience.',
      ],
      ['Wings', 'The hidden areas at the sides of the stage where equipment and crew wait.'],
      ['Backstage', 'The area behind and around the stage that the audience never sees.'],
      [
        'FOH (front of house)',
        'The part of the venue where the audience sits, and the mixing position where the operators work, usually at the back of the floor.',
      ],
      ['Barricade', 'The barrier between the stage and the front row.'],
      ['General admission (GA)', 'The standing area in front of the stage.'],
      [
        'Zone',
        'A named area such as Truss 1 or FOH. Clicking one on the Stage page lights up everything inside it.',
      ],
    ],
  },
  {
    group: 'When something goes wrong',
    terms: [
      [
        'Incident',
        'A failure that has been logged: one piece of kit has stopped working properly.',
      ],
      [
        'Failure mode',
        'How it failed: no output (nothing comes out), freeze (stuck), power loss, signal loss, or overheat (a fire risk).',
      ],
      [
        'Blast radius',
        'Everything a failure takes down: the broken item plus everything that depends on it, and which cues that damages.',
      ],
      [
        'Blocked cue',
        'A cue that cannot run properly because a critical fixture is lost. Shown red.',
      ],
      ['Degraded cue', 'A cue that can still run but with some fixtures missing. Shown amber.'],
      [
        'Severity (SEV1, SEV2, SEV3)',
        'How urgent it is. SEV1: act now (the current cue is blocked, a blocked cue is under two minutes away, or it is an overheat). SEV2: a blocked cue is coming, but later. SEV3: nothing upcoming is blocked.',
      ],
      ['Acknowledge', 'Someone says “I have seen this and I am on it”.'],
      [
        'Mitigate',
        'Work around it so the show can go on, even though the real fault is not fixed yet (for example, switch to the backup console).',
      ],
      [
        'Resolve',
        'The real problem is fixed. Needs a note about what was done, or a finished runbook.',
      ],
      ['Review', 'The incident is closed after the crew look back at what happened.'],
      [
        'Runbook',
        'A checklist for a known problem, such as “dimmer pack: no output”, so nobody has to remember the steps under pressure.',
      ],
      [
        'MTTA',
        'Mean time to acknowledge: on average, how long from the failure to someone taking it on.',
      ],
      ['MTTM', 'Mean time to mitigate: on average, how long until the show was safe again.'],
      ['MTTR', 'Mean time to resolve: on average, how long until it was fully fixed.'],
      ['Repeat offender', 'A piece of kit that has failed more than once in the same show.'],
    ],
  },
];

export default function Guide() {
  return (
    <div>
      <div className="mb-6">
        <p className="eyebrow">How to use ShowOps</p>
        <h1 className="font-display text-5xl leading-none font-extrabold tracking-wide">Guide</h1>
        <p className="mt-3 max-w-2xl text-[15px] text-dim">
          ShowOps shows what a failed piece of kit takes down in a live show, and when. Work through
          the screens below in order and you will touch every feature.
        </p>
      </div>

      <section className="panel mb-7">
        <h2 className="eyebrow mb-3">Before you start</h2>
        <ol className="grid max-w-3xl gap-2 text-sm">
          <li>
            <span className="num mr-2 text-dim">1</span>
            Nothing to install. You are already on the live site; use any modern browser, on a
            laptop or a phone.
          </li>
          <li>
            <span className="num mr-2 text-dim">2</span>
            If the first page takes up to a minute to load, that is the free server waking up. Wait
            and it will appear.
          </li>
          <li>
            <span className="num mr-2 text-dim">3</span>
            Each show already has one failure open (DIM-3 on Neon Nights Live, PD-1 on Horizon World
            Tour), so the chart shows red and amber straight away. To add your own, use{' '}
            <b>Dashboard → Log incident…</b> and pick any item that is not greyed out. Greyed items
            already have an open incident.
          </li>
          <li>
            <span className="num mr-2 text-dim">4</span>
            The data is shared, so other testers see your changes and you see theirs. Put your name
            on anything you create (for example “Priya test show”) and tidy up at the end.
          </li>
        </ol>
        <p className="num mt-4 text-xs text-dim">
          Two shows to try: <b className="text-paper">Neon Nights Live</b> (42 items, theatre scale)
          and <b className="text-paper">Horizon World Tour</b> (346 items, arena scale).
        </p>
      </section>

      <section className="panel mb-7">
        <h2 className="eyebrow mb-3">Colours and keys</h2>
        <div className="grid gap-4 text-sm sm:grid-cols-2">
          <ul className="grid gap-1.5">
            <li>
              <i className="mr-2 inline-block h-2.5 w-2.5 bg-crit" />
              <b>Red</b>: failed, or a cue that is blocked (a critical fixture is lost).
            </li>
            <li>
              <i className="mr-2 inline-block h-2.5 w-2.5 bg-warn" />
              <b>Amber</b>: affected or degraded (some fixtures lost, the cue can still run).
            </li>
            <li>
              <i className="mr-2 inline-block h-2.5 w-2.5 bg-ok" />
              <b>Green</b>: suggested backup, or all clear.
            </li>
            <li>
              <i className="mr-2 inline-block h-2.5 w-2.5 bg-faint" />
              <b>Grey</b>: untouched.
            </li>
          </ul>
          <ul className="num grid gap-1.5 text-xs">
            <li>Space: next cue</li>
            <li>←: previous cue</li>
            <li>L: log an incident</li>
            <li>Esc: close any popup window</li>
          </ul>
        </div>
      </section>

      <nav aria-label="Screens" className="num mb-5 flex flex-wrap gap-2 text-xs">
        <a
          href="#words"
          className="rounded-[2px] border border-paper bg-paper px-2.5 py-1.5 text-ink"
        >
          Words you will see
        </a>
        {SCREENS.map((s) => (
          <a
            key={s.name}
            href={`#${s.name.toLowerCase().replace(/\W+/g, '-')}`}
            className="rounded-[2px] border border-rule bg-panel px-2.5 py-1.5 hover:border-dim"
          >
            {s.name}
          </a>
        ))}
      </nav>

      <section id="words" className="panel mb-7 scroll-mt-6">
        <h2 className="font-display text-3xl font-extrabold tracking-wide">Words you will see</h2>
        <p className="mt-1 mb-5 max-w-2xl text-[15px] text-dim">
          Concert crews have their own language. Here is what each word means, with no background
          needed.
        </p>
        <div className="grid gap-6">
          {GLOSSARY.map((g) => (
            <div key={g.group}>
              <h3 className="eyebrow mb-2">{g.group}</h3>
              <dl className="grid gap-x-8 gap-y-3 text-sm md:grid-cols-2">
                {g.terms.map(([term, meaning]) => (
                  <div key={term} className="border-t border-rule pt-2">
                    <dt className="font-medium">{term}</dt>
                    <dd className="mt-0.5 text-dim">{meaning}</dd>
                  </div>
                ))}
              </dl>
            </div>
          ))}
        </div>
      </section>

      <div className="grid gap-7">
        {SCREENS.map((s) => (
          <section
            key={s.name}
            id={s.name.toLowerCase().replace(/\W+/g, '-')}
            className="panel scroll-mt-6"
          >
            <p className="eyebrow">{s.where}</p>
            <h2 className="mt-1 font-display text-3xl font-extrabold tracking-wide">{s.name}</h2>
            <p className="mt-1 mb-4 text-[15px] text-dim">{s.purpose}</p>
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="text-[11px] tracking-widest text-dim uppercase">
                  <th className="w-8 py-1.5 font-medium">#</th>
                  <th className="py-1.5 pr-4 font-medium">Do this</th>
                  <th className="py-1.5 font-medium">You should see</th>
                </tr>
              </thead>
              <tbody>
                {s.steps.map(([doThis, expect], i) => (
                  <tr key={i} className="border-t border-rule align-top max-sm:block max-sm:py-2">
                    <td className="num py-2 text-dim max-sm:inline max-sm:pr-2">{i + 1}</td>
                    <td className="py-2 pr-4 max-sm:block">{doThis}</td>
                    <td className="py-2 text-dim max-sm:block">{expect}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        ))}
      </div>

      <section className="panel mt-7">
        <h2 className="eyebrow mb-3">Tidy up when you finish</h2>
        <ul className="grid max-w-3xl gap-2 text-sm">
          <li>
            Take every incident you opened through Resolve and Reviewed, so the show is clean again.
          </li>
          <li>
            Remove any equipment you added on the Rig page, and any cue you added on the Cue sheet.
          </li>
          <li>
            If you made a show, end it with End show on the Shows page (shows cannot be deleted from
            here).
          </li>
          <li>
            Done? Open the{' '}
            <Link to="/shows" className="underline">
              Shows
            </Link>{' '}
            page and try the same steps on the other show.
          </li>
        </ul>
      </section>
    </div>
  );
}
