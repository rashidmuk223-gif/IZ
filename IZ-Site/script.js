// Copy only the Supabase project URL and its PUBLIC publishable key here.
const projectURL = 'https://bnkapwxshcgrsbpfkoof.supabase.co'
const publishableKey = 'sb_publishable_JwiWEaQknP34dJVxVD-2Rw_S3STfEOL'
const configured = /^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(projectURL) && publishableKey.startsWith('sb_publishable_')

const find = selector => document.querySelector(selector)

// One list of departments, folded away only on narrow screens.
const menu = find('#menu')
menu.hidden = false
function toggleMenu(open) {
  menu.setAttribute('aria-expanded',String(open))
  menu.textContent = open ? 'Close ×' : 'Menu ☰'
}
menu.onclick = () => toggleMenu(menu.getAttribute('aria-expanded') !== 'true')
document.addEventListener('keydown', e=>{
  if (e.key==='Escape' && menu.getAttribute('aria-expanded')==='true') {
    toggleMenu(false)
    menu.focus()
  }
})
document.addEventListener('click', e=>{if (!e.target.closest('header')) toggleMenu(false)})
window.matchMedia('(max-width:1100px)').addEventListener('change',()=>toggleMenu(false))


// Call the database functions directly. No letters are saved in browser storage.
async function postOffice(name, data) {
  if (!configured) throw Error()
  const response = await fetch(projectURL + '/rest/v1/rpc/' + name, {
    method:'POST', headers:{apikey:publishableKey, 'Content-Type':'application/json'},
    body:JSON.stringify(data), cache:'no-store', signal:window.AbortSignal?.timeout?.(25000)
  })
  if (!response.ok) throw Error(String(response.status))
  return response.json()
}

function archiveLabel(item) {
  return [25,27].includes(Number(item.id)) ? 'Fictional example · ' : ''
}
const preview = find('#fromPost')
if (preview && configured) {
  window.addEventListener('pageshow', async () => {
    preview.hidden = true
    try {
      const [item] = await postOffice('iz_read',{before_id:null})
      if (!item) return
      const link = document.createElement('a')
      link.href = 'letters.html#mail-' + item.id
      link.textContent = archiveLabel(item) + (item.dedication || item.category) + ' →'
      const quote = document.createElement('p')
      quote.textContent = item.body.slice(0,180) + (item.body.length>180 ? '…' : '')
      preview.replaceChildren(link,quote)
      preview.hidden = false
    } catch { /* Leave the regular invitation visible. */ }
  })
}

