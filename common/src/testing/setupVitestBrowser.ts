// The specs read the screen as it is once shown, which jsdom gives at once as
// it runs no CSS transition: Chromium skips them too
const noTransitions = document.createElement('style')
noTransitions.textContent =
  '*, *::before, *::after { transition-duration: 0s !important; transition-delay: 0s !important; animation-duration: 0s !important; animation-delay: 0s !important; }'
document.head.append(noTransitions)
