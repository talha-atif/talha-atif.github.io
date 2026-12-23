import { Component, Suspense, lazy, useEffect, useRef, useState, type ReactNode } from 'react'
import { heatmap } from './heatmap'
import { arcade } from './demos/arcade'
import { UNITS, bit, useBit, type Status } from './demos/bit'
import { fault } from './demos/fault'
import { GX, GY, board } from './demos/path'
import { range } from './demos/range'
import { openPage, progress } from './loading'
import { sound } from './sound'
import { startSignal } from './signal'
import { setStrongest, setUI, setWeakest, useUI } from './ui'

// Start fetching the 3D code right away, not only once the page has been drawn.
const sceneCode = import('./scene/Scene')
sceneCode.then(() => progress(0.25, 'Setting up the instruments'), () => {})
const Scene = lazy(() => sceneCode)

const NARROW = window.matchMedia('(max-aspect-ratio: 1/1), (max-width: 760px)') // same as in styles.css

function hasWebGL() {
  try {
    return !!document.createElement('canvas').getContext('webgl2')
  } catch {
    return false
  }
}

class Guard extends Component<{ onFail: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  componentDidCatch() { this.props.onFail() }
  render() { return this.state.failed ? null : this.props.children }
}

const CUBE = 'M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3zM4 7.5l8 4.5 8-4.5M12 12v9'
const ICONS = {
  pause: 'M9 5v14M15 5v14',
  play: 'M8 5l11 7-11 7V5z',
  cube: CUBE,
  flat: CUBE + 'M3 3l18 18',
  sun: 'M12 8a4 4 0 100 8 4 4 0 000-8zM12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8',
  loud: 'M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4zM15.5 9a4.2 4.2 0 010 6M18.3 6.3a8 8 0 010 11.4',
  quiet: 'M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4zM16 9.5l5 5M21 9.5l-5 5',
  moon: 'M20 14.5A8.5 8.5 0 019.5 4a8.5 8.5 0 1010.5 10.5z',
}

/** An icon button. The label is read by screen readers and shown on hover and keyboard focus. */
function Tool({ label, icon, onClick }: { label: string; icon: keyof typeof ICONS; onClick: () => void }) {
  return (
    <button type="button" aria-label={label} data-tip={label} onClick={onClick}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d={ICONS[icon]} /></svg>
    </button>
  )
}

/** Without 3D, the demos still run, straight on the page. */
function Flat({ canvas, label, onClick }: { canvas: HTMLCanvasElement; label: string; onClick?: (x: number, y: number) => void }) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    box.current!.appendChild(canvas)
    return () => { canvas.remove() }
  }, [canvas])
  return (
    <div
      className="flat" ref={box} role="img" aria-label={label}
      onClick={onClick && ((e) => {
        const r = canvas.getBoundingClientRect()
        onClick((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height)
      })}
    />
  )
}

/** Writes a fast-changing number into the page without re-rendering it. */
function Live({ read }: { read: () => string }) {
  const out = useRef<HTMLElement>(null)
  useEffect(() => {
    const show = () => { out.current!.textContent = read() }
    show()
    const id = setInterval(show, 250)
    return () => clearInterval(id)
  }, [read])
  return <strong className="live" ref={out} />
}
const readCost = () => `${heatmap.cost.toFixed(1)} ms`
const readFaults = () => String(fault.count)
const readSearched = () => String(board.searched.size)
const readSteps = () => String(board.steps)

function Switch<T extends string>({ legend, name, value, options, onChange }: {
  legend: string; name: string; value: T; options: [T, string][]; onChange: (v: T) => void
}) {
  return (
    <fieldset className="switch">
      <legend>{legend}</legend>
      {options.map(([v, text]) => (
        <label key={v}>
          <input type="radio" name={name} checked={value === v} onChange={() => onChange(v)} />
          <span>{text}</span>
        </label>
      ))}
    </fieldset>
  )
}