// Only the Post Office uses this writing desk and archive.
const compose = find('#compose')
if (compose) {
  const papers = [
    ['airmail','Classic Airmail','İZ','İZ Postası'],
    ['burgundy','Burgundy','İZ','İZ Postası'],
    ['plain','Plain','İZ','İZ Postası'],
  ]
  const to = find('#toName'), ideas = find('#ideas'), message = find('#message')
  const signature = find('#signature'), anonymous = find('#anon')
  const receipt = find('#proofOfPost'), leave = find('#leave')
  const search = find('#search'), paperFilter = find('#stockFilter'), who = find('#who')
  const grid = find('#mailGrid'), count = find('#mailCount'), reader = find('#readMail')
  const refresh = find('#refreshMail'), report = find('#reportMail')
  const lucky = document.querySelectorAll('.lucky')
  let letters = [], shown = [], current, sending = false, requestNumber = 0

  // Always create plain text nodes for visitor writing.
  function add(parent, tag, text) {
    const node = document.createElement(tag)
    node.textContent = text
    parent.append(node)
    return node
  }
  function applyPaper(sheet, key) {
    const paper = papers.find(p => p[0] === key) || papers[0]
    sheet.dataset.paper = paper[0]
    sheet.querySelector('.imprint').textContent = paper[3]
  }
  for (const [key,name,mark] of papers) {
    const button = add(find('#papers'),'button','')
    const sample = add(button,'span',mark)
    sample.className = 'stock sample'
    sample.dataset.paper = key
    sample.setAttribute('aria-hidden','true')
    add(button,'span',name)
    button.setAttribute('aria-pressed',String(key === 'airmail'))
    button.onclick = () => {
      applyPaper(compose,key)
      for (const other of find('#papers').children) other.setAttribute('aria-pressed',String(other === button))
    }
    paperFilter.add(new Option(name,key))
  }
  applyPaper(compose,'airmail')
  const pens = [...document.querySelectorAll('#pens button')]
  function setPen(node,face) {
    node.dataset.script = pens.some(p => p.dataset.script === face) ? face : 'posta'
  }
  for (const pen of pens) pen.onclick = () => {
    setPen(message,pen.dataset.script)
    for (const button of pens) button.setAttribute('aria-pressed',String(button===pen))
  }
  ideas.onchange = () => { to.value = ideas.value; to.focus(); to.select() }
  to.oninput = () => { ideas.value = '' }
  anonymous.onchange = () => { signature.disabled = anonymous.checked }
  message.oninput = () => { find('#size').textContent = message.value.length + ' / 12,000' }
  compose.oninput = () => {
    receipt.className = ''
    receipt.replaceChildren()
  }

  compose.onsubmit = async event => {
    event.preventDefault()
    if (sending || !configured) return
    if (!message.value.trim()) {

      receipt.textContent = 'Write a few words first.'
      message.focus()
      return
    }
    const data = {dedication:to.value.trim(), message:message.value,
      signature:anonymous.checked ? '' : signature.value.trim(), stationery:compose.dataset.paper}
    sending = true
    compose.inert = true
    receipt.className = ''
    receipt.textContent = 'Posting…'
    try {
      const face = message.dataset.script
      const result = face === 'posta' ? await postOffice('iz_post',data) :
        await postOffice('iz_write',{...data, handwriting:face})

      if (/^published:[0-9]+$/.test(result)) {
        const id = result.split(':')[1]
        compose.reset()
        signature.disabled = false
        message.oninput()
        receipt.className = 'posted'

        receipt.textContent = 'Published. '

        clearSearch()
        await loadArchive(false)
        if (letters.some(item => String(item.id) === id)) add(receipt,'a','Open your letter').href = '#mail-' + id
      } else if (result === 'pending') receipt.textContent = 'Awaiting review. Your letter is not public yet.'
      else if (result === 'invalid') receipt.textContent = 'Check the letter and names. Remove contact details, links, @ signs and long number sequences.'
      else if (result === 'duplicate') receipt.textContent = 'This text has already been submitted. No second copy was posted.'
      else if (result === 'slow') receipt.textContent = 'The desk is busy. Try again in a minute.'
      else throw Error()
    } catch (error) {
      // A dropped reply can follow a successful insert. Never resend automatically.
      receipt.textContent = 'Checking the public archive…'
      await loadArchive(false)
      const match = letters.find(row => row.body === data.message && row.dedication === data.dedication
        && row.author === (data.signature || 'Anonymous') && row.paper === data.stationery)
      if (match) {
        receipt.textContent = 'This letter is in the archive. '
        add(receipt,'a','Open your letter').href = '#mail-' + match.id
      } else {

        const reason = !navigator.onLine ? 'You’re offline.' : error.name === 'TimeoutError' ?
          'The request timed out.' : /^\d{3}$/.test(error.message) ?
          'The server returned ' + error.message + '.' : 'The archive did not confirm your letter.'
        receipt.textContent = reason + ' Your writing is still here. Check your connection and refresh the archive before retrying.'
      }
    } finally {
      sending = false
      compose.inert = false
      receipt.focus()
    }
  }

  function clearSearch() {
    search.value = paperFilter.value = who.value = ''
  }
  function normalize(text) {
    return text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'')
  }
  function address(item) {
    if (!item.dedication) return 'An open letter'
    if (item.dedication === "I'm just writing") return item.dedication
    return 'To ' + item.dedication
  }
  function draw() {
    const term = normalize(search.value.trim())
    shown = letters.filter(item => {
      const by = item.author === 'Anonymous' ? 'Anonymous' : 'Signed'
      return (!who.value || who.value === by) && (!paperFilter.value || paperFilter.value === item.paper)
        && normalize([item.dedication,item.author,item.body].join(' ')).includes(term)
    })
    grid.replaceChildren()
    count.textContent = shown.length ? shown.length + (shown.length===1 ? ' letter' : ' letters') :
      letters.length ? 'No matches. Try another name or clear the filters.' : 'No letters yet. The first envelope is yours.'
    for (const button of lucky) button.disabled = !shown.length
    for (const item of shown) {
      const card = add(grid,'button','')
      card.className = 'stock'
      card.dataset.paper = item.paper
      add(card,'small',archiveLabel(item) + 'İZ ✳ ' + item.stamp)
      if (item.dedication) add(card,'b',address(item)).dir = 'auto'
      const excerpt = add(card,'span',item.body.slice(0,240))
      excerpt.dir = 'auto'
      setPen(excerpt,item.typeface)
      add(card,'small','From ' + item.author + ' ↗').dir = 'auto'
      card.onclick = () => openLetter(item)
    }
  }
  function openLetter(item) {
    if (!item) return
    current = item
    applyPaper(reader.querySelector('article'),item.paper)
    find('#pubDate').textContent = archiveLabel(item) + 'İZ · ' + item.stamp
    find('#headingMail').textContent = address(item)
    setPen(find('#bodyMail'),item.typeface)
    find('#bodyMail').textContent = item.body
    find('#signedBy').textContent = '— ' + item.author
    find('#permalink').href = '#mail-' + item.id
    report.textContent = 'Report'
    report.disabled = false
    if (!reader.open) { reader.showModal() }
    reader.scrollTop = 0
  }
  report.onclick = async () => {
    if (!confirm('Report this letter for review?')) return
    const item = current
    report.disabled = true
    try {
      if (await postOffice('iz_report',{letter_id:item.id}) !== 'reported') throw Error()
      if (current === item) report.textContent = 'Reported for review'
    } catch {
      if (current === item) {
        report.textContent = 'Report unconfirmed · Retry'
        report.disabled = false
      }
    }
  }
  function followLink() {
    if (!location.hash.startsWith('#mail-')) return
    const item = letters.find(row => '#mail-' + row.id === location.hash)
    if (item) openLetter(item)
    else count.textContent = 'That letter is unavailable.'
  }
  reader.onclose = () => {
    if (location.hash.startsWith('#mail-')) history.replaceState(null,'','#boxes')
  }
  // Follow the last ID to read older pages. Ignore late responses after a refresh.
  async function loadArchive(follow) {
    const request = ++requestNumber
    refresh.disabled = true
    search.disabled = paperFilter.disabled = who.disabled = true
    for (const button of lucky) button.disabled = true
    count.textContent = 'Opening the archive…'
    grid.replaceChildren()
    try {
      const rows = []
      let before = null
      while (true) {
        const page = await postOffice('iz_read',{before_id:before})
        if (request !== requestNumber) return
        if (!Array.isArray(page)) throw Error()
        rows.push(...page)
        if (page.length < 100) break
        const last = page[page.length-1].id
        if (!last || (before && last >= before)) throw Error()
        before = last
      }
      for (const item of rows) {
        if (!papers.some(([key]) => key === item.paper)) item.paper = 'airmail'
      }
      letters = rows
      search.disabled = paperFilter.disabled = who.disabled = false
      draw()
      if (follow) followLink()
    } catch {
      if (request !== requestNumber) return
      letters = shown = []
      count.textContent = 'Archive unavailable. Check your connection and press Refresh.'
    } finally {
      if (request === requestNumber) refresh.disabled = false
    }
  }
  search.oninput = who.onchange = paperFilter.onchange = draw
  for (const button of lucky) button.onclick = () => openLetter(shown[Math.floor(Math.random()*shown.length)])
  refresh.onclick = () => loadArchive(true)
  window.addEventListener('hashchange',followLink)
  window.addEventListener('pageshow',() => loadArchive(true))
  leave.disabled = !configured
  if (!configured) receipt.textContent = 'The public archive is not connected.'
}




// Sound desk. Nothing plays on load. Preferences contain no writing.
