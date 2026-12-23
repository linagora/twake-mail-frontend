// The specs read the screen as it is once shown, which jsdom gives at once as
// it runs no CSS transition: Chromium skips them too
const noTransitions = document.createElement('style')
noTransitions.textContent =
  '*, *::before, *::after { transition-duration: 0s !important; transition-delay: 0s !important; animation-duration: 0s !important; animation-delay: 0s !important; }'
document.head.append(noTransitions)

// Each spec file starts with empty storage, as in jsdom: Chromium keeps the
// storage of the page across the files of a run, and a composer kept by one
// file would open in the next
localStorage.clear()
sessionStorage.clear()
for (const { name } of await indexedDB.databases()) {
  if (name === undefined) continue
  await new Promise<void>((resolve, reject) => {
    const request = indexedDB.deleteDatabase(name)
    request.onsuccess = () => {
      resolve()
    }
    request.onerror = () => {
      reject(request.error ?? new Error(`Cannot delete ${name}`))
    }
    request.onblocked = () => {
      console.warn(`An open connection keeps the database ${name}`)
      resolve()
    }
  })
}

// A module, for the top-level await
export {}