function HeatmapControls() {
  const { mode, low, high, paused } = useUI()
  const box = useRef<HTMLDivElement>(null)

  // The slow mode slows the whole page, so it ends when the visitor moves on.
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting && heatmap.mode === 'repaint') setUI({ mode: 'move' })
    }, { rootMargin: '30% 0px' })
    io.observe(box.current!)
    return () => io.disconnect()
  }, [])

  return (
    <div className="controls" ref={box}>
      <Switch
        legend="When a new line arrives" name="mode" value={mode} onChange={(m) => { sound.click(); setUI({ mode: m }) }}
        options={[['repaint', 'Repaint everything'], ['move', 'Move the old lines']]}
      />
      <p>Drawing one update takes <Live read={readCost} /> on your machine</p>
      <div className="range">
        <label htmlFor="low">Weakest signal shown</label>
        <input id="low" type="range" min={0} max={60} value={Math.round(low * 100)}
          onChange={(e) => setWeakest(+e.target.value / 100)} />
        <label htmlFor="high">Strongest signal shown</label>
        <input id="high" type="range" min={10} max={100} value={Math.round(high * 100)}
          onChange={(e) => setStrongest(+e.target.value / 100)} />
      </div>
      <button type="button" className="quiet" onClick={() => setUI({ paused: !paused })}>
        {paused ? 'Resume the signal' : 'Pause the signal'}
      </button>
    </div>
  )
}

const SAYS: Record<Status, string> = {
  ok: 'OK', lost: 'No signal', testing: 'Testing', cable: 'Cable is out', frozen: 'Not answering', waiting: 'Waiting',
}

