interface IdeaPipelinePanelProps {
  activeStage?: 1 | 2 | 3;
}

export function IdeaPipelinePanel({ activeStage }: IdeaPipelinePanelProps) {
  return (
    <section
      aria-label="Idea to Innovation overview"
      className="auth-pipeline-panel desktop-pipeline-panel hidden lg:flex relative bg-[linear-gradient(145deg,#8D8D8D_0%,#587E79_44%,#00CBB1_100%)] text-white flex-col justify-center min-w-0"
    >
      {/* Background: Faint network pattern, slow ambient glows, and subtle floating pixel squares */}
      <div
        aria-hidden="true"
        className="desktop-pipeline-particles pointer-events-none absolute inset-0 overflow-hidden"
      >
        {/* Slow-moving soft gradient glows */}
        <div className="panel-glow-1 absolute -top-24 -left-24 w-[26rem] h-[26rem] rounded-full bg-[radial-gradient(circle,rgba(255,255,255,0.22)_0%,rgba(141,141,141,0.12)_45%,transparent_72%)]" />
        <div className="panel-glow-2 absolute -bottom-28 -right-20 w-[30rem] h-[30rem] rounded-full bg-[radial-gradient(circle,rgba(0,203,177,0.42)_0%,rgba(0,203,177,0.14)_48%,transparent_74%)]" />

        {/* Very faint SVG network pattern */}
        <svg
          className="absolute inset-0 w-full h-full opacity-[0.12]"
          viewBox="0 0 600 800"
          preserveAspectRatio="xMidYMid slice"
          fill="none"
        >
          <g stroke="#181C20" strokeWidth="1">
            <line x1="40" y1="60" x2="170" y2="115" />
            <line x1="170" y1="115" x2="340" y2="45" />
            <line x1="340" y1="45" x2="520" y2="120" />
            <line x1="520" y1="120" x2="565" y2="275" />
            <line x1="45" y1="240" x2="170" y2="115" />
            <line x1="45" y1="240" x2="70" y2="420" />
            <line x1="565" y1="275" x2="540" y2="480" />
            <line x1="70" y1="420" x2="42" y2="625" />
            <line x1="540" y1="480" x2="560" y2="680" />
            <line x1="42" y1="625" x2="210" y2="755" />
            <line x1="210" y1="755" x2="430" y2="735" />
            <line x1="430" y1="735" x2="560" y2="680" />
          </g>
          <g fill="#FFFFFF">
            <circle cx="40" cy="60" r="2.2" />
            <circle cx="170" cy="115" r="2" />
            <circle cx="340" cy="45" r="2.2" />
            <circle cx="520" cy="120" r="2.2" />
            <circle cx="565" cy="275" r="2" />
            <circle cx="45" cy="240" r="2" />
            <circle cx="70" cy="420" r="2.2" />
            <circle cx="540" cy="480" r="2" />
            <circle cx="42" cy="625" r="2.2" />
            <circle cx="560" cy="680" r="2.2" />
            <circle cx="210" cy="755" r="2" />
            <circle cx="430" cy="735" r="2.2" />
          </g>
        </svg>

        {/* Small floating pixel squares echoing logo blocks (kept strictly in outer margins) */}
        <span className="panel-pixel-1 absolute top-[8%] left-[5%] w-2 h-2 rounded-[2px] bg-white/45" />
        <span className="panel-pixel-2 absolute top-[14%] right-[6%] w-2.5 h-2.5 rounded-[2px] bg-[#00CBB1]/70" />
        <span className="panel-pixel-3 absolute top-[46%] left-[3.5%] w-1.5 h-1.5 rounded-[1.5px] bg-[#00CBB1]/65" />
        <span className="panel-pixel-4 absolute top-[54%] right-[4%] w-2 h-2 rounded-[2px] bg-white/40" />
        <span className="panel-pixel-5 absolute bottom-[9%] left-[6%] w-2 h-2 rounded-[2px] bg-[#1F2937]/35" />
        <span className="panel-pixel-6 absolute bottom-[12%] right-[5.5%] w-1.5 h-1.5 rounded-[1.5px] bg-white/55" />
      </div>

      {/* Vertically Centered Brand Content Group */}
      <div className="desktop-pipeline-group relative z-10 flex flex-col min-w-0">
        {/* Headline & Subheadline */}
        <header className="desktop-pipeline-header pipeline-enter-header relative flex flex-col max-w-[32.5rem] min-w-0">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -inset-x-10 -top-6 -bottom-5 z-0 rounded-full bg-[linear-gradient(135deg,rgba(20,24,28,0.72)_0%,rgba(24,28,32,0.60)_58%,rgba(26,29,33,0.46)_100%)] blur-2xl"
          />
          <h1 className="desktop-pipeline-title relative z-10 font-display text-display-lg-mobile lg:text-display-lg text-white font-bold text-balance">
            Turn Project Ideas into Innovations
          </h1>
          <p className="desktop-pipeline-subtitle relative z-10 font-body text-body-md font-medium text-white text-pretty">
            Share your concepts, collaborate with teams, and bring bold internal projects to life on AI Hub.
          </p>
        </header>

        {/* Live Animated Idea-to-Innovation Pipeline */}
        <div
          className="desktop-pipeline-stack flex flex-col items-stretch min-w-0"
          aria-label="Idea to innovation pipeline"
        >
          {/* Stage 1: Share Idea */}
          <div className="pipeline-enter-card-1">
            <div
              data-pipeline-stage="1"
              className={`desktop-pipeline-card pipeline-glass-card group relative rounded-2xl bg-[#1A1D21]/82 backdrop-blur-md transition-[transform,box-shadow,background-color] duration-state-change ease-[var(--ease-state-change)] hover:bg-[#1A1D21]/90 ${
                activeStage === 1 ? 'pipeline-card-active' : ''
              }`}
            >
              <div
                aria-hidden="true"
                className="stage-wave-1 pointer-events-none absolute -inset-px rounded-2xl border border-[#00CBB1]/85 shadow-[0_0_20px_rgba(0,203,177,0.36)]"
              />
              <div className="relative z-10 flex items-center gap-4 min-w-0">
                <div className="desktop-pipeline-icon relative flex items-center justify-center rounded-[0.75rem] bg-[#00CBB1]/18 border border-[#00CBB1]/45 shrink-0">
                  <span
                    aria-hidden="true"
                    className="icon-bulb-glow pointer-events-none absolute w-6 h-6 rounded-full bg-[#00CBB1]/35"
                  />
                  <span
                    className="material-symbols-outlined relative z-10 text-[1.5rem] text-[#00CBB1]"
                    style={{ fontVariationSettings: "'FILL' 1" }}
                  >
                    lightbulb
                  </span>
                </div>
                <div className="flex-1 min-w-0 flex flex-col gap-0.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="desktop-pipeline-card-title font-headline text-title-md text-white">
                      Share Idea
                    </span>
                    <span className="desktop-pipeline-badge inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#8D8D8D]/28 border border-[#00CBB1]/45 shrink-0">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#00CBB1] icon-node-pulse-1" />
                      <span className="font-body text-white/95 whitespace-nowrap">Drafting</span>
                    </span>
                  </div>
                  <span className="desktop-pipeline-card-subtitle font-body text-white/75">
                    Every big idea starts as a rough draft.
                  </span>
                  <div
                    className="desktop-pipeline-decorative desktop-pipeline-progress flex items-center gap-1.5"
                    aria-hidden="true"
                  >
                    <div className="h-1 flex-1 rounded-full bg-white/15 overflow-hidden">
                      <div className="typing-bar h-full w-4/5 rounded-full bg-gradient-to-r from-[#8D8D8D] to-[#00CBB1]" />
                    </div>
                    <span className="cursor-blink w-0.5 h-3 bg-[#00CBB1] rounded-full" />
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Connector 1 -> 2: Light pulse travelling down */}
          <div aria-hidden="true" className="desktop-pipeline-connector relative flex items-center justify-center">
            <div className="relative w-[2px] h-full bg-gradient-to-b from-[#8D8D8D]/85 via-[#00CBB1] to-[#00CBB1] overflow-visible">
              <span className="energy-dot-1 absolute -left-[2.5px] top-0 w-[7px] h-[7px] rounded-full bg-white shadow-[0_0_10px_rgba(0,203,177,0.95)]" />
            </div>
          </div>

          {/* Stage 2: AI & Team Collaboration */}
          <div className="pipeline-enter-card-2">
            <div
              data-pipeline-stage="2"
              className={`desktop-pipeline-card pipeline-glass-card group relative rounded-2xl bg-[#1A1D21]/82 backdrop-blur-md transition-[transform,box-shadow,background-color] duration-state-change ease-[var(--ease-state-change)] hover:bg-[#1A1D21]/90 ${
                activeStage === 2 ? 'pipeline-card-active' : ''
              }`}
            >
              <div
                aria-hidden="true"
                className="stage-wave-2 pointer-events-none absolute -inset-px rounded-2xl border border-[#00CBB1]/85 shadow-[0_0_20px_rgba(0,203,177,0.36)]"
              />
              <div className="relative z-10 flex items-center gap-4 min-w-0">
                <div className="desktop-pipeline-icon relative flex items-center justify-center rounded-[0.75rem] bg-[#00CBB1]/18 border border-[#00CBB1]/45 shrink-0">
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    aria-hidden="true"
                    className="w-6 h-6 text-[#00CBB1]"
                  >
                    <line x1="12" y1="12" x2="6" y2="7" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" opacity="0.65" />
                    <line x1="12" y1="12" x2="18.5" y2="7.5" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" opacity="0.65" />
                    <line x1="12" y1="12" x2="12" y2="19" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" opacity="0.65" />
                    <circle cx="12" cy="12" r="2.75" fill="currentColor" />
                    <circle className="icon-node-pulse-1" cx="6" cy="7" r="2" fill="currentColor" />
                    <circle className="icon-node-pulse-2" cx="18.5" cy="7.5" r="2" fill="currentColor" />
                    <circle className="icon-node-pulse-3" cx="12" cy="19" r="2" fill="currentColor" />
                  </svg>
                </div>
                <div className="flex-1 min-w-0 flex flex-col gap-0.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="desktop-pipeline-card-title font-headline text-title-md text-white">
                      AI &amp; Team Collaboration
                    </span>
                    <span className="desktop-pipeline-badge inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#00CBB1]/18 border border-[#00CBB1]/50 text-white shrink-0">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#00CBB1] icon-node-pulse-2" />
                      <span className="font-body text-white whitespace-nowrap">In review</span>
                    </span>
                  </div>
                  <span className="desktop-pipeline-card-subtitle font-body text-white/75">
                    Sharper ideas, built together.
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Connector 2 -> 3: Light pulse travelling down */}
          <div aria-hidden="true" className="desktop-pipeline-connector relative flex items-center justify-center">
            <div className="relative w-[2px] h-full bg-gradient-to-b from-[#8D8D8D]/85 via-[#00CBB1] to-[#00CBB1] overflow-visible">
              <span className="energy-dot-3 absolute -left-[2.5px] top-0 w-[7px] h-[7px] rounded-full bg-white shadow-[0_0_10px_rgba(0,203,177,0.95)]" />
            </div>
          </div>

          {/* Stage 3: Live Innovation */}
          <div className="pipeline-enter-card-3">
            <div
              data-pipeline-stage="3"
              className={`desktop-pipeline-card pipeline-glass-card group relative rounded-2xl bg-[#1A1D21]/82 backdrop-blur-md transition-[transform,box-shadow,background-color] duration-state-change ease-[var(--ease-state-change)] hover:bg-[#1A1D21]/90 ${
                activeStage === 3 ? 'pipeline-card-active' : ''
              }`}
            >
              <div
                aria-hidden="true"
                className="stage-wave-3 pointer-events-none absolute -inset-px rounded-2xl border border-[#00CBB1]/90 shadow-[0_0_22px_rgba(0,203,177,0.42)]"
              />
              <div className="relative z-10 flex items-center gap-4 min-w-0">
                <div className="desktop-pipeline-icon relative flex items-center justify-center rounded-[0.75rem] bg-[#00CBB1]/18 border border-[#00CBB1]/45 shrink-0 overflow-hidden">
                  <span
                    aria-hidden="true"
                    className="icon-bulb-glow pointer-events-none absolute w-5 h-5 rounded-full bg-[#00CBB1]/30"
                  />
                  <span
                    className="material-symbols-outlined text-[1.5rem] text-white icon-rocket-float relative z-10"
                    style={{ fontVariationSettings: "'FILL' 1" }}
                  >
                    rocket_launch
                  </span>
                </div>
                <div className="flex-1 min-w-0 flex flex-col gap-0.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="desktop-pipeline-card-title font-headline text-title-md text-white">
                      Live Innovation
                    </span>
                    <span className="desktop-pipeline-badge inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#00CBB1]/20 border border-[#00CBB1]/60 text-white shrink-0">
                      <svg
                        viewBox="0 0 24 24"
                        fill="none"
                        aria-hidden="true"
                        className="w-[1.0625rem] h-[1.0625rem] text-[#00CBB1] shrink-0"
                      >
                        <path
                          className="verified-seal-spin"
                          d="M15.21 4.24 Q20.06 3.94 19.76 8.79 Q23.4 12 19.76 15.21 Q20.06 20.06 15.21 19.76 Q12 23.4 8.79 19.76 Q3.94 20.06 4.24 15.21 Q0.6 12 4.24 8.79 Q3.94 3.94 8.79 4.24 Q12 0.6 15.21 4.24 Z"
                          stroke="currentColor"
                          strokeWidth="1.75"
                          strokeLinejoin="round"
                        />
                        <path
                          d="M8.8 12.3L11 14.5L15.4 9.8"
                          stroke="currentColor"
                          strokeWidth="2.1"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                      <span className="font-body text-white whitespace-nowrap">
                        Launched Impact
                      </span>
                    </span>
                  </div>
                  <span className="desktop-pipeline-card-subtitle font-body text-white/85">
                    From spark to real company impact.
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
