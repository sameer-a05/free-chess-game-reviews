import { DEPTHS, DEPTH_DEEP } from '../lib/config'
import { brand } from './shared'
import { graph } from './eval-graph'
import { player, summary } from './summary'
import { icon } from './icons'

const transport = `<nav class="controls" aria-label="Move navigation">
  <button id="first" title="First position (Home)" aria-label="First">${icon('first', 22)}</button>
  <button id="previous" title="Previous move (←)" aria-label="Previous">${icon('previous', 22)}</button>
  <button id="playback" title="Play moves" aria-label="Play moves">${icon('play', 20)}</button>
  <button id="next" title="Next move (→)" aria-label="Next move">${icon('next', 22)}</button>
  <button id="last" title="Last position (End)" aria-label="Last">${icon('last', 22)}</button>
</nav>`

const analysis = `<details id="analysis">
  <summary>${icon('graph', 15)}Analysis ${icon('next', 15)}</summary>
  <div class="analysis-body">
    <div class="advice-title">
      <strong id="turn-label"></strong>
      <small id="search-depth"></small>
      <button id="deeper" title="Analyze just this position at depth ${DEPTH_DEEP}">${icon('zoom', 15)}Go deeper</button>
    </div>
    <div class="metrics"><span>White win chance <b id="percent"></b></span><span id="opening" hidden></span></div>
    <div class="continuation">
      <button id="request-reply">Best reply</button>
      <button id="play-reply" hidden></button>
      <span id="pv"></span>
    </div>
    <div id="top-choices" hidden>
      <div class="top-head"><strong>Top choices</strong><small id="top-depth"
        title="A separate 3-line search. The best move comes from the single-line search, like the main review, so the order can differ."></small></div>
      <ol id="top-list"></ol>
    </div>
    <div class="analysis-actions">
      <button id="retry-ply">${icon('undo', 16)}Retry</button>
      <button id="explain" hidden>Explain with OpenAI</button>
    </div>
  </div>
</details>`

export function layout() {
  return `<div class="page">
    <header>${brand}
      <div class="meta">
        <span>${icon('time', 16)}<span id="time"></span></span>
        <span>${icon('date', 16)}<span id="date"></span></span>
        <a id="source" target="_blank" rel="noopener noreferrer" hidden>Game ${icon('link', 15)}</a>
      </div>
      <button id="practice" hidden>${icon('target')}Practice my mistakes</button>
      <button id="flip" title="Flip board" aria-label="Flip">${icon('flip', 20)}</button>
      <select id="depth" aria-label="Analysis depth">${Object.entries(DEPTHS)
        .map(([key, depth]) => `<option value="${depth}">${key} · ${depth}</option>`)
        .join('')}</select>
    </header>
    <div class="body">
      <section class="play">${player('Black')}
        <div class="stage"><div id="bar"><b></b></div><div class="frame"><div id="board"></div></div></div>
        ${player('White')}
      </section>
      <section class="insights overview" aria-label="Game review">
        <div class="review-head">
          <button id="back-summary">${icon('previous', 16)}Summary</button>
          <h1>${icon('graph', 22)}Game Review</h1>
          <strong class="result"></strong>
          <div class="progress"><span id="status"></span><progress aria-label="Game analysis"></progress></div>
        </div>
        <section class="coach">
          <button id="coach-picker" aria-haspopup="dialog"></button>
          <div class="detail" aria-live="polite">
            <div class="feedback"><h2 id="verdict"></h2><span id="swing"></span></div>
            <p id="comment"></p>
            <div id="advice" aria-live="off" hidden>
              <div class="best-here">
                <span id="best-text"></span>
                <span class="advice-actions">
                  <button id="advice-retry" hidden>${icon('undo', 14)}Retry</button>
                  <button id="show-line" aria-controls="best-line" aria-expanded="false" hidden></button>
                  <button id="play-best" title="Play Stockfish’s best move here" disabled>${icon('play', 14)}Play best</button>
                </span>
              </div>
              <div id="best-line" role="group" aria-label="Best line" hidden></div>
            </div>
          </div>
        </section>
        <div class="coach-actions">
          <button id="local-explain">${icon('bulb')}Explain</button>
          <button id="best">${icon('star')}Best</button>
          <button id="try-best" hidden>${icon('play')}Try it</button>
          <button id="review-advance">${icon('right', 20)}Next</button>
        </div>
        ${analysis}
        <div class="moves" role="group" aria-label="Moves"></div>
        ${graph}
        ${summary}
        <div class="start-footer"><button id="start-review" disabled>Start Review</button></div>
        ${transport}
      </section>
    </div>
  </div>`
}