function BreakTheBench({ three }: { three: boolean }) {
  const b = useBit()
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    // Things can only be broken while this section is on screen. Leaving it repairs everything.
    const io = new IntersectionObserver(([e]) => bit.setActive(e.isIntersecting), { rootMargin: '-25% 0px' })
    io.observe(box.current!)
    return () => { io.disconnect(); bit.setActive(false) }
  }, [])
  return (
    <div className="copy" ref={box}>
      <div className="say">
        <h2 id="break">Break the bench</h2>
        <p>
          Every instrument here depends on the one before it.{' '}
          {three ? 'Click a cable to pull it out, or let me break something.' : 'Unplug one below, or let me break something.'}{' '}
          I might freeze an instrument instead, and
          the monitor can’t see that: it only notices when signals stop. The full test finds the cause.
        </p>
        <div className="buttons">
          <button type="button" className="push" onClick={() => bit.test()}>Run the full test</button>
          <button type="button" className="quiet" onClick={() => bit.surprise()}>Break something</button>
          <button type="button" className="quiet" onClick={() => bit.repair()}>Repair everything</button>
        </div>
        <p className="message" aria-live="polite">{b.message}</p>
        <p className="note">A small model of the idea behind a built-in test, written for this site.</p>
      </div>
      <ul className="units">
        {UNITS.map((name, i) => {
          const st = b.status[i]
          return (
            <li key={name}>
              <span>{name}</span>
              <span className={st === 'ok' || st === 'waiting' ? 'dim' : st === 'testing' ? '' : 'bad'}>{SAYS[st]}</span>
              {i > 0 && (
                <button type="button" aria-label={`${b.cut[i] ? 'Plug in' : 'Unplug'} the ${name.toLowerCase()}`} onClick={() => bit.toggle('cut', i)}>
                  {b.cut[i] ? 'Plug in' : 'Unplug'}
                </button>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function FaultControls() {
  const [level, setLevel] = useState(fault.sensitivity)
  return (
    <div className="controls">
      <div className="range">
        <label htmlFor="sense">Sensitivity</label>
        <input id="sense" type="range" min={1} max={5} step={0.5} value={level}
          onChange={(e) => { fault.sensitivity = +e.target.value; setLevel(+e.target.value) }} />
      </div>
      <p>Faults on screen: <Live read={readFaults} /></p>
      <button type="button" className="push" onClick={() => { setUI({ paused: false }); fault.inject() }}>Inject a fault</button>
    </div>
  )
}

function RangeControls() {
  const [message, setMessage] = useState('The log is quiet.')
  useEffect(() => range.subscribe(setMessage), [])
  return (
    <div className="controls">
      <button type="button" className="push" onClick={() => range.attack()}>Run the attack</button>
      <p aria-live="polite" className="message">{message}</p>
    </div>
  )
}

function PathControls() {
  const { algo } = useUI()
  return (
    <div className="controls">
      <Switch
        legend="Search with" name="algo" value={algo} onChange={(a) => setUI({ algo: a })}
        options={[['astar', 'A*'], ['bfs', 'Breadth first'], ['dfs', 'Depth first']]}
      />
      <p>Squares searched: <Live read={readSearched} /> Steps in the path: <Live read={readSteps} /></p>
      <button type="button" className="quiet" onClick={() => board.shuffle()}>Move the walls</button>
    </div>
  )
}

function ArcadeControls() {
  const { playing } = useUI()
  return (
    <div className="controls row">
      {playing && (
        <button
          type="button" className="push" autoFocus
          onPointerDown={() => arcade.jump()}
          onClick={(e) => { if (e.detail === 0) arcade.jump() }}
        >Jump</button>
      )}
      <button type="button" className={playing ? 'quiet' : 'push'} onClick={() => setUI({ playing: !playing })}>
        {playing ? 'Give it back' : 'Play it yourself'}
      </button>
    </div>
  )
}

export function App() {
  const [able, setAble] = useState(hasWebGL)
  const [wanted, setWanted] = useState(true)
  const three = able && wanted
  const [shown, setShown] = useState(false) // the bench appears once it is fully prepared
  useEffect(() => { if (!three) setShown(false) }, [three])
  const { paused, dark, joined, sound: loud } = useUI()
  // On phones the words cover the bench, so each demo also shows its screen beside its controls.
  const [narrow, setNarrow] = useState(NARROW.matches)
  useEffect(() => {
    const on = () => setNarrow(NARROW.matches)
    NARROW.addEventListener('change', on)
    return () => NARROW.removeEventListener('change', on)
  }, [])
  const flat = !three || narrow
  useEffect(startSignal, [])
  useEffect(() => { progress(0.08, 'Fetching the bench') }, [])
  useEffect(() => { if (!three) openPage() }, [three]) // nothing to wait for
  const plug = {
    onPointerEnter: () => setUI({ plugged: true }),
    onPointerLeave: () => setUI({ plugged: false }),
    onFocus: () => setUI({ plugged: true }),
    onBlur: () => setUI({ plugged: false }),
  }

  return (
    <>
      <a className="skip" href="#stingray">Skip to work</a>
      {three && (
        <div className={shown ? 'stage shown' : 'stage'} aria-hidden="true">
          <Guard onFail={() => setAble(false)}>
            <Suspense fallback={null}><Scene onReady={() => { setShown(true); openPage() }} /></Suspense>
          </Guard>
        </div>
      )}

      <header>
        <a className="name" href="#top">Talha Atif</a>
        <nav aria-label="Main">
          <a href="#stingray">Work</a>
          <a href="#projects">Projects</a>
          <a href="#contact">Contact</a>
        </nav>
        <div className="tools">
          <Tool label={paused ? 'Resume motion' : 'Pause motion'} icon={paused ? 'play' : 'pause'} onClick={() => setUI({ paused: !paused })} />
          {able && <Tool label={wanted ? 'Turn 3D off' : 'Turn 3D on'} icon={wanted ? 'flat' : 'cube'} onClick={() => setWanted(!wanted)} />}
          {three && <Tool label={loud ? 'Turn sound off' : 'Turn sound on'} icon={loud ? 'loud' : 'quiet'} onClick={() => { setUI({ sound: !loud }); if (!loud) setTimeout(sound.click, 80) }} />}
          <Tool label={dark ? 'Switch to light mode' : 'Switch to dark mode'} icon={dark ? 'sun' : 'moon'} onClick={() => setUI({ dark: !dark })} />
        </div>
      </header>


      <main className={three ? '' : 'no-3d'}>
        <section id="top" className="hero" data-stop="0">
          <h1>I build software for systems that aren’t allowed to fail.</h1>
          <p>
            I’m a software engineer working in C++, Qt and QML. I follow real-time systems from the
            requirements document to the final hardware test, and build the simulators in between.
          </p>
          <p className="hint">
            <strong>Scroll down to follow the cable,</strong>{' '}
            <span className="mouse">or click an instrument to jump to it.</span>
            <span className="touch">or tap an instrument.</span>
          </p>
          <a className="scroll-cue" href="#stingray">
            Scroll down
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v15M6 13l6 6 6-6" /></svg>
          </a>
        </section>

        <section id="stingray" className="panel" data-stop="1">
          <div className="copy">
            <h2>The screen that froze</h2>
            <p>
              At Stingray Technologies I built a live heat map in C++ and Qt: frequency across, time
              downward, signal strength as color. It ran well, then it locked up. Every new line made it
              repaint all the old ones.
            </p>
            <p>
              So I kept each line in memory and moved it down instead of drawing it again. Try both.
              The line you’re drawing is your cursor.
            </p>
            {flat && <Flat canvas={heatmap.canvas} label="Live heat map following your cursor" />}
            <HeatmapControls />
            <p className="note">
              {!flat && 'The two dials and the switch on the heat map work too: grab a dial and turn it. '}
              A small rebuild for the browser, not the original code.
            </p>
          </div>
        </section>

        <section className="panel" data-stop="2" aria-labelledby="role">
          <div className="copy">
            <h2 id="role">Software at Stingray</h2>
            <p className="when">Software Engineer, August 2024 to March 2026</p>
            <p>
              At Stingray Technologies I worked in C++, Qt and QML on large, safety-critical, real-time
              systems. Our team of six delivered around 25 to 30 components.
            </p>
            <dl>
              <dt>Built-in test service</dt>
              <dd>Checks every subsystem, online and offline.</dd>
              <dt>Real-time data server</dt>
              <dd>Unifies and forwards live hardware streams.</dd>
              <dt>Safety-critical control software</dt>
              <dd>Commands equipment live. Built from scratch.</dd>
              <dt>Operator displays</dt>
              <dd>Many subsystems in one live QML view.</dd>
              <dt>Hardware simulators</dt>
              <dd>Stand in for devices, CAN bus and serial.</dd>
              <dt>Legacy upgrade</dt>
              <dd>Modernized an older system in C# and .NET.</dd>
            </dl>
          </div>
        </section>

        <section className="panel" data-stop="3" aria-labelledby="systems">
          <div className="copy">
            <h2 id="systems">Systems engineering at Stingray</h2>
            <p>
              The job didn’t end at the code. I owned work packages from design to acceptance: what a part
              has to do, how it does it, and proof that it does.
            </p>
            <dl>
              <dt>Requirements</dt>
              <dd>Wrote the requirements specifications the software was built and tested against.</dd>
              <dt>Design documents</dt>
              <dd>Wrote CDR, SSD and SSDD documents, and modeled components in UML.</dd>
              <dt>Integration</dt>
              <dd>Ran each part against its simulator first, then tracked down what broke when the parts met.</dd>
              <dt>Interfaces</dt>
              <dd>Checked data accuracy and protocol behavior between systems, on live signals.</dd>
              <dt>Hardware-in-the-loop testing</dt>
              <dd>Final validation on the physical hardware, under real operating conditions, before acceptance.</dd>
            </dl>
          </div>
        </section>

        <section className="panel bench" data-stop="4" aria-labelledby="break">
          <BreakTheBench three={three && !narrow} />
        </section>

        <section className="panel" data-stop="5" aria-labelledby="teradata">
          <div className="copy">
            <h2 id="teradata">Teradata</h2>
            <p className="when">Data Science Intern, July 2023 to August 2023</p>
            <p>
              I looked for faults in flight data: many readings over time, with gaps
              where some were missing. Filling those gaps from similar records raised the fault detection rate by 11%.
            </p>
            <p>
              I then compared four kinds of model (LSTM, TCN, Random Forest and XGBoost), reached 82%
              accuracy, and used SHAP to show engineers which readings drove each prediction.
            </p>
            {flat && <Flat canvas={fault.canvas} label="Your cursor's signal, with sudden jumps circled" />}
            <FaultControls />
            <p className="note">
              This one uses plain statistics, not those models. Shake your cursor and it will find you out.
            </p>
          </div>
        </section>

        <section id="projects" className="panel" data-stop="6">
          <div className="copy">
            <h2>CyberFront AI</h2>
            <p className="when">Final year project, FAST NUCES, 2024</p>
            <p>
              A cyber range in Docker, where a red team attacks and a blue team defends. I ran the
              attacks, then built the side that has to notice them: log monitoring, intrusion detection
              and classification of what the containers wrote.
            </p>
            <p>
              A LLaMA assistant answered the defenders’ questions from security benchmark documents.
              With it, response times in the simulation fell by 80%.
            </p>
            {flat && <Flat canvas={range.canvas} label="Log of the scripted cyber range" />}
            <RangeControls />
            <p className="note">The attack is scripted and never leaves this page. The detector here is a simple rule.</p>
          </div>
        </section>

        <section className="panel" data-stop="7" aria-labelledby="search">
          <div className="copy">
            <h2 id="search">Same maze, three searches</h2>
            <p>
              At university I implemented the classic search algorithms and compared them. Here they are on
              one board. A* and breadth first both find the shortest path, but A* usually looks at fewer
              squares. Depth first just commits and hopes.
            </p>
            <p>{flat ? 'Tap a square to add or remove a wall.' : 'Point at a square to set the goal. Click one to add or remove a wall.'}</p>
            {flat && (
              <Flat canvas={board.canvas} label="Search board with walls, searched squares and the path"
                onClick={(x, y) => board.toggle(Math.min(GY - 1, Math.floor(y * GY)) * GX + Math.min(GX - 1, Math.floor(x * GX)))} />
            )}
            <PathControls />
          </div>
        </section>

        <section className="panel" data-stop="8" aria-labelledby="arcade">
          <div className="copy">
            <h2 id="arcade">Machines that play, look and draw</h2>
            <dl>
              <dt>Street Fighter agent</dt>
              <dd>Deep reinforcement learning. Won 94% of its fights against the computer.</dd>
              <dt>Chrome Dino agent</dt>
              <dd>Learned by trial and error, up to a high score of 88,000.</dd>
              <dt>Chess player</dt>
              <dd>Minimax with alpha-beta pruning, to skip the moves that can’t matter.</dd>
              <dt>Traffic counter</dt>
              <dd>YOLO on road video. Counts vehicles and estimates their speed, with 96% detection accuracy.</dd>
              <dt>Landscape generator</dt>
              <dd>A GAN that makes landscape images from scratch, with an FID score of 28.7.</dd>
            </dl>
            <p>These were all university projects. Think you can beat a computer at a simpler one?</p>
            {flat && <Flat canvas={arcade.canvas} label="A small running and jumping game" />}
            <ArcadeControls />
            <p className="note">The player on this cabinet follows one simple rule, not a trained network.</p>
          </div>
        </section>

        <section className="panel" data-stop="9" aria-labelledby="cockpit">
          <div className="copy">
            <h2 id="cockpit">Garmin GI 275 for Microsoft Flight Simulator</h2>
            <p className="when">Personal project</p>
            <p>
              The GI 275 is the round touchscreen that replaces the old dials in real cockpits. I built a
              module that brings it into the simulator, both the display and the flight logic behind it,
              using only JavaScript, HTML and CSS.
            </p>
            {three && <p>You’re flying the two instruments on the bench. Left and right to bank, up and down to climb or dive.</p>}
            <p className="note">
              {three && 'The bench instruments are drawn for this site and aren’t the module itself. '}
              An independent project, not affiliated with Garmin.
            </p>
          </div>
        </section>

        <section id="contact" className="panel contact" data-stop="10">
          <div className="copy">
            <h2>{joined && three ? 'Everything is connected' : 'One cable is still loose'}</h2>
            <p>
              I’m doing my M.Sc. in Computer Science at RPTU Kaiserslautern and looking for a working
              student job or an internship in C++ and systems.
            </p>
            <a className="email" href="mailto:talhaatif88@gmail.com" {...plug}>talhaatif88@gmail.com</a>
            {three && <button type="button" className="quiet join" onClick={() => setUI({ joined: !joined })}>{joined ? 'Unplug the cable' : 'Plug in the last cable'}</button>}
            <dl>
              <dt>M.Sc. Computer Science, RPTU Kaiserslautern</dt>
              <dd>April 2026 to March 2028 (expected)</dd>
              <dt>B.Sc. Computer Science, FAST NUCES Islamabad</dt>
              <dd>September 2020 to June 2024</dd>
            </dl>
            <p className="links">
              <a href="https://github.com/talha-atif">GitHub</a>
              <a href="https://linkedin.com/in/talhaatif">LinkedIn</a>
            </p>
            {three && <p className="credit">Race cars: <a href="https://sketchfab.com/3d-models/f1-2022-concept-car-47bd9f66d55141958e09b7c75edfdab4">model</a> by The 3D Dude, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, simplified and repainted.</p>}{/* CARS */}
          </div>
        </section>
      </main>
    </>
  )
}
