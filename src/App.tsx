import { lazy, Suspense, useRef, useState } from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { useGSAP } from '@gsap/react'
import { sceneState } from './lib/sceneState'

// Separate chunk: three.js is most of the bundle.
const Scene = lazy(() =>
  import('./components/Scene').then((module) => ({ default: module.Scene })),
)

gsap.registerPlugin(useGSAP, ScrollTrigger)

type ContactLink = { label: string; href: string }

const CONTACT_LINKS: ContactLink[] = [
  { label: 'LinkedIn', href: 'https://www.linkedin.com/in/shiva-alemzadeh-97149813a/' },
  { label: 'GitHub', href: 'https://github.com/ShivaAlz' },
  { label: 'Email', href: 'mailto:alemzadeh.shiva@gmail.com' },
]

const isExternal = (href: string) => href.startsWith('http')

const prefersReducedMotion = () =>
  window.matchMedia('(prefers-reduced-motion: reduce)').matches

type Stage = Exclude<keyof typeof sceneState, 'gather'>

const CHAPTER_MORPHS: [Stage, string][] = [
  ['journey', '.journey'],
  ['phd', '.phd'],
  ['vrvis', '.vrvis'],
  ['ims', '.ims'],
  ['closing', '.closing'],
]

// A shape completes when its section's text is centred ("top top" on a 100vh section).
const morphOnScroll = (stage: Stage, trigger: string) =>
  gsap.fromTo(
    sceneState,
    { [stage]: 0 },
    {
      [stage]: 1,
      ease: 'power1.inOut',
      scrollTrigger: { trigger, start: 'top 92%', end: 'top top', scrub: 0.5 },
    },
  )

const App = () => {
  const mainRef = useRef<HTMLElement>(null)
  const [reducedMotion] = useState(prefersReducedMotion)

  useGSAP(
    () => {
      const mm = gsap.matchMedia()

      mm.add('(prefers-reduced-motion: no-preference)', () => {
        gsap.fromTo(
          sceneState,
          { gather: 0 },
          {
            gather: 1,
            ease: 'none',
            scrollTrigger: {
              trigger: '.intro',
              start: 'top top',
              end: 'bottom top',
              scrub: 0.5,
            },
          },
        )

        // Created in page order, as ScrollTrigger expects.
        CHAPTER_MORPHS.forEach(([stage, trigger]) => morphOnScroll(stage, trigger))
      })

      mm.add('(prefers-reduced-motion: reduce)', () => {
        sceneState.gather = 1
      })
    },
    { scope: mainRef },
  )

  return (
    <>
      <Suspense fallback={null}>
        <Scene reducedMotion={reducedMotion} />
      </Suspense>
      <a className="contact-shortcut" href="#contact">
        Contact
      </a>
      <main ref={mainRef}>
        <section className="intro">
          <div className="panel">
            <h1>Shiva Alemzadeh</h1>
            <p className="lead">Software Engineer · Data &amp; Visual Analytics</p>
            <p className="hint">Scroll</p>
          </div>
        </section>

        <section className="chapter">
          <div className="panel">
            <h2>Hi, I'm Shiva</h2>
            <p>
              Full-stack software engineer in Vienna. React, TypeScript and Node.js, with a
              research background in data-driven interfaces.
            </p>
          </div>
        </section>

        <section className="chapter journey">
          <div className="panel">
            <p className="eyebrow">2016 · Shiraz → Magdeburg</p>
            <h2>From Iran to Germany</h2>
            <p>
              I studied and worked as a software developer in Shiraz, Iran. In 2016 I moved to
              Magdeburg, Germany, for my Ph.D.
            </p>
          </div>
        </section>

        <section className="chapter phd">
          <div className="panel">
            <p className="eyebrow">2016 – 2020 · Ph.D.</p>
            <h2>Visual Analytics of Epidemiological and Multi-omics Data</h2>
            <p>
              Institute for Simulation and Graphics, Otto-von-Guericke University Magdeburg,
              Germany.
            </p>
            <ul className="facts">
              <li>Dirk Bartz Prize, Eurographics 2019</li>
              <li>Honorable Mention, VCBM 2017</li>
            </ul>
          </div>
        </section>

        <section className="chapter vrvis">
          <div className="panel">
            <p className="eyebrow">2018 – 2020 · Researcher</p>
            <h2>VRVis Research Center, Vienna</h2>
            <ul className="facts">
              <li>
                Built an interactive framework for analyzing cancer-patient data with biomedical
                experts.
              </li>
              <li>
                Defined functional and UX requirements for a surgical training application.
              </li>
            </ul>
          </div>
        </section>

        <section className="chapter ims">
          <div className="panel">
            <p className="eyebrow">2020 – 2025 · Web Developer</p>
            <h2>IMS Nanofabrication, Vienna</h2>
            <ul className="facts">
              <li>
                Developed and maintained a high-performance web app for machine operators.
              </li>
              <li>Added new features in React and Node.js to support operators' daily work.</li>
              <li>
                Designed and integrated REST APIs for real-time communication between the UI and
                hardware control systems.
              </li>
              <li>Built and maintained a suite of Jest unit tests.</li>
            </ul>
          </div>
        </section>

        <section className="chapter closing" id="contact">
          <div className="panel">
            <h2>Shiva Alemzadeh</h2>
            <p className="lead">Software Engineer · Data &amp; Visual Analytics · Vienna</p>
            <p className="certification">
              <a
                href="https://www.credly.com/users/shiva-alemzadeh"
                target="_blank"
                rel="noopener noreferrer"
              >
                AWS Certified AI Business Strategist
              </a>{' '}
              · 2026
            </p>
            <ul className="contact-links" aria-label="Contact">
              {CONTACT_LINKS.map(({ label, href }) => (
                <li key={label}>
                  <a
                    href={href}
                    {...(isExternal(href) && { target: '_blank', rel: 'noopener noreferrer' })}
                  >
                    {label}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </section>
      </main>
    </>
  )
}

export default App
