export function NuvyraMark({ className = "", title = "NUVYRA" }) {
  return <svg className={className} viewBox="0 0 160 112" role="img" aria-label={title} xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="nuvyra-sage" x1="19" y1="18" x2="137" y2="96" gradientUnits="userSpaceOnUse">
        <stop stopColor="#DCE4D9"/><stop offset=".47" stopColor="#A9BBA6"/><stop offset="1" stopColor="#66866F"/>
      </linearGradient>
      <linearGradient id="nuvyra-shadow" x1="40" y1="34" x2="91" y2="91" gradientUnits="userSpaceOnUse">
        <stop stopColor="#405D4A" stopOpacity=".05"/><stop offset="1" stopColor="#111713" stopOpacity=".44"/>
      </linearGradient>
    </defs>
    <path fill="url(#nuvyra-sage)" d="M25 91V28c0-17 20-25 32-13l47 46c5 5 12 5 17 0l15-15v39c0 18-20 25-33 12L63 57c-6-6-15-2-15 7v27c0 18-23 18-23 0Z"/>
    <path fill="url(#nuvyra-shadow)" d="M25 43V28c0-17 20-25 32-13l47 46c5 5 12 5 17 0l15-15v15L121 76c-5 5-12 5-17 0L57 31c-12-12-32-4-32 12Z"/>
  </svg>;
}

export function NuvyraWordmark({ compact = false }) {
  return <span className={compact ? "nuvyra-wordmark compact" : "nuvyra-wordmark"}>
    <NuvyraMark className="nuvyra-mark" />
    <span className="nuvyra-wordmark-copy"><b>NUVYRA</b>{!compact && <small>OWN YOUR EVERYDAY.</small>}</span>
  </span>;
}

export function NuvyraLanding({ onEnter }) {
  return <main className="nuvyra-landing">
    <div className="landing-glow landing-glow-one"/><div className="landing-glow landing-glow-two"/>
    <section className="landing-content">
      <div className="landing-lockup"><NuvyraMark className="landing-mark"/><span className="landing-word">NUVYRA</span></div>
      <p className="landing-tagline">OWN YOUR EVERYDAY.</p>
      <div className="landing-rule"/>
      <p className="landing-description">A steadier way to care for your food, movement and progress.</p>
      <div className="landing-highlights"><span>Meal plans</span><i/><span>Daily rhythm</span><i/><span>Progress</span></div>
      <button className="landing-enter" onClick={onEnter}>Enter your space <span aria-hidden="true">↗</span></button>
      <span className="landing-footnote">YOUR ROUTINE · YOUR PACE</span>
    </section>
  </main>;
}
