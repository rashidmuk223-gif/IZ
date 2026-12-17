// Museum records on Home, Reading Room and İZ FM.
const audio = find('.deck audio')
const station = find('#connect')
const badge = find('#badge')
const deck = find('.deck')
const list = find('#record')
const motor = find('#motor')
const state = find('#state')
const seek = find('#seek')
const sound = find('#sound')
let stopReceiver = () => {} // radio.js supplies the live receiver's off switch.

// Request silence in other open İZ tabs where the browser supports this.
const channel = 'BroadcastChannel' in window ? new BroadcastChannel('iz-fm-playback') : null
function claimSound() {
  channel?.postMessage('stop')
}

function disconnect() {
  if (!station) return
  find('#live').replaceChildren()
  if (badge.textContent === 'Baku player') badge.textContent = 'Audio off'
  station.textContent = 'Connect to Anti Radio'
  find('#status').textContent = ''
}

function silence() {
  audio.pause()
  disconnect()
  stopReceiver()
}
if (channel) channel.onmessage = silence
window.addEventListener('pagehide',silence)

// Show the state reported by the media element, even if playback fails.
function displayRecord(label) {
  if (audio.error) label = 'Unavailable'
  const running = !audio.paused && !audio.error
  state.textContent = label
  deck.dataset.state = label
  motor.setAttribute('aria-checked',String(running))
  find('#action').textContent = running ? 'Pause' : audio.error ? 'Retry' : 'Play'
  if (running) badge.textContent = label === 'Playing' ? 'Record on' : 'Loading'
  else if (['Record on','Loading'].includes(badge.textContent)) badge.textContent = 'Audio off'
}

function startRecord() {
  claimSound()
  stopReceiver()
  disconnect()
  if (audio.error) audio.load()
  audio.play().catch(error => {
    if (error.name !== 'AbortError') displayRecord(audio.error ? 'Unavailable' : 'Press play')
  })
  displayRecord('Loading')
}

function change(step) {
  const resume = !audio.paused
  list.selectedIndex = (list.selectedIndex + step + list.length) % list.length
  audio.src = list.value
  seek.disabled = true
  updateTime()
  displayRecord('Loading')
  if (resume) startRecord()
}

function clock(seconds) {
  return Math.floor(seconds/60)+':'+String(Math.floor(seconds%60)).padStart(2,'0')
}
function updateTime() {
  const length = Number.isFinite(audio.duration) ? audio.duration : 0
  seek.disabled = !length
  seek.max = length || 1
  seek.value = audio.currentTime
  find('#elapsed').textContent = clock(audio.currentTime)+' / '+clock(length)
  seek.setAttribute('aria-valuetext',find('#elapsed').textContent)
}

motor.onclick = () => audio.paused ? startRecord() : audio.pause()
list.onchange = () => change(0)
find('#prev').onclick = () => change(-1)
find('#next').onclick = () => change(1)
seek.oninput = () => { audio.currentTime = Number(seek.value) }
sound.oninput = () => { audio.volume = sound.value/100 }
find('#quiet').onclick = () => { audio.muted = !audio.muted }
audio.onvolumechange = () => {
  sound.value = Math.round(audio.volume*100)
  find('#quiet').textContent = audio.muted ? 'Unmute' : 'Mute'
  find('#quiet').setAttribute('aria-pressed',String(audio.muted))
}
audio.onplaying = () => { if (!audio.paused) displayRecord('Playing') }
audio.onwaiting = () => { if (!audio.paused) displayRecord('Loading') }
audio.onpause = () => { if (audio.paused && !audio.ended) displayRecord('Paused') }
audio.onended = () => displayRecord('Ended')
audio.onerror = () => displayRecord('Unavailable')
audio.onloadedmetadata = () => {
  updateTime()
  if (audio.paused) displayRecord('Ready')
}
audio.ontimeupdate = updateTime
list.selectedIndex = 0
audio.controls = false
audio.volume = 0.7
sound.value = 70
find('.mechanism').hidden = false
updateTime()
displayRecord('Ready')
