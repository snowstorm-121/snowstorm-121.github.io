(() => {
  const scene = document.querySelector("#cable-scene");
  const identity = document.querySelector("#identity");
  if (!scene || !identity) return;

  const trees = (grove) => grove.map(([x, y, scale]) =>
    `<use href="#cable-fir" transform="translate(${x} ${y}) scale(${x % 3 ? scale : -scale} ${scale})"/>`).join("");

  scene.innerHTML = `
    <svg xmlns="http://www.w3.org/2000/svg" width="100%" viewBox="0 0 420 210" aria-hidden="true"
         style="display:block;pointer-events:none" stroke-linecap="round" stroke-linejoin="round">
      <style>
        #cable-scene {
          --zenith:#8abbd4; --mist:#f7e9dc; --dusk:#ffc4a2; --far:#98aec1; --alps:#698ba5;
          --snow:#fffaf0; --ice:#c5ddea; --sea:#83b3c4; --pines:#3d6879; --shore:#24465b;
          --wire:#203e54; --lantern:#fff2c6; --sun:1; --stars:0;
        }
        html[data-reading-theme="dark"] #cable-scene {
          --zenith:#131f48; --mist:#576998; --dusk:#efa397; --far:#596992; --alps:#3b4f79;
          --snow:#d9ecfa; --ice:#8daace; --sea:#334e78; --pines:#253d63; --shore:#122340;
          --wire:#e0effa; --lantern:#ffcd79; --sun:0; --stars:1;
        }
      </style>
      <defs>
        <linearGradient id="cable-sky" x2="0" y2="1">
          <stop stop-color="var(--zenith)"/><stop offset=".67" stop-color="var(--mist)"/>
          <stop offset="1" stop-color="var(--dusk)"/>
        </linearGradient>
        <radialGradient id="cable-glow">
          <stop stop-color="#ffe3a1" stop-opacity=".86"/><stop offset="1" stop-color="#ffbc74" stop-opacity="0"/>
        </radialGradient>
        <g id="cable-fir">
          <path d="M0 2L-.4 -54" stroke="currentColor" stroke-width="1.7"/>
          <path d="M0 -62Q-2 -51 -6 -47L-3 -48Q-4 -42 -9 -38L-4 -40Q-7 -33 -12 -29L-5 -31Q-7 -23 -14 -19L-7 -21Q-9 -14 -17 -9Q-1 -14 16 -10Q10 -14 7 -21L13 -19Q7 -25 6 -31L11 -29Q6 -35 5 -40L9 -38Q4 -44 3 -48L6 -46Q2 -54 0 -62"/>
          <path d="M0 -59Q-1 -52 -5 -48l3 -1M-3 -45l-5 6 4 -1M-1 -39Q-5 -32 -10 -30l4 -1M-5 -29l-2 5 -5 4 5 -1M-3 -20Q-6 -14 -15 -11l5 -1M0 -54l4 6M0 -46l4 5M1 -38l5 5m-4 4l4 4M1 -21l9 6"
                fill="none" stroke="var(--ice)" stroke-opacity=".55" stroke-width="1.1"/>
        </g>
      </defs>
      <path fill="url(#cable-sky)" d="M0 0H420V168H0Z"/>
      <circle cx="305" cy="45" r="56" fill="url(#cable-glow)" opacity="var(--sun)"/>
      <circle cx="305" cy="45" r="17" fill="#fff8dc" opacity="var(--sun)"/>
      <g opacity="var(--stars)" fill="#fffae0">
        <path d="M310 28A17 17 0 1 0 321 55A16 16 0 0 1 310 28"/>
        <path stroke="#f7f8ff" stroke-width="1.6" d="M18 30h.1M63 18h.1M81 38h.1M143 47h.1M154 14h.1M199 35h.1M227 16h.1M254 60h.1M272 31h.1M326 15h.1M338 54h.1M389 27h.1M402 62h.1"/>
        <path d="M103 11l1 5 4 1-4 1-1 5-1-5-4-1 4-1zM236 39l.8 4 4 .8-4 .8-.8 4-.8-4-4-.8 4-.8zM360 34l.8 4 4 .8-4 .8-.8 4-.8-4-4-.8 4-.8z"/>
      </g>
      <path fill="var(--snow)" opacity=".34" d="M148 53q23 -1 27 -6 14 -6 25 1 11 -2 29 5Q186 55 148 53M278 63q43 -2 50 -6 9 -3 23 1 11 -2 32 4Q349 66 278 63M363 78q48 -5 57 -11v12z"/>
      <path fill="none" stroke="var(--wire)" stroke-width="1.1" transform="translate(5 -11)" d="M251 76q4 -4 9 -1 3 -6 9 -5M276 80q4 -3 7 0 1 -4 6 -4M239 65q3 -2 6 1 1 -4 5 -4"/>

      <!-- Snowfields, shadowed folds, and headlands fading into the strait. -->
      <path fill="var(--far)" opacity=".72" d="M0 54L45 95 91 113 144 77 191 122 211 111 231 127 244 122Q280 150 313 155L340 149 356 153 420 130V168H0Z"/>
      <path fill="var(--ice)" d="M115 97l29 -20 24 23-21 -10 3 7-11 -8-12 8 5 -7zM195 120l16 -9 11 10-11 -4-4 4 1 -5z"/>
      <path fill="var(--alps)" d="M0 63L30 89 51 79 68 60 79 55 92 46 107 62 117 65 146 101 153 100 186 132Q233 138 269 166H0Z"/>
      <path fill="var(--ice)" d="M0 63l30 26 21 -10 17 -19 11 -5 13 -9 15 16 10 3 29 36 7 -1 33 32-43 -17-25 -28 4 16-24 -26-14 15-3 -10-37 25 12 -17-25 10z"/>
      <path fill="var(--snow)" d="M39 89l12 -10 17 -19 11 -5 13 -9-4 17-9 7 4 -10-19 21 2 -10zM92 46l15 16 10 3 17 22-23 -18 3 9-11 -10zM86 73L63 100l14 -10zM139 99l14 1 22 22-20 -13 4 9z"/>
      <path stroke="var(--ice)" fill="none" opacity=".7" d="M53 117l32 -21 8 -11M89 111l10 -19 12 15M127 111q15 15 38 23M172 131l18 8 19 4M19 95l9 6"/>
      <path fill="var(--pines)" d="M0 91Q60 123 81 119T158 146Q190 161 233 162L251 169H0Z"/>
      <path fill="var(--ice)" opacity=".4" d="M66 132Q126 120 169 142T293 158Q225 159 153 143T66 132"/>
      <path fill="var(--sea)" d="M0 166H420V210H0Z"/>
      <g fill="none" stroke="var(--ice)" opacity=".8">
        <path d="M200 166q122 -1 220 0M177 173q40 1 88 -1m15 2h12m26 -4h27m-137 11h26m16 5q30 -2 65 0m-154 7h41m22 3q16 -2 41 0m51 6h24m-153 3h49"/>
        <path stroke="var(--lantern)" d="M294 168h23m-29 4h19m-8 3h22m-30 3h14m-22 3h28m-20 7h13m-3 4h17m-39 9h20M355 193h30m-12 5h25m-42 5h24"/>
      </g>
      <g fill="var(--pines)" color="var(--pines)">
        ${trees([[8,143,1.3],[28,137,.9],[42,145,.7],[59,146,1],[77,150,.65],[91,144,.55],[107,155,.74],[121,153,.58],[136,159,.54],[146,161,.36],[158,164,.42],[168,165,.26],[175,166,.3],[193,168,.19]])}
      </g>

      <!-- The outer light and its keeper's cottage. -->
      <path fill="var(--shore)" d="M307 186l13 -6 10 1 12 -7 17 -2 13 -5 48 -4v28q-60 -1 -113 -5"/>
      <path fill="var(--ice)" d="M326 181l16 -7 17 -2 13 -5 48 -4v5l-49 2-9 4-18 2z"/>
      <g transform="translate(375 121)" stroke="#213450" stroke-width="1">
        <path fill="var(--snow)" d="M-6 7h12l5 42q-11 2 -22 0z"/>
        <path fill="#e67656" d="M-7 15h14l1 10H-8zM-9 35H9l1 8h-20z"/>
        <path fill="var(--shore)" opacity=".3" stroke="none" d="M-6 7h4l-2 43h-7z"/>
        <path fill="var(--lantern)" d="M-5 -5h10V5H-5zM-1 28h2v4h-2z"/>
        <path fill="#e67656" d="M-8 -5Q-3 -8 0 -11L8 -5ZM0 -11v-3"/>
        <path fill="none" d="M-9 5V1H9v4M-3 -5v10M3 -5v10M-10 5H10L6 8H-6Z"/>
        <path fill="var(--snow)" d="M8 45V32h22v12z"/>
        <path fill="#e67656" d="M6 32l5 -8h16l6 8z"/>
        <path fill="var(--lantern)" d="M13 35h5v5h-5zM22 35h4v8h-4z"/>
        <circle r="20" fill="url(#cable-glow)" stroke="none" opacity="var(--stars)"/>
      </g>

      <path fill="var(--shore)" d="M0 118Q63 135 97 162T174 188L219 210H0Z"/>
      <path fill="var(--ice)" d="M77 149Q125 180 160 184L189 195Q135 185 112 172Z"/>
      <g fill="var(--shore)" color="var(--shore)">
        ${trees([[0,182,1.56],[25,171,1.17],[49,188,1.45],[76,195,1.05],[89,194,1.43],[111,198,.92],[129,203,.74],[147,211,.94],[166,210,.59],[178,213,.45]])}
      </g>

      <path d="M0 6Q210 84 420 100" fill="none" stroke="var(--wire)" stroke-width="1.55"/>
      <g id="cable-rider" stroke="#192b46" stroke-width="1.4">
        <g id="cable-wheels" fill="#f3e8cf">
          <path d="M-8 -2L0 4 8 -2" fill="none" stroke-width="2.5"/>
          <circle cx="-8" cy="-2" r="2.6"/><circle cx="8" cy="-2" r="2.6"/>
        </g>
        <g id="cable-cabin">
          <path fill="none" stroke-width="3" d="M0 2Q1 7 4 10V15H-5"/>
          <path fill="#e96949" d="M-15 17Q0 15 15 17Q20 18 21 32L20 40Q18 46 12 46H-12Q-18 46 -20 40L-21 32Q-20 18 -15 17Z"/>
          <path fill="#fff3d7" d="M-20 19q3 -5 20 -5t20 5Z"/>
          <path fill="var(--lantern)" d="M-15 22h30q3 0 3 12h-36q0 -12 3 -12Z"/>
          <path stroke="#fff8d5" d="M-15 30l4 -6m10 7 5 -7m6 6 4 -5M-19 38q19 1 38 0"/>
          <path fill="none" d="M-7 22v12m14 -12v12M-13 46h26"/>
          <ellipse cy="28" rx="24" ry="15" fill="url(#cable-glow)" stroke="none" opacity="var(--stars)"/>
        </g>
      </g>
    </svg>`;

  const rider = scene.querySelector("#cable-rider");
  const wheels = scene.querySelector("#cable-wheels");
  const cabin = scene.querySelector("#cable-cabin");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let frame = 0, lastTime = 0, progress = 0, angle = 0, velocity = 0;

  function routeProgress() {
    const vh = window.innerHeight;
    const unpinned = window.innerWidth <= 720 || vh <= 680;
    const { top, height } = (unpinned ? scene : identity).getBoundingClientRect();
    const p = unpinned ? (.85 * vh - top - height / 2) / (.7 * vh) : -top / Math.max(1, height - vh);
    return Math.min(1, Math.max(0, p));
  }

  function place(p) {
    // Evaluate the cable's quadratic and tangent. Only the wheel assembly follows the slope.
    progress = p;
    const x = 40 + p * 284;
    const t = x / 420;
    rider.setAttribute("transform", `translate(${x} ${6 + 156 * t - 62 * t * t})`);
    wheels.setAttribute("transform", `rotate(${Math.atan2(156 - 124 * t, 420) * 180 / Math.PI})`);
  }

  function tick(time) {
    frame = 0;
    const dt = Math.min(.033, Math.max(.008, (time - lastTime) / 1000));
    lastTime = time;
    const p = routeProgress();
    const speed = (p - progress) / dt;
    if (p !== progress) place(p);
    const lean = Math.max(-5, Math.min(5, speed * 6));
    velocity += ((lean - angle) * 130 - velocity * 10) * dt;
    angle += velocity * dt;
    if (Math.abs(angle) + Math.abs(velocity) < .01) angle = velocity = 0;
    else requestFrame();
    cabin.setAttribute("transform", `rotate(${angle})`);
  }

  function requestFrame() {
    if (!frame && !reduced.matches) frame = requestAnimationFrame(tick);
  }

  function reset() {
    cancelAnimationFrame(frame);
    frame = lastTime = angle = velocity = 0;
    place(reduced.matches ? .55 : routeProgress());
    cabin.setAttribute("transform", "rotate(0)");
  }

  reduced.addEventListener("change", reset);
  window.addEventListener("scroll", requestFrame, { passive: true });
  window.addEventListener("resize", reset);
  reset();
})();
