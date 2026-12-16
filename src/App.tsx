import Nav from './components/Nav'
import Hero from './components/Hero'
import Problem from './components/Problem'
import Features from './components/Features'
import BeforeAfter from './components/BeforeAfter'
import HowItWorks from './components/HowItWorks'
import About from './components/About'
import Faq from './components/Faq'
import FinalCta from './components/FinalCta'
import Footer from './components/Footer'
import MobileExploreBar from './components/MobileExploreBar'
import Reveal from './components/Reveal'

export default function App() {
  return (
    <>
      <Nav />
      <main>
        <Reveal>
          <Hero />
        </Reveal>
        <Reveal>
          <Problem />
        </Reveal>
        <Reveal>
          <Features />
        </Reveal>
        <Reveal>
          <BeforeAfter />
        </Reveal>
        <Reveal>
          <HowItWorks />
        </Reveal>
        <Reveal>
          <About />
        </Reveal>
        <Reveal>
          <Faq />
        </Reveal>
      </main>
      <Reveal>
        <FinalCta />
      </Reveal>
      <Reveal>
        <Footer />
      </Reveal>
      <MobileExploreBar />
    </>
  )
}
