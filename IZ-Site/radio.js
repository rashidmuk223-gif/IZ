const receiver = find(".receiver")

// The live station controls its own playback inside its official frame.
if (station) {
  station.hidden = false
  station.onclick = () => {
    if (find('iframe')) return disconnect()
    if (!navigator.onLine) {
      find('#status').textContent = 'Offline. Use Museum records below.'
      return
    }
    claimSound()
    audio.pause()
    find('#status').textContent = 'Connecting…'
    station.textContent = 'Disconnect'
    const frame = find('template').content.firstElementChild.cloneNode()
    frame.onload = () => { if (frame.isConnected) find('#status').textContent = 'Use the station player below. If blank, disconnect and retry.' }
    find('#live').append(frame)
    setTimeout(() => {
      if (frame.isConnected && find('#status').textContent === 'Connecting…') {
        find('#status').textContent = 'Connection slow. Retry or use the records below.'
      }
    }, 12000)
  }
  window.addEventListener('offline', () => {
    disconnect()
    find('#status').textContent = 'Offline. Use Museum records below.'
  })
}

// The radio stays silent until Power or a directory station is pressed.
if (receiver) {
  const presets = Array.from(document.querySelectorAll('.preset'))
  const dial = find('#dial')
  const power = find('#listen')
  const status = find('#signal')
  const hint = find('#hint')
  const undo = find('#undo')
  const volumeKnob = find('#volumeKnob')
  const tuneKnob = find('#tuneKnob')
  const storeKey = find('#store')
  const count = presets.length
  let index = 0, previous = null, volume = 65
  let muted = false, on = false, storing = false
  let stream, timer, pending
  receiver.hidden = find('.searches').hidden = false
  dial.max = count
  tuneKnob.setAttribute('aria-valuemax',count)

  // Each number remembers a station name, so an edited directory won't shift favourites.
  const memory = [0,10,17,25,29,36]
  const keys = memory.map((initial,slot) => {
    const key = document.createElement('button')
    key.textContent = slot+1
    find('.keys').append(key)
    try {
      const name = localStorage.getItem('iz.fm.'+slot)
      const saved = presets.findIndex(b=>b.dataset.name===name)
      if (saved >= 0) memory[slot] = saved
    } catch { /* The factory presets also work without storage. */ }
    key.onclick = () => {
      if (!storing) return select(memory[slot])
      memory[slot] = index
      const name = presets[index].dataset.name
      let saved = 'for this visit'
      try {
        localStorage.setItem('iz.fm.'+slot,name)
        saved = 'in this browser'
      } catch { /* Keep the assignment for the session. */ }
      arm(false)
      display()
      hint.textContent = name+' saved to '+(slot+1)+' '+saved+'.'
    }
    return key
  })
  function arm(value) {
    storing = value
    storeKey.setAttribute('aria-pressed',String(value))
    storeKey.textContent = value ? 'Cancel' : 'Store'
    receiver.classList.toggle('saving',value)
    hint.textContent = value ? 'Press a number to replace its station with '+presets[index].dataset.name+'.' : 'Press Store, then a number to save a favourite.'
  }
  storeKey.onclick = () => arm(!storing)
  document.addEventListener('keydown',e=>{ if (storing && e.key==='Escape') arm(false) })

  function display() {
    const s = presets[index].dataset
    find('#current').textContent = s.name
    find('#position').textContent = String(index+1).padStart(2,'0')
    find('#city').textContent = [s.city,s.country].filter(Boolean).join(' · ')
    find('#format').textContent = s.language+' / '+s.genre
    dial.value = index+1
    for (const input of [dial,tuneKnob]) input.setAttribute('aria-valuetext',s.name+', '+s.country)
    tuneKnob.setAttribute('aria-valuenow',index+1)
    tuneKnob.style.setProperty('--turn',(index*270/(count-1)-135)+'deg')
    presets.forEach((b,i)=>b.classList.toggle('selected',i===index))
    keys.forEach((key,i)=>{
      key.title = presets[memory[i]].dataset.name
      key.setAttribute('aria-label','Preset '+(i+1)+', '+key.title)
      key.setAttribute('aria-pressed',String(memory[i]===index))
    })
    undo.disabled = previous===null
  }
  function updateVolume(n) {
    volume = Math.max(0,Math.min(100,Math.round(n)))
    volumeKnob.style.setProperty('--turn',(volume*2.7-135)+'deg')
    volumeKnob.setAttribute('aria-valuenow',volume)
    volumeKnob.setAttribute('aria-valuetext',volume+' percent'+(muted?', muted':''))
    find('#percent').textContent = volume+'%'
    if (stream) {
      stream.volume = volume/100
      stream.muted = muted
    }
  }
  find('#mute').onclick = e=>{
    muted = !muted
    e.currentTarget.setAttribute('aria-pressed',String(muted))
    e.currentTarget.textContent = muted ? 'Unmute' : 'Mute'
    updateVolume(volume)
  }

  // Detach before pausing, so late events from an old station cannot alter the lamp.
  function release() {
    clearTimeout(timer)
    clearTimeout(pending)
    const old = stream
    stream = null
    if (old) {
      old.pause()
      old.removeAttribute('src')
      old.load()
    }
  }
  function indicate(label) {
    receiver.dataset.state = label
    status.textContent = label
    power.setAttribute('aria-checked',String(on))
    if (on) badge.textContent = label==='Playing' ? 'Radio on' : 'Tuning'
    else if (!find('iframe')) badge.textContent = audio.paused ? 'Audio off' : 'Record on'
  }
  function switchOff(label='Off',message='Flip Power to listen. Your station stays selected.') {
    release()
    if (storing) arm(false)
    on = false
    indicate(label)
    hint.textContent = message
  }
  function openStream() {
    if (!on) return
    if (!navigator.onLine) return switchOff('Offline','Power off. Use the museum records below or retry online.')
    const source = new Audio()
    stream = source
    updateVolume(volume)
    function fail() {

      if (source===stream) switchOff('Unavailable','Power off. Try again, change stations or use the records below.')
    }
    function wait() {
      if (source!==stream) return
      indicate('Connecting')
      clearTimeout(timer)
      timer = setTimeout(fail,24000)
    }
    source.onplaying = () => {
      if (source!==stream || source.paused) return
      clearTimeout(timer)
      indicate('Playing')
    }
    source.onwaiting = wait
    source.onerror = source.onended = fail
    source.onpause = () => { if (source===stream) switchOff() }
    wait()
    source.src = presets[index].dataset.src
    source.play().catch(fail)
  }
  power.onclick = () => {
    if (on) return switchOff()
    if (storing) arm(false)
    if (navigator.onLine) { claimSound(); disconnect(); audio.pause() }
    on = true
    hint.textContent = 'Press Store, then a number to save this station.'
    openStream()
  }
  // Turn through multiple positions without requesting every intermediate stream.
  function select(next,dragging=false) {
    if (storing) arm(false)
    if (next===index) return

    previous = index
    index = next
    display()
    hint.textContent = on ? 'Press Store, then a number to save this station.' : 'Station selected. Flip Power to listen.'
    if (!on) { indicate('Off'); return }
    release()
    indicate('Tuning')
    if (dragging) pending = setTimeout(openStream,220)
    else openStream()
  }
  dial.oninput = () => select(Number(dial.value)-1,true)
  find('#forward').onclick = () => select((index+1)%count)
  find('#backward').onclick = () => select((index+count-1)%count)
  undo.onclick = () => select(previous)
  find('#away').onclick = () => {
    const other = presets.filter(b=>b.dataset.country!==presets[index].dataset.country)
    select(presets.indexOf(other[Math.floor(Math.random()*other.length)]))
  }

  // Convert a pointer angle into the same steps as the arrow keys.
  function wheel(node,max,current,set) {
    let centerDrag = false, startY, initial
    function turn(e) {
      if (centerDrag) {
        set(Math.max(0,Math.min(max,Math.round(initial+(startY-e.clientY)*max/170))))
        return
      }
      const box=node.getBoundingClientRect()
      const x=e.clientX-box.left-box.width/2, y=e.clientY-box.top-box.height/2
      if (Math.hypot(x,y)<7) return
      const angle=Math.atan2(x,-y)*180/Math.PI
      if (Math.abs(angle)>150) return
      set(Math.max(0,Math.min(max,Math.round((angle+135)*max/270))))
    }
    node.onpointerdown=e=>{
      if (!e.isPrimary || e.button!==0) return
      node.focus({preventScroll:true})
      const box = node.getBoundingClientRect()
      centerDrag = Math.hypot(e.clientX-box.left-box.width/2,e.clientY-box.top-box.height/2)<box.width*.23
      initial = current()
      startY = e.clientY
      node.setPointerCapture(e.pointerId)
      turn(e)
    }
    node.onpointermove=e=>{if (node.hasPointerCapture(e.pointerId)) turn(e)}
    node.onkeydown=e=>{
      const v=current()
      const target={ArrowUp:v+1,ArrowRight:v+1,ArrowDown:v-1,ArrowLeft:v-1,Home:0,End:max,PageUp:v+5,PageDown:v-5}[e.key]
      if (target===undefined) return
      e.preventDefault()
      set(Math.min(max,Math.max(0,target)))
    }
  }
  wheel(volumeKnob,100,()=>volume,updateVolume)
  wheel(tuneKnob,count-1,()=>index,i=>select(i,true))
  display()
  updateVolume(volume)

  station.addEventListener('click',()=>{
    switchOff('Off','Baku has its own player below.')
    if (find('iframe')) badge.textContent='Baku player'
  })
  window.addEventListener('offline',()=>switchOff('Offline','Use the offline museum records below.'))
  stopReceiver = () => switchOff()


  const country = find('#country')
  const query = find('#query'), language = find('#language')
  for (const name of [...new Set(presets.flatMap(b=>b.dataset.language.split(' / ')))].sort())
    language.add(new Option(name,name))
  for (const name of [...new Set(presets.map(b=>b.dataset.country))].sort()) country.add(new Option(name,name))
  function normalize(s) { return s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'') }
  function filterStations() {
    let count = 0
    presets.forEach(b=>{
      b.hidden = !!(language.value && !b.dataset.language.split(' / ').includes(language.value)) || !!(country.value && b.dataset.country !== country.value) || !normalize(b.textContent).includes(normalize(query.value.trim()))
      if (!b.hidden) count++
    })
    find('#found').textContent = count ? count + (count===1?' station':' stations') : 'No matches. Try another spelling or Reset.'
  }
  language.onchange = country.onchange = query.oninput = filterStations
  find('#reset').onclick = () => { query.value = language.value = country.value = ''; filterStations() }
  presets.forEach((button,i)=>{
    button.disabled = false
    button.onclick = () => {
      select(i)
      if (!on) power.click()
      find('.stations').open = false
      power.focus()
      receiver.scrollIntoView({block:'center'})
    }
  })
  filterStations()
  // A photo can suggest a station. The visitor still controls playback.
  const suggested = Number(new URLSearchParams(location.search).get('station'))
  if (Number.isInteger(suggested) && suggested>0 && suggested<=count) select(suggested-1)
}
